import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import { calculateBundlePricing } from "../../utils/procedure-pricing.js";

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
      query += ` AND i.status = $${idx++}`;
      values.push(status);
    }
    if (search) {
      query += ` AND (i.invoice_number ILIKE $${idx} OR p.first_name || ' ' || p.last_name ILIKE $${idx} OR p.file_number ILIKE $${idx} OR CAST(i.id AS TEXT) ILIKE $${idx})`;
      values.push(`%${search}%`);
      idx++;
    }
    query += ` ORDER BY i.created_at DESC LIMIT $${idx++} OFFSET $${idx++}`;
    values.push(limit, offset);

    const invoices = await sql(query, values);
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
    return Response.json({ error: e.message || "Failed to load invoices" }, { status: 500 });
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

    const nextInvoice = await sql`
      SELECT nextval(pg_get_serial_sequence('dental_invoices', 'id')) AS id
    `;
    const invoiceId = parseInt(nextInvoice[0].id, 10);
    const invNum = `INV-${String(invoiceId).padStart(6, "0")}`;

    const appointmentIds = new Set();
    const itemsToInsert = [];
    const procedureIdsToUpdate = [];
    const treatmentPlanItemIdsToUpdate = [];
    const labOrderIdsToUpdate = [];

    for (const item of calculatedItems) {
      const quantity = parseFloat(item.quantity || 1);
      const itemTotal = quantity * parseFloat(item.discounted_unit_price ?? item.unit_price ?? 0);
      const manualOverride = Boolean(item.manual_price_override || item.manual_override);

      itemsToInsert.push([
        invoiceId,
        item.source_type || null,
        item.source_id || null,
        item.appointment_id || null,
        item.treatment_plan_id || null,
        item.description,
        item.quantity,
        item.unit_price,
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
        return Response.json(
          {
            error: `Cannot invoice treatment plan procedure "${incompleteTpItems[0].procedure_name}". Only items with a completed appointment can be invoiced.`,
          },
          { status: 400 },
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

    const createdInvoice = transactionResults[0][0];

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
      return Response.json({ error: "Invoice ID required" }, { status: 400 });
    }

    const existingRows = await sql`
      SELECT * FROM dental_invoices WHERE id = ${id} LIMIT 1
    `;
    if (!existingRows.length) {
      return Response.json({ error: "Invoice not found" }, { status: 404 });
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

      // Execute cancellation and reset all linked items atomically
      const txResults = await sql.transaction((tx) => {
        return [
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

