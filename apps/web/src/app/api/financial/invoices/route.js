import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import { calculateBundlePricing } from "../../utils/procedure-pricing.js";
import { apiError, ERROR_CODES } from "../../utils/api-localization.js";
import { processOverdueInvoices } from "../../utils/overdue-invoices.js";
import { getClinicTimezone, getTimeContext } from "../../utils/time-service.js";

export let lastOverdueCheck = 0;
export const OVERDUE_THROTTLE_MS = 10 * 60 * 1000; // 10 minutes
export function resetOverdueCheckThrottle() {
  lastOverdueCheck = 0;
}

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_financial");
  if (denied) return denied;

  try {
    const url = new URL(request.url);
    const patient_id = url.searchParams.get("patient_id");
    const status = url.searchParams.get("status");
    const search = url.searchParams.get("search");
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = parseInt(url.searchParams.get("limit") || "50");
    const offset = (page - 1) * limit;

    // Strictly read-only overdue inspection (dryRun: true) on GET — no database writes on GET!
    const now = Date.now();
    let overdueCandidateIds = new Set();
    if (status === "overdue" || now - lastOverdueCheck > OVERDUE_THROTTLE_MS) {
      try {
        const overdueRes = await processOverdueInvoices({ limit: 200, dryRun: true });
        if (overdueRes && Array.isArray(overdueRes.invoices)) {
          overdueCandidateIds = new Set(overdueRes.invoices.map((inv) => Number(inv.id)));
        }
        lastOverdueCheck = now;
      } catch (err) {
        console.error("Read-only overdue invoice inspection error:", err);
      }
    }

    let query = `
      SELECT i.*,
        COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0) as paid_amount,
        (CASE WHEN i.status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, i.total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0)) END) as outstanding,
        COALESCE((
          SELECT SUM(CASE WHEN prev.status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, prev.total - COALESCE((SELECT SUM(dp2.amount) FROM dental_payments dp2 WHERE dp2.invoice_id = prev.id), 0)) END)
          FROM dental_invoices prev
          WHERE prev.patient_id = i.patient_id AND prev.id != i.id
        ), 0) as old_outstanding,
        p.first_name || ' ' || p.last_name as patient_name, p.file_number,
        u.first_name || ' ' || u.last_name as created_by_name
      FROM dental_invoices i
      LEFT JOIN dental_patients p ON i.patient_id = p.id
      LEFT JOIN dental_users u ON i.created_by = u.id
      WHERE 1=1
    `;
    const values = [];
    let idx = 1;
    if (patient_id) {
      query += ` AND i.patient_id = $${idx++}`;
      values.push(patient_id);
    }
    if (status) {
      if (status === "partial" || status === "partially_paid") {
        query += ` AND i.status IN ('partial', 'partially_paid')`;
      } else if (status === "overdue") {
        query += ` AND (i.status = $${idx++} OR (i.status IN ('pending', 'partial', 'partially_paid') AND i.due_date IS NOT NULL AND i.due_date < CURRENT_DATE))`;
        values.push(status);
      } else {
        query += ` AND i.status = $${idx++}`;
        values.push(status);
      }
    }
    if (search) {
      query += ` AND (i.invoice_number ILIKE $${idx} OR p.first_name || ' ' || p.last_name ILIKE $${idx} OR p.file_number ILIKE $${idx} OR CAST(i.id AS TEXT) ILIKE $${idx})`;
      values.push(`%${search}%`);
      idx++;
    }
    query += ` ORDER BY i.created_at DESC LIMIT $${idx++} OFFSET $${idx++}`;
    values.push(limit, offset);

    const rawInvoices = await sql(query, values);
    const invoices = (rawInvoices || []).map((inv) => {
      if (overdueCandidateIds.has(Number(inv.id)) && (inv.status === "pending" || inv.status === "partial" || inv.status === "partially_paid")) {
        return { ...inv, status: "overdue" };
      }
      return inv;
    });
    const stats = await sql`
      SELECT
        COUNT(*) as total_count,
        SUM(CASE WHEN status = 'cancelled' THEN 0 ELSE total END) as total_amount,
        SUM(CASE WHEN status = 'cancelled' THEN 0 ELSE COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0) END) as total_paid,
        SUM(CASE WHEN status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0)) END) as total_outstanding
      FROM dental_invoices
    `;

    return Response.json({ invoices, stats: stats[0] });
  } catch (e) {
    console.error("GET invoices error:", e);
    return apiError(request, e.message || "Failed to load invoices", 500);
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial");
  if (denied) return denied;

  try {
    // Load default tax rate from clinic settings
    const settingsRows = await sql`SELECT value FROM dental_clinic_settings WHERE key = 'tax_rate' LIMIT 1`;
    const settingsTaxRate = settingsRows.length ? parseFloat(settingsRows[0].value) : 0;

    const body = await request.json();
    const {
      patient_id,
      appointment_id,
      treatment_plan_id,
      items,
      discount,
      discount_type,
      tax_rate,
      due_date,
      notes,
    } = body;

    const selectedItems = (items || []).filter((item) => item.selected !== false);

    if (!patient_id || !selectedItems.length) {
      return Response.json(
        { error: "Patient and items required" },
        { status: 400 },
      );
    }

    const effectiveTaxRate = tax_rate != null && tax_rate !== '' ? parseFloat(tax_rate) : settingsTaxRate;

    // Resolve agreed prices for treatment plan items to protect against stale/0 prices or overriding agreed fees
    const tpItemIds = selectedItems
      .filter((it) => (it.source_type === "treatment_plan_item" || it.source_type === "treatment_plan") && it.source_id)
      .map((it) => parseInt(it.source_id, 10))
      .filter((id) => !isNaN(id) && id > 0);

    if (tpItemIds.length > 0) {
      const dbTpItems = await sql`
        SELECT tpi.*, pt.name as template_name
        FROM dental_treatment_plan_items tpi
        LEFT JOIN dental_procedure_templates pt ON tpi.template_id = pt.id
        WHERE tpi.id = ANY(${tpItemIds}::int[])
      `;
      const tpItemsMap = new Map();
      for (const row of dbTpItems) {
        tpItemsMap.set(Number(row.id), row);
      }

      for (const item of selectedItems) {
        if ((item.source_type === "treatment_plan_item" || item.source_type === "treatment_plan") && tpItemsMap.has(Number(item.source_id))) {
          const dbItem = tpItemsMap.get(Number(item.source_id));
          const qty = Number(item.quantity || dbItem.quantity || 1);
          const agreedPrice = (item.unit_price != null && Number(item.unit_price) >= 0)
            ? Number(item.unit_price)
            : (dbItem.discounted_unit_price != null && Number(dbItem.discounted_unit_price) >= 0)
            ? Number(dbItem.discounted_unit_price)
            : (dbItem.unit_price != null && Number(dbItem.unit_price) >= 0)
            ? Number(dbItem.unit_price)
            : (dbItem.total_price != null && Number(dbItem.total_price) >= 0 && qty > 0)
            ? Number(dbItem.total_price) / qty
            : (dbItem.cost != null && Number(dbItem.cost) >= 0 && qty > 0)
            ? Number(dbItem.cost) / qty
            : Number(dbItem.cost ?? 0);

          item.unit_price = agreedPrice;
          item.cost = agreedPrice;
          item.manual_unit_price = agreedPrice;
          item.original_unit_price = Number(item.original_unit_price || dbItem.original_unit_price || dbItem.unit_price || agreedPrice);
          item.discounted_unit_price = (dbItem.discounted_unit_price != null && Number(dbItem.discounted_unit_price) >= 0)
            ? Number(dbItem.discounted_unit_price)
            : (item.discounted_unit_price != null && Number(item.discounted_unit_price) >= 0 ? Number(item.discounted_unit_price) : agreedPrice);
          item.quantity = qty;
          item.description = item.description || dbItem.procedure_name || "Treatment Procedure";
          item.appointment_id = item.appointment_id || dbItem.appointment_id || null;
          item.treatment_plan_id = item.treatment_plan_id || dbItem.plan_id || treatment_plan_id || null;
          item.template_id = item.template_id || dbItem.template_id || null;
          item.source_bundle_id = item.source_bundle_id || dbItem.source_bundle_id || null;
          item.source_bundle_name = item.source_bundle_name || dbItem.source_bundle_name || null;
          item.bundle_instance_id = item.bundle_instance_id || dbItem.bundle_instance_id || null;
          item.bundle_sort_order = item.bundle_sort_order ?? dbItem.bundle_sort_order ?? null;
          // Set bundle_discount_amount to 0 to prevent double discounting because agreedPrice is already net
          item.bundle_discount_amount = 0;
          item.bundle_discount_type = item.bundle_discount_type || dbItem.bundle_discount_type || null;
          item.manual_price_override = true;
          item.manual_override = true;
        }
      }
    }

    // Also resolve prices for appointment procedures (source_type === "procedure")
    const procItemIds = selectedItems
      .filter((it) => it.source_type === "procedure" && it.source_id)
      .map((it) => parseInt(it.source_id, 10))
      .filter((id) => !isNaN(id) && id > 0);

    if (procItemIds.length > 0) {
      const dbProcs = await sql`
        SELECT ap.*, pt.name as template_name, pt.default_cost,
          tpi.id as plan_item_id,
          tpi.plan_id as plan_id,
          tpi.unit_price as plan_unit_price,
          tpi.discounted_unit_price as plan_discounted_unit_price,
          tpi.total_price as plan_total_price,
          tpi.quantity as plan_quantity,
          tpi.cost as plan_cost,
          tpi.procedure_name as plan_procedure_name
        FROM dental_appointment_procedures ap
        LEFT JOIN dental_procedure_templates pt ON ap.template_id = pt.id
        LEFT JOIN dental_treatment_plan_items tpi ON tpi.appointment_procedure_id = ap.id
        WHERE ap.id = ANY(${procItemIds}::int[])
      `;
      const procsMap = new Map();
      for (const row of dbProcs) {
        procsMap.set(Number(row.id), row);
      }

      for (const item of selectedItems) {
        if (item.source_type === "procedure" && procsMap.has(Number(item.source_id))) {
          const dbProc = procsMap.get(Number(item.source_id));
          const qty = Number(item.quantity || dbProc.plan_quantity || 1);
          let agreedPrice = null;
          if (item.unit_price != null && Number(item.unit_price) >= 0) {
            agreedPrice = Number(item.unit_price);
          } else if (dbProc.plan_discounted_unit_price != null && Number(dbProc.plan_discounted_unit_price) >= 0) {
            agreedPrice = Number(dbProc.plan_discounted_unit_price);
          } else if (dbProc.plan_unit_price != null && Number(dbProc.plan_unit_price) >= 0) {
            agreedPrice = Number(dbProc.plan_unit_price);
          } else if (dbProc.plan_total_price != null && Number(dbProc.plan_total_price) >= 0 && qty > 0) {
            agreedPrice = Number(dbProc.plan_total_price) / qty;
          } else if (dbProc.cost_override != null && Number(dbProc.cost_override) >= 0) {
            agreedPrice = Number(dbProc.cost_override);
          } else if (dbProc.discounted_unit_price != null && Number(dbProc.discounted_unit_price) >= 0) {
            agreedPrice = Number(dbProc.discounted_unit_price);
          } else if (dbProc.original_unit_price != null && Number(dbProc.original_unit_price) >= 0) {
            agreedPrice = Number(dbProc.original_unit_price);
          } else if (dbProc.default_cost != null && Number(dbProc.default_cost) >= 0) {
            agreedPrice = Number(dbProc.default_cost);
          } else {
            agreedPrice = 0;
          }

          item.unit_price = agreedPrice;
          item.cost = agreedPrice;
          item.manual_unit_price = agreedPrice;
          item.original_unit_price = Number(item.original_unit_price || dbProc.original_unit_price || agreedPrice);
          item.discounted_unit_price = agreedPrice;
          item.quantity = qty;
          item.description = item.description || dbProc.plan_procedure_name || dbProc.template_name || "Appointment Procedure";
          item.appointment_id = item.appointment_id || dbProc.appointment_id || null;
          item.treatment_plan_id = item.treatment_plan_id || dbProc.plan_id || null;
          item.template_id = item.template_id || dbProc.template_id || null;
          item.bundle_discount_amount = 0;
          item.manual_price_override = true;
          item.manual_override = true;
        }
      }
    }

    const calculation = await calculateBundlePricing(
      selectedItems,
      discount || 0,
      discount_type || "fixed",
      effectiveTaxRate,
      body.pricing_rule_id || "",
    );
    const calculatedItems = calculation.items;
    const bundleStatuses = calculation.bundleStatuses || calculation.statuses || [];
    const bundleDiscountTypes = [...new Set(bundleStatuses.map((status) => status.bundle_discount_type).filter(Boolean))];
    const { subtotal, manualDiscount: discountAmt, taxAmount: taxAmt, total } = calculation.totals;
    const taxRate = effectiveTaxRate;
    const bundleDiscountAmount = calculation.totals.bundleDiscount || 0;

    if (total > 0 && calculatedItems.length === 0) {
      return apiError(
        request,
        "Cannot create an invoice with total greater than zero and no line items",
        400,
        { code: ERROR_CODES.INVOICE_ZERO_LINE_ITEMS }
      );
    }

    const appointmentIds = new Set();
    const procedureIdsToUpdate = [];
    const treatmentPlanItemIdsToUpdate = [];
    const labOrderIdsToUpdate = [];

    for (const item of calculatedItems) {
      if (item.source_type === "procedure" && item.source_id) {
        procedureIdsToUpdate.push(item.source_id);
      } else if (item.source_type === "appointment" && item.appointment_id) {
        appointmentIds.add(item.appointment_id);
      } else if ((item.source_type === "treatment_plan_item" || item.source_type === "treatment_plan") && item.source_id) {
        treatmentPlanItemIdsToUpdate.push(item.source_id);
      } else if ((item.source_type === "lab_order" || item.lab_order_id) && (item.lab_order_id || item.source_id)) {
        labOrderIdsToUpdate.push(item.lab_order_id || item.source_id);
      }
    }

    if (appointment_id) appointmentIds.add(appointment_id);

    // Validate that any invoiced treatment plan item has a completed linked appointment
    if (treatmentPlanItemIdsToUpdate.length > 0) {
      const incompleteTpItems = await sql`
        SELECT tpi.id, tpi.procedure_name, a.status as appt_status
        FROM dental_treatment_plan_items tpi
        LEFT JOIN dental_appointments a ON tpi.appointment_id = a.id
        WHERE tpi.id = ANY(${treatmentPlanItemIdsToUpdate}::int[])
          AND (tpi.appointment_id IS NULL OR a.status != 'completed')
      `;
      if (incompleteTpItems.length > 0) {
        return apiError(
          request,
          'Cannot invoice treatment plan procedure "{procedure_name}". Only items with a completed appointment can be invoiced.',
          400,
          {
            code: ERROR_CODES.INVALID_INPUT,
            params: { procedure_name: incompleteTpItems[0].procedure_name },
          }
        );
      }
    }

    // If procedures have appointments, include them
    if (procedureIdsToUpdate.length > 0) {
      const procAppts = await sql`
        SELECT DISTINCT appointment_id FROM dental_appointment_procedures
        WHERE id = ANY(${procedureIdsToUpdate}::int[]) AND appointment_id IS NOT NULL
      `;
      for (const row of procAppts) {
        if (row.appointment_id) appointmentIds.add(row.appointment_id);
      }
    }

    // Validate that any invoiced lab order belongs to the patient, is not cancelled/archived, and is not already invoiced
    if (labOrderIdsToUpdate.length > 0) {
      const dbLabOrders = await sql`
        SELECT lo.id, lo.patient_id, lo.status, lo.invoice_id, lo.item_name,
               i.invoice_number as linked_invoice_number, i.status as linked_invoice_status
        FROM dental_lab_orders lo
        LEFT JOIN dental_invoices i ON lo.invoice_id = i.id
        WHERE lo.id = ANY(${labOrderIdsToUpdate}::int[])
        FOR UPDATE OF lo
      `;
      const labMap = new Map(dbLabOrders.map((lo) => [Number(lo.id), lo]));
      for (const rawId of labOrderIdsToUpdate) {
        const lid = Number(rawId);
        const lo = labMap.get(lid);
        if (!lo) {
          return apiError(
            request,
            "Lab order #{id} not found",
            404,
            { code: ERROR_CODES.NOT_FOUND, params: { id: lid } }
          );
        }
        if (Number(lo.patient_id) !== Number(patient_id)) {
          return apiError(
            request,
            'Lab order #{id} ("{item_name}") belongs to a different patient',
            400,
            { code: ERROR_CODES.INVALID_INPUT, params: { id: lid, item_name: lo.item_name } }
          );
        }
        if (lo.status === "cancelled" || lo.status === "archived") {
          return apiError(
            request,
            'Cannot invoice {status} lab order #{id} ("{item_name}")',
            400,
            { code: ERROR_CODES.INVALID_INPUT, params: { status: lo.status, id: lid, item_name: lo.item_name } }
          );
        }
        if (lo.invoice_id && lo.linked_invoice_status !== "cancelled") {
          return apiError(
            request,
            'Cannot invoice lab order #{id} ("{item_name}"). It is already invoiced under Invoice #{invoice_number}.',
            409,
            {
              code: ERROR_CODES.ALREADY_INVOICED,
              params: {
                id: lid,
                item_name: lo.item_name,
                invoice_number: lo.linked_invoice_number || lo.invoice_id,
              },
              already_invoiced: true,
              invoice_id: lo.invoice_id,
            }
          );
        }
      }
    }

    let invoiceId = 1;
    try {
      const nextInvoice = await sql`
        SELECT nextval(pg_get_serial_sequence('dental_invoices', 'id')) AS id
      `;
      invoiceId = parseInt(nextInvoice?.[0]?.id || 1, 10);
    } catch {
      const maxRes = await sql`SELECT COALESCE(MAX(id), 0) as max_id FROM dental_invoices`;
      invoiceId = parseInt(maxRes?.[0]?.max_id || 0, 10) + 1;
    }
    const maxRes = await sql`SELECT COALESCE(MAX(id), 0) as max_id FROM dental_invoices`;
    const maxId = parseInt(maxRes?.[0]?.max_id || 0, 10);
    if (invoiceId <= maxId) {
      try {
        await sql`SELECT setval(pg_get_serial_sequence('dental_invoices', 'id'), ${maxId} + 1, true)`;
      } catch {}
      invoiceId = maxId + 1;
    }
    let invNum = `INV-${String(invoiceId).padStart(6, "0")}`;
    const existingNum = await sql`SELECT id FROM dental_invoices WHERE invoice_number = ${invNum} LIMIT 1`;
    if (existingNum.length > 0) {
      invNum = `INV-${String(invoiceId).padStart(6, "0")}-${Date.now().toString().slice(-4)}`;
    }

    const itemsToInsert = [];
    for (const item of calculatedItems) {
      const quantity = parseFloat(item.quantity || 1);
      const unitPrice = parseFloat(item.unit_price || 0);
      const discountedUnitPrice = item.discounted_unit_price != null ? parseFloat(item.discounted_unit_price) : unitPrice;
      const itemTotal = quantity * discountedUnitPrice;
      const manualOverride = Boolean(item.manual_price_override || item.manual_override);
      const description = (item.description || item.name || item.procedure_name || "Invoice Item").trim() || "Invoice Item";

      itemsToInsert.push([
        invoiceId,
        item.source_type || null,
        item.source_id || null,
        item.appointment_id || null,
        item.treatment_plan_id || null,
        description,
        quantity,
        unitPrice,
        itemTotal,
        item.original_unit_price || null,
        item.discounted_unit_price || null,
        item.source_bundle_id || null,
        item.source_bundle_name || null,
        item.bundle_instance_id || null,
        item.bundle_discount_amount || 0,
        item.bundle_discount_type || null,
        manualOverride,
        item.pricing_rule_id || null,
        item.pricing_rule_name || null
      ]);
    }

    const bundleDiscountTypeVal = bundleDiscountTypes.join(",") || body.bundle_discount_type || null;

    // Execute the complete invoice creation and all status updates inside an atomic transaction
    const transactionResults = await sql.transaction((tx) => {
      const operations = [];

      // 1. Insert Invoice
      operations.push(tx`
        INSERT INTO dental_invoices (
          id, invoice_number, patient_id, appointment_id, treatment_plan_id,
          subtotal, discount, discount_type, tax_rate, tax_amount, total,
          status, due_date, notes, created_by, pricing_rule_id,
          pricing_rule_name, bundle_discount_amount, bundle_discount_type
        )
        VALUES (
          ${invoiceId}, ${invNum}, ${patient_id}, ${appointment_id || null},
          ${treatment_plan_id || null}, ${subtotal}, ${discountAmt},
          ${discount_type || "fixed"}, ${taxRate}, ${taxAmt}, ${total},
          'pending', ${due_date || null}, ${notes || null}, ${user.id},
          ${body.pricing_rule_id || null}, ${body.pricing_rule_name || null},
          ${bundleDiscountAmount}, ${bundleDiscountTypeVal}
        )
        RETURNING *
      `);

      // 2. Insert Invoice Items (if any)
      if (itemsToInsert.length > 0) {
        const cols = 19;
        const valuesStr = itemsToInsert.map((_, i) =>
          `(${Array.from({length: cols}, (_, j) => `$${i * cols + j + 1}`).join(', ')})`
        ).join(', ');
        const flatValues = itemsToInsert.flat();
        const insertQuery = `
          INSERT INTO dental_invoice_items (
            invoice_id, source_type, source_id, appointment_id, treatment_plan_id,
            description, quantity, unit_price, total, original_unit_price,
            discounted_unit_price, source_bundle_id, source_bundle_name,
            bundle_instance_id, bundle_discount_amount, bundle_discount_type,
            manual_price_override, pricing_rule_id, pricing_rule_name
          )
          VALUES ${valuesStr}
        `;
        operations.push(tx(insertQuery, flatValues));
      }

      // 3. Mark procedures as invoiced (and any linked treatment plan items)
      if (procedureIdsToUpdate.length > 0) {
        operations.push(tx`
          UPDATE dental_appointment_procedures
          SET is_invoiced = true, updated_at = NOW()
          WHERE id = ANY(${procedureIdsToUpdate}::int[])
        `);
        operations.push(tx`
          UPDATE dental_treatment_plan_items
          SET is_invoiced = true
          WHERE appointment_procedure_id = ANY(${procedureIdsToUpdate}::int[])
        `);
      }

      // 4. Mark treatment plan items as invoiced (and any linked appointment procedures)
      if (treatmentPlanItemIdsToUpdate.length > 0) {
        operations.push(tx`
          UPDATE dental_treatment_plan_items
          SET is_invoiced = true
          WHERE id = ANY(${treatmentPlanItemIdsToUpdate}::int[])
        `);
        operations.push(tx`
          UPDATE dental_appointment_procedures
          SET is_invoiced = true, updated_at = NOW()
          WHERE id IN (
            SELECT appointment_procedure_id 
            FROM dental_treatment_plan_items 
            WHERE id = ANY(${treatmentPlanItemIdsToUpdate}::int[]) AND appointment_procedure_id IS NOT NULL
          )
        `);
      }

      // 5. Update lab orders with invoice reference
      if (labOrderIdsToUpdate.length > 0) {
        operations.push(tx`
          UPDATE dental_lab_orders
          SET invoice_id = ${invoiceId},
              status = CASE WHEN status = 'received' THEN 'delivered' ELSE status END,
              updated_at = NOW()
          WHERE id = ANY(${labOrderIdsToUpdate}::int[])
            AND (invoice_id IS NULL OR invoice_id IN (SELECT id FROM dental_invoices WHERE status = 'cancelled'))
        `);
      }

      // 6. Mark appointments as invoiced
      if (appointmentIds.size > 0) {
        operations.push(tx`
          UPDATE dental_appointments
          SET is_invoiced = true, updated_at = NOW()
          WHERE id = ANY(${Array.from(appointmentIds)}::int[])
        `);
      }

      return operations;
    });

    const createdInvoice = (Array.isArray(transactionResults?.[0]) ? transactionResults[0][0] : transactionResults?.[0]) || {};

    const patientRes = await sql`
      SELECT first_name || ' ' || last_name as name FROM dental_patients WHERE id = ${patient_id}
    `;
    const patient_name = patientRes.length ? patientRes[0].name : "";

    const oldOutstandingRes = await sql`
      SELECT COALESCE(SUM(CASE WHEN status IN ('paid', 'cancelled') THEN 0 ELSE GREATEST(0, total - COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = dental_invoices.id), 0)) END), 0) as old_outstanding
      FROM dental_invoices
      WHERE patient_id = ${patient_id} AND id != ${invoiceId}
    `;
    const old_outstanding = parseFloat(oldOutstandingRes[0]?.old_outstanding || 0);

    const fullInvoice = {
      ...createdInvoice,
      patient_name,
      old_outstanding,
      paid_amount: 0,
      outstanding: parseFloat(createdInvoice.total || 0),
    };

    await logAudit(
      user.id,
      "CREATE_INVOICE",
      "invoice",
      createdInvoice.id,
      null,
      createdInvoice,
      request,
    );
    return Response.json({ invoice: fullInvoice }, { status: 201 });
  } catch (e) {
    console.error("Create invoice error:", e);
    return Response.json(
      { error: "Failed to create invoice" },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { id, status, action } = body;

    if (!id) {
      return apiError(request, "Invoice ID required", 400, { code: ERROR_CODES.INVALID_INPUT });
    }

    const existingRows = await sql`
      SELECT * FROM dental_invoices WHERE id = ${id} LIMIT 1
    `;
    if (!existingRows.length) {
      return apiError(request, "Invoice not found", 404, { code: ERROR_CODES.NOT_FOUND });
    }
    const existing = existingRows[0];

    if (action === "cancel" || status === "cancelled") {
      // Guard against cancelling an invoice with recorded payments
      const paymentRows = await sql`
        SELECT COALESCE(SUM(amount), 0) as paid_amount, COUNT(*) as payment_count
        FROM dental_payments
        WHERE invoice_id = ${id}
      `;
      const paid = parseFloat(paymentRows[0]?.paid_amount || 0);
      if (paid > 0) {
        return Response.json(
          {
            error: `Cannot cancel invoice with recorded payments (${paid.toFixed(2)} already paid). Please void or refund the payments first.`,
            paid_amount: paid,
          },
          { status: 400 },
        );
      }

      // Find linked commissions to void or reverse non-destructively
      const linkedCommissions = await sql`
        SELECT c.*
        FROM dental_doctor_commissions c
        JOIN dental_invoice_items ii ON c.invoice_item_id = ii.id
        WHERE ii.invoice_id = ${id}
          AND c.status NOT IN ('voided', 'cancelled', 'reversed')
      `;

      const docIds = [...new Set(linkedCommissions.map((c) => c.doctor_id))];
      const paidSheets = docIds.length > 0 ? await sql`
        SELECT user_id, month, year, status
        FROM dental_payroll_sheets
        WHERE user_id = ANY(${docIds}::int[]) AND status IN ('approved', 'paid')
      ` : [];
      const paidSheetsSet = new Set(
        paidSheets.map((s) => `${s.user_id}-${s.month}-${s.year}`)
      );

      let clinicTimezone = "Asia/Riyadh";
      try {
        clinicTimezone = await getClinicTimezone();
      } catch {}

      const commIds = linkedCommissions.map((c) => Number(c.id)).filter(Boolean);
      const existingReversals = commIds.length > 0 ? await sql`
        SELECT reversal_of_id
        FROM dental_doctor_commissions
        WHERE reversal_of_id = ANY(${commIds}::int[])
      `.catch(() => []) : [];
      const alreadyReversedIds = new Set(
        (existingReversals || []).map((r) => Number(r.reversal_of_id))
      );

      // Execute cancellation and reset all linked items atomically
      const txResults = await sql.transaction((tx) => {
        const operations = [
          // 1. Update invoice status to cancelled
          tx`
            UPDATE dental_invoices
            SET status = 'cancelled', updated_at = NOW()
            WHERE id = ${id}
            RETURNING *
          `,
          // 2. Reset procedure invoiced flags
          tx`
            UPDATE dental_appointment_procedures
            SET is_invoiced = false, updated_at = NOW()
            WHERE id IN (
              SELECT source_id FROM dental_invoice_items 
              WHERE invoice_id = ${id} AND source_type = 'procedure' AND source_id IS NOT NULL
            )
          `,
          // 3. Reset treatment plan items invoiced flags
          tx`
            UPDATE dental_treatment_plan_items
            SET is_invoiced = false
            WHERE id IN (
              SELECT source_id FROM dental_invoice_items 
              WHERE invoice_id = ${id} AND source_type IN ('treatment_plan_item', 'treatment_plan') AND source_id IS NOT NULL
            )
          `,
          // 4. Reset appointments invoiced flag
          tx`
            UPDATE dental_appointments
            SET is_invoiced = false, updated_at = NOW()
            WHERE id = ${existing.appointment_id || 0}
               OR id IN (
                 SELECT appointment_id FROM dental_invoice_items
                 WHERE invoice_id = ${id} AND appointment_id IS NOT NULL
               )
          `,
          // 5. Unlink lab orders
          tx`
            UPDATE dental_lab_orders
            SET invoice_id = NULL, updated_at = NOW()
            WHERE invoice_id = ${id}
          `,
        ];

        // 6. Non-destructive commission voiding / negative reversal
        for (const comm of linkedCommissions) {
          const commDate = comm.created_at ? new Date(comm.created_at) : new Date();
          const localDateStr = getTimeContext(commDate, clinicTimezone)?.localDate || commDate.toISOString().slice(0, 10);
          const [yearStr, monthStr] = localDateStr.split("-");
          const commYear = parseInt(yearStr, 10) || commDate.getUTCFullYear();
          const commMonth = parseInt(monthStr, 10) || (commDate.getUTCMonth() + 1);
          const isPaidInPayroll =
            comm.status === "paid" ||
            paidSheetsSet.has(`${comm.doctor_id}-${commMonth}-${commYear}`);

          if (isPaidInPayroll) {
            if (!alreadyReversedIds.has(Number(comm.id))) {
              operations.push(tx`
                INSERT INTO dental_doctor_commissions (
                  doctor_id, invoice_item_id, commission_amount, commission_rate, status, reversal_of_id, void_reason, created_at, updated_at
                )
                VALUES (
                  ${comm.doctor_id}, ${comm.invoice_item_id}, ${-Math.abs(parseFloat(comm.commission_amount))},
                  ${comm.commission_rate}, 'reversed', ${comm.id}, 'Reversal: invoice cancelled after payroll payout', NOW(), NOW()
                )
              `);
            }
          } else {
            operations.push(tx`
              UPDATE dental_doctor_commissions
              SET status = 'voided', voided_at = NOW(), void_reason = 'Invoice cancelled', updated_at = NOW()
              WHERE id = ${comm.id}
            `);
          }
        }

        return operations;
      });

      const updatedInvoice = txResults[0][0];

      await logAudit(
        user.id,
        "CANCEL_INVOICE",
        "invoice",
        id,
        existing,
        updatedInvoice,
        request,
      );

      return Response.json({ success: true, invoice: updatedInvoice });
    }

    return Response.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    console.error("PUT invoice error:", err);
    return Response.json({ error: err.message || "Failed to update invoice" }, { status: 500 });
  }
}

