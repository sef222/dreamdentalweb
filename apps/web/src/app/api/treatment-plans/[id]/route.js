import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import {
  ensureTreatmentPlanSchema,
  syncAppointmentProceduresToTreatmentPlan,
  updatePlanEstimatedCost,
} from "../../utils/treatment-plan-schema.js";
import { checkLabOrderPlanLinkEnabled } from "../../utils/migration.js";
import { apiError, ERROR_CODES } from "../../utils/api-localization.js";
import { sanitizeLabOrder } from "../../utils/money-visibility.js";

async function getIdFromParamsOrUrl(request, context, body) {
  if (context?.params?.id) return context.params.id;
  if (context?.params && typeof context.params.then === "function") {
    try {
      const resolved = await context.params;
      if (resolved?.id) return resolved.id;
    } catch {}
  }
  if (body?.id) return body.id;
  try {
    const url = new URL(request.url, "http://localhost");
    const qId = url.searchParams.get("id");
    if (qId) return qId;
    const pathParts = url.pathname.split("/").filter(Boolean);
    const last = pathParts[pathParts.length - 1];
    if (last && last !== "route" && last !== "treatment-plans") return last;
  } catch {}
  return null;
}

export async function GET(request, context) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_treatment_plans");
  if (denied) return denied;

  await ensureTreatmentPlanSchema();
  const rawId = await getIdFromParamsOrUrl(request, context);
  const id = parseInt(rawId, 10);
  if (isNaN(id) || id <= 0) return Response.json({ error: "Invalid plan ID" }, { status: 400 });

  // 1. Plan & Patient info
  const planRows = await sql`
    SELECT tp.*,
      p.first_name || ' ' || p.last_name as patient_name,
      p.file_number,
      (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as patient_phone,
      u.first_name || ' ' || u.last_name as dentist_name
    FROM dental_treatment_plans tp
    LEFT JOIN dental_patients p ON tp.patient_id = p.id
    LEFT JOIN dental_users u ON tp.dentist_id = u.id
    WHERE tp.id = ${id}
    LIMIT 1
  `;
  if (!planRows.length) {
    return Response.json({ error: "Treatment plan not found" }, { status: 404 });
  }
  const plan = planRows[0];

  // Ensure procedures from linked appointments are synchronized
  const linkedAppts = await sql`
    SELECT DISTINCT a.id, a.status 
    FROM dental_appointments a
    WHERE a.treatment_plan_id = ${id}
       OR a.id IN (SELECT appointment_id FROM dental_treatment_plan_items WHERE plan_id = ${id} AND appointment_id IS NOT NULL)
  `;
  for (const appt of linkedAppts) {
    await syncAppointmentProceduresToTreatmentPlan(appt.id, id, appt.status);
  }

  // 2. Generic procedures / items
  const items = await sql`
    SELECT tpi.*,
      a.status as appointment_status,
      a.scheduled_at as appointment_scheduled_at
    FROM dental_treatment_plan_items tpi
    LEFT JOIN dental_appointments a ON tpi.appointment_id = a.id
    WHERE tpi.plan_id = ${id}
    ORDER BY tpi.sort_order ASC, tpi.id ASC
  `;

  // 3. Appointments from Appointments module (all plan-linked appointments)
  const appointments = await sql`
    SELECT a.id, a.scheduled_at, a.duration_minutes, a.status, a.notes, a.treatment_type,
      u.first_name || ' ' || u.last_name as dentist_name,
      c.name as chair_name
    FROM dental_appointments a
    LEFT JOIN dental_users u ON a.dentist_id = u.id
    LEFT JOIN dental_chairs c ON a.chair_id = c.id
    WHERE a.treatment_plan_id = ${id}
       OR a.id IN (SELECT appointment_id FROM dental_treatment_plan_items WHERE plan_id = ${id} AND appointment_id IS NOT NULL)
    ORDER BY a.scheduled_at ASC
  `;

  // Chronologically next upcoming appointment for patient/plan from real source of truth
  const upcomingApptRows = await sql`
    SELECT a.id, a.scheduled_at, a.duration_minutes, a.status, a.notes, a.treatment_type, a.treatment_plan_id,
      u.first_name || ' ' || u.last_name as dentist_name,
      c.name as chair_name,
      CASE 
        WHEN (a.treatment_plan_id = ${id} OR a.id IN (
          SELECT appointment_id FROM dental_treatment_plan_items WHERE plan_id = ${id} AND appointment_id IS NOT NULL
        )) THEN 1
        WHEN (a.treatment_plan_id IS NOT NULL AND a.treatment_plan_id != ${id}) OR a.id IN (
          SELECT appointment_id FROM dental_treatment_plan_items WHERE plan_id != ${id} AND appointment_id IS NOT NULL
        ) THEN 3
        ELSE 2
      END as relevancy_rank
    FROM dental_appointments a
    LEFT JOIN dental_users u ON a.dentist_id = u.id
    LEFT JOIN dental_chairs c ON a.chair_id = c.id
    WHERE a.patient_id = ${plan.patient_id}
      AND (
        a.scheduled_at >= NOW()
        OR (a.scheduled_at + (COALESCE(a.duration_minutes, 30) || ' minutes')::interval) >= NOW()
        OR (a.scheduled_at >= (NOW() - INTERVAL '12 hours') AND a.status IN ('scheduled', 'confirmed', 'in_progress', 'arrived'))
      )
      AND a.status NOT IN ('cancelled', 'completed', 'no-show')
    ORDER BY relevancy_rank ASC, a.scheduled_at ASC
  `;
  // Exclude appointments claimed by other treatment plans (relevancy_rank = 3)
  const relevantUpcoming = upcomingApptRows.filter((a) => a.relevancy_rank < 3);
  const upcoming_appointment = relevantUpcoming[0] || null;
  if (upcoming_appointment) {
    plan.upcoming_appointment = upcoming_appointment.scheduled_at;
    plan.upcoming_appointment_id = upcoming_appointment.id;
  } else {
    plan.upcoming_appointment = null;
    plan.upcoming_appointment_id = null;
  }

  // 4. Lab Orders from source of truth (dental_lab_orders)
  // Restricted to users with view_labs or view_appointments (matching GET /api/labs permission rule)
  const canViewLabs = !requirePermission(user, ["view_labs", "view_appointments"]);

  let labOrders = [];
  if (canViewLabs) {
    const rawLabOrders = await sql`
      SELECT lo.*,
        u.first_name || ' ' || u.last_name as doctor_name,
        a.scheduled_at as appointment_scheduled_at,
        i.invoice_number,
        tpi.procedure_name
      FROM dental_lab_orders lo
      LEFT JOIN dental_users u ON lo.doctor_id = u.id
      LEFT JOIN dental_appointments a ON lo.appointment_id = a.id
      LEFT JOIN dental_invoices i ON lo.invoice_id = i.id
      LEFT JOIN dental_treatment_plan_items tpi ON lo.procedure_id = tpi.id
      WHERE lo.treatment_plan_id = ${id}
      ORDER BY lo.created_at DESC
    `;
    labOrders = rawLabOrders;
  }

  plan.lab_orders = labOrders;
  plan.lab_orders_visible = canViewLabs;
  plan.lab_link_enabled = checkLabOrderPlanLinkEnabled();

  const labOrdersByProcId = new Map();
  for (const lo of labOrders) {
    if (lo.procedure_id) {
      const list = labOrdersByProcId.get(Number(lo.procedure_id)) || [];
      list.push(lo);
      labOrdersByProcId.set(Number(lo.procedure_id), list);
    }
  }

  for (const item of items) {
    const directLabs = labOrdersByProcId.get(Number(item.id)) || [];
    item.lab_orders = directLabs;
    item.lab_order = directLabs[0] || null;
    item.has_lab_order = directLabs.length > 0;
  }

  // 5. Invoices & actual amount_paid from Financial module (reference only)
  const planItemIds = new Set(items.map((it) => Number(it.id)));
  const planApIds = new Set(items.map((it) => Number(it.appointment_procedure_id)).filter(Boolean));
  const planApptIds = new Set(items.map((it) => Number(it.appointment_id)).filter(Boolean));
  for (const a of appointments) {
    if (a.id) planApptIds.add(Number(a.id));
  }

  const rawInvoices = await sql`
    SELECT DISTINCT i.id, i.invoice_number, i.status, i.total, i.subtotal, i.discount, i.created_at, i.treatment_plan_id
    FROM dental_invoices i
    LEFT JOIN dental_invoice_items dii ON dii.invoice_id = i.id
    WHERE i.treatment_plan_id = ${id}
       OR dii.treatment_plan_id = ${id}
       OR (dii.source_type = 'treatment_plan_item' AND dii.source_id IN (
            SELECT id FROM dental_treatment_plan_items WHERE plan_id = ${id}
          ))
       OR (dii.source_type = 'procedure' AND dii.source_id IN (
            SELECT appointment_procedure_id FROM dental_treatment_plan_items WHERE plan_id = ${id} AND appointment_procedure_id IS NOT NULL
          ))
       OR (dii.appointment_id IS NOT NULL AND dii.appointment_id IN (
            SELECT appointment_id FROM dental_treatment_plan_items WHERE plan_id = ${id} AND appointment_id IS NOT NULL
          ))
    ORDER BY i.created_at DESC
  `;

  let totalPlanPaid = 0;
  const invoices = [];

  for (const inv of rawInvoices) {
    const pmtRes = await sql`SELECT COALESCE(SUM(amount), 0) as paid FROM dental_payments WHERE invoice_id = ${inv.id}`;
    const invPaid = Number(pmtRes[0]?.paid || 0);
    const invTotal = Number(inv.total || 0);

    const invoiceItems = await sql`SELECT * FROM dental_invoice_items WHERE invoice_id = ${inv.id}`;
    const matchingItems = invoiceItems.filter((dii) => {
      if (Number(dii.treatment_plan_id) === id) return true;
      if (dii.source_type === "treatment_plan" && Number(dii.source_id) === id) return true;
      if (dii.source_type === "treatment_plan_item" && planItemIds.has(Number(dii.source_id))) return true;
      if (dii.source_type === "procedure" && planApIds.has(Number(dii.source_id))) return true;
      if (dii.appointment_id && planApptIds.has(Number(dii.appointment_id))) return true;
      if (inv.treatment_plan_id === id && !dii.treatment_plan_id) return true;
      return false;
    });

    let planItemsTotal = 0;
    if (invoiceItems.length > 0) {
      planItemsTotal = matchingItems.reduce((sum, it) => sum + Number(it.total || 0), 0);
    } else if (inv.treatment_plan_id === id) {
      planItemsTotal = invTotal;
    }

    const payRatio = invTotal > 0 ? Math.min(1, Math.max(0, invPaid / invTotal)) : 1;
    const planPaid = Math.min(planItemsTotal, planItemsTotal * payRatio);
    totalPlanPaid += planPaid;

    invoices.push({
      ...inv,
      paid_amount: invPaid,
      plan_paid_amount: planPaid,
      plan_items_total: planItemsTotal,
    });
  }

  const amount_paid = totalPlanPaid;

  // 6. History log
  const history = await sql`
    SELECT *
    FROM dental_treatment_plan_history
    WHERE plan_id = ${id}
    ORDER BY created_at DESC
    LIMIT 100
  `;

  // Financial summary calculations
  const estimated_total = items
    .filter((i) => i.status !== "cancelled")
    .reduce((sum, item) => {
      const qty = Number(item.quantity || 1);
      const price = (item.discounted_unit_price != null && Number(item.discounted_unit_price) >= 0)
        ? Number(item.discounted_unit_price)
        : (item.unit_price != null && Number(item.unit_price) >= 0)
        ? Number(item.unit_price)
        : (item.total_price != null && Number(item.total_price) >= 0 && qty > 0)
        ? Number(item.total_price) / qty
        : Number(item.cost ?? 0);
      const itemTotal = (item.total_price != null && Number(item.total_price) >= 0)
        ? Number(item.total_price)
        : qty * price;
      return sum + itemTotal;
    }, 0);

  const discount = Number(plan.discount || 0);
  const final_total = Math.max(0, estimated_total - discount);
  const remaining_balance = Math.max(0, final_total - amount_paid);

  // Progress calculations
  const total_procedures = items.length;
  const completed_procedures = items.filter((i) => i.status === "completed").length;
  const in_progress_procedures = items.filter((i) => i.status === "in_progress").length;
  const planned_procedures = items.filter((i) => !i.status || i.status === "planned").length;
  const cancelled_procedures = items.filter((i) => i.status === "cancelled").length;
  const active_denominator = total_procedures - cancelled_procedures;
  const progress_percent = active_denominator > 0
    ? Math.round((completed_procedures / active_denominator) * 100)
    : 0;

  const completed_appointments_count = appointments.filter((a) => a.status === "completed").length;

  const sanitizedLabOrders = labOrders.map((lo) => sanitizeLabOrder(lo, user));
  plan.lab_orders = sanitizedLabOrders;

  const sanitizedItems = items.map((item) => {
    const itSan = { ...item };
    if (Array.isArray(itSan.lab_orders)) {
      itSan.lab_orders = itSan.lab_orders.map((lo) => sanitizeLabOrder(lo, user));
    }
    if (itSan.lab_order) {
      itSan.lab_order = sanitizeLabOrder(itSan.lab_order, user);
    }
    return itSan;
  });

  return Response.json({
    plan,
    items: sanitizedItems,
    appointments,
    lab_orders: sanitizedLabOrders,
    lab_orders_visible: canViewLabs,
    lab_link_enabled: checkLabOrderPlanLinkEnabled(),
    invoices,
    history,
    financials: {
      estimated_total,
      discount,
      discount_type: plan.discount_type || "fixed",
      final_total,
      amount_paid,
      remaining_balance,
    },
    progress: {
      total: total_procedures,
      completed: completed_procedures,
      in_progress: in_progress_procedures,
      planned: planned_procedures,
      cancelled: cancelled_procedures,
      percent: progress_percent,
    },
    appointments_summary: {
      total: appointments.length,
      upcoming: upcoming_appointment,
      completed_count: completed_appointments_count,
    },
  });
}

export async function PUT(request, context) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_treatment_plans");
  if (denied) return denied;

  await ensureTreatmentPlanSchema();
  const body = await request.json().catch(() => ({}));
  const rawId = await getIdFromParamsOrUrl(request, context, body);
  const id = parseInt(rawId, 10);
  if (isNaN(id) || id <= 0) return Response.json({ error: "Invalid plan ID" }, { status: 400 });

  const userName = user.first_name ? `${user.first_name} ${user.last_name}` : user.username || "Staff";

  // Action: Add Procedure
  if (body.action === "add_procedure") {
    const { procedure_name, description, quantity, unit_price, status, notes, tooth_numbers } = body;
    if (!procedure_name) {
      return Response.json({ error: "Procedure name required" }, { status: 400 });
    }
    const qty = Number(quantity || 1);
    const price = Number(unit_price || 0);
    const total = qty * price;
    const procStatus = status || "planned";

    let toothArr = [];
    if (Array.isArray(tooth_numbers)) {
      toothArr = tooth_numbers.map(s => String(s).trim().replace(/^#/, '')).filter(Boolean);
    } else if (typeof tooth_numbers === 'string' && tooth_numbers.trim()) {
      toothArr = tooth_numbers.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean);
    }

    const maxOrder = await sql`
      SELECT COALESCE(MAX(sort_order), 0) + 1 as next_order
      FROM dental_treatment_plan_items
      WHERE plan_id = ${id}
    `;
    const nextOrder = maxOrder[0]?.next_order || 0;

    const inserted = await sql`
      INSERT INTO dental_treatment_plan_items (
        plan_id, procedure_name, description, tooth_numbers, quantity, unit_price, total_price, cost, status, notes, sort_order
      )
      VALUES (
        ${id}, ${procedure_name}, ${description || null}, ${toothArr}, ${qty}, ${price}, ${total}, ${total}, ${procStatus}, ${notes || null}, ${nextOrder}
      )
      RETURNING *
    `;

    await updatePlanEstimatedCost(id);

    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
      VALUES (
        ${id}, ${user.id}, ${userName}, 'procedure_added',
        ${`Added procedure: ${procedure_name} (${qty}x)`},
        ${JSON.stringify({ procedure: inserted[0] })}::jsonb
      )
    `;

    return Response.json({ item: inserted[0] });
  }

  // Action: Update Procedure
  if (body.action === "update_procedure") {
    const { item_id, procedure_name, description, quantity, unit_price, status, notes, tooth_numbers } = body;
    if (!item_id) return Response.json({ error: "item_id required" }, { status: 400 });

    const existingItem = await sql`
      SELECT * FROM dental_treatment_plan_items WHERE id = ${item_id} AND plan_id = ${id} LIMIT 1
    `;
    if (!existingItem.length) {
      return Response.json({ error: "Procedure not found" }, { status: 404 });
    }
    const prev = existingItem[0];
    const qty = quantity != null ? Number(quantity) : Number(prev.quantity || 1);
    const price = unit_price != null ? Number(unit_price) : Number(prev.unit_price || 0);
    const total = qty * price;
    const newStatus = status || prev.status || "planned";
    const newName = procedure_name || prev.procedure_name;

    let toothArr = prev.tooth_numbers || [];
    if (tooth_numbers !== undefined) {
      if (Array.isArray(tooth_numbers)) {
        toothArr = tooth_numbers.map(s => String(s).trim().replace(/^#/, '')).filter(Boolean);
      } else if (typeof tooth_numbers === 'string') {
        toothArr = tooth_numbers.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean);
      } else if (tooth_numbers === null) {
        toothArr = [];
      }
    }

    const updated = await sql`
      UPDATE dental_treatment_plan_items
      SET
        procedure_name = ${newName},
        description = ${description !== undefined ? description : prev.description},
        tooth_numbers = ${toothArr},
        quantity = ${qty},
        unit_price = ${price},
        total_price = ${total},
        cost = ${total},
        status = ${newStatus},
        notes = ${notes !== undefined ? notes : prev.notes}
      WHERE id = ${item_id} AND plan_id = ${id}
      RETURNING *
    `;

    await updatePlanEstimatedCost(id);

    if (prev.appointment_procedure_id && newStatus) {
      const apStatus = newStatus === "completed" ? "completed" : newStatus === "in_progress" ? "in_progress" : "pending";
      await sql`
        UPDATE dental_appointment_procedures
        SET status = ${apStatus}
        WHERE id = ${prev.appointment_procedure_id}
      `;
    }

    let desc = `Updated procedure: ${newName}`;
    if (prev.status !== newStatus) {
      desc = `Changed status of "${newName}" to ${newStatus}`;
    }

    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
      VALUES (
        ${id}, ${user.id}, ${userName}, 'procedure_updated',
        ${desc},
        ${JSON.stringify({ before: prev, after: updated[0] })}::jsonb
      )
    `;

    return Response.json({ item: updated[0] });
  }

  // Action: Delete Procedure
  if (body.action === "delete_procedure") {
    const { item_id } = body;
    if (!item_id) return Response.json({ error: "item_id required" }, { status: 400 });

    const existingItem = await sql`
      SELECT * FROM dental_treatment_plan_items WHERE id = ${item_id} AND plan_id = ${id} LIMIT 1
    `;
    if (existingItem.length) {
      const prev = existingItem[0];

      if (prev.is_invoiced) {
        return apiError(
          request,
          "Cannot delete an invoiced procedure. Please void or cancel the associated invoice first.",
          400,
          { code: ERROR_CODES.INVOICED_ORDER_MUTATION_PROHIBITED }
        );
      }

      // Check for linked invoiced lab orders
      const invoicedLinkedLabs = await sql`
        SELECT lo.id, lo.item_name, lo.invoice_id, i.invoice_number
        FROM dental_lab_orders lo
        LEFT JOIN dental_invoices i ON lo.invoice_id = i.id
        WHERE lo.procedure_id = ${item_id} AND lo.invoice_id IS NOT NULL AND (i.status IS NULL OR i.status != 'cancelled')
      `;
      if (invoicedLinkedLabs.length > 0) {
        return apiError(
          request,
          'Cannot delete procedure linked to invoiced lab order #{id} ("{item_name}"). Void or cancel Invoice #{invoice_number} first.',
          400,
          {
            code: ERROR_CODES.INVOICED_ORDER_MUTATION_PROHIBITED,
            params: {
              id: invoicedLinkedLabs[0].id,
              item_name: invoicedLinkedLabs[0].item_name,
              invoice_number: invoicedLinkedLabs[0].invoice_number || invoicedLinkedLabs[0].invoice_id,
            },
          }
        );
      }

      // Audit and detach linked unbilled lab orders
      const linkedOrders = await sql`
        SELECT id, item_name, lab_name FROM dental_lab_orders WHERE procedure_id = ${item_id}
      `;

      await sql`DELETE FROM dental_treatment_plan_items WHERE id = ${item_id} AND plan_id = ${id}`;
      if (prev.appointment_procedure_id) {
        await sql`DELETE FROM dental_appointment_procedures WHERE id = ${prev.appointment_procedure_id}`;
      }
      await updatePlanEstimatedCost(id);

      await sql`
        INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
        VALUES (
          ${id}, ${user.id}, ${userName}, 'procedure_deleted',
          ${`Removed procedure: ${prev.procedure_name}`},
          ${JSON.stringify({ removed: prev })}::jsonb
        )
      `;

      for (const lo of linkedOrders) {
        await logAudit(
          user.id,
          "DETACH_LAB_ORDER_PROCEDURE",
          "lab_order",
          lo.id,
          { procedure_id: item_id },
          { procedure_id: null },
          request
        );
        await sql`
          INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
          VALUES (
            ${id}, ${user.id}, ${userName}, 'lab_order_procedure_detached',
            ${`Lab order #${lo.id} ("${lo.item_name}") detached from procedure "${prev.procedure_name}" (procedure deleted)`},
            ${JSON.stringify({ order_id: lo.id, procedure_id: item_id, procedure_name: prev.procedure_name })}::jsonb
          )
        `.catch((e) => console.error("Error logging history for detached lab order:", e));
      }
    }

    return Response.json({ success: true });
  }

  // Action: Reorder Procedures
  if (body.action === "reorder_procedures") {
    const { order } = body;
    if (Array.isArray(order)) {
      for (const entry of order) {
        await sql`
          UPDATE dental_treatment_plan_items
          SET sort_order = ${entry.sort_order}
          WHERE id = ${entry.id} AND plan_id = ${id}
        `;
      }
      await sql`
        INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description)
        VALUES (${id}, ${user.id}, ${userName}, 'procedure_reorder', 'Reordered procedures')
      `;
    }
    return Response.json({ success: true });
  }

  // Action: Add Note
  if (body.action === "add_note") {
    const { note } = body;
    if (!note || !note.trim()) {
      return Response.json({ error: "Note text required" }, { status: 400 });
    }

    const currentPlan = await sql`SELECT notes FROM dental_treatment_plans WHERE id = ${id} LIMIT 1`;
    const existingNotes = currentPlan[0]?.notes || "";
    const timestamp = new Date().toLocaleString("en", { dateStyle: "short", timeStyle: "short" });
    const formattedNote = `[${timestamp} · ${userName}]\n${note.trim()}`;
    const combinedNotes = existingNotes ? `${existingNotes}\n\n${formattedNote}` : formattedNote;

    await sql`
      UPDATE dental_treatment_plans
      SET notes = ${combinedNotes}, updated_at = NOW()
      WHERE id = ${id}
    `;

    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
      VALUES (
        ${id}, ${user.id}, ${userName}, 'note_added',
        ${`Added note: "${note.trim().slice(0, 80)}${note.trim().length > 80 ? "..." : ""}"`},
        ${JSON.stringify({ note: note.trim() })}::jsonb
      )
    `;

    return Response.json({ notes: combinedNotes });
  }

  // General Plan Update: Status, Title, Description, Discount, Dentist
  const existingPlan = await sql`SELECT * FROM dental_treatment_plans WHERE id = ${id} LIMIT 1`;
  if (!existingPlan.length) return Response.json({ error: "Plan not found" }, { status: 404 });
  const prevPlan = existingPlan[0];

  const newStatus = body.status !== undefined ? body.status : prevPlan.status;
  const newTitle = body.title !== undefined ? body.title : prevPlan.title;
  const newDesc = body.description !== undefined ? body.description : prevPlan.description;
  const newNotes = body.notes !== undefined ? body.notes : prevPlan.notes;
  const newDentist = body.dentist_id !== undefined ? body.dentist_id : prevPlan.dentist_id;
  const newDiscount = body.discount !== undefined ? Number(body.discount) : Number(prevPlan.discount || 0);
  const newDiscountType = body.discount_type !== undefined ? body.discount_type : prevPlan.discount_type || "fixed";

  const updated = await sql`
    UPDATE dental_treatment_plans
    SET
      status = ${newStatus},
      title = ${newTitle},
      description = ${newDesc},
      notes = ${newNotes},
      dentist_id = ${newDentist},
      discount = ${newDiscount},
      discount_type = ${newDiscountType},
      approved_by = CASE WHEN ${newStatus} = 'approved' AND approved_by IS NULL THEN ${user.id} ELSE approved_by END,
      approved_at = CASE WHEN ${newStatus} = 'approved' AND approved_at IS NULL THEN NOW() ELSE approved_at END,
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `;

  if (prevPlan.status !== newStatus) {
    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description)
      VALUES (
        ${id}, ${user.id}, ${userName}, 'status_change',
        ${`Changed plan status from ${prevPlan.status} to ${newStatus}`}
      )
    `;
  }

  if (Number(prevPlan.discount || 0) !== newDiscount) {
    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description)
      VALUES (
        ${id}, ${user.id}, ${userName}, 'financial_change',
        ${`Adjusted plan discount to ${newDiscount}`}
      )
    `;
  }

  await logAudit(user.id, "UPDATE_TREATMENT_PLAN", "treatment_plan", id, prevPlan, updated[0], request);
  return Response.json({ plan: updated[0] });
}

export async function DELETE(request, context) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_treatment_plans");
  if (denied) return denied;

  const rawId = await getIdFromParamsOrUrl(request, context);
  const id = parseInt(rawId, 10);
  if (isNaN(id) || id <= 0) return Response.json({ error: "Invalid plan ID" }, { status: 400 });

  const existing = await sql`SELECT * FROM dental_treatment_plans WHERE id = ${id} LIMIT 1`;
  if (!existing.length) return Response.json({ error: "Plan not found" }, { status: 404 });

  // 1. Guard against deleting a plan that has invoiced items
  const invoiced = await sql`
    SELECT id FROM dental_treatment_plan_items
    WHERE plan_id = ${id} AND is_invoiced = true
    LIMIT 1
  `;
  if (invoiced.length > 0) {
    return apiError(
      request,
      "Cannot delete treatment plan with invoiced procedures. Please void or cancel the associated invoices first.",
      400,
      { code: ERROR_CODES.INVOICED_ORDER_MUTATION_PROHIBITED }
    );
  }

  // Guard against deleting a plan that has invoiced lab orders
  const invoicedLabs = await sql`
    SELECT lo.id, lo.item_name, lo.invoice_id, i.invoice_number
    FROM dental_lab_orders lo
    LEFT JOIN dental_invoices i ON lo.invoice_id = i.id
    WHERE lo.treatment_plan_id = ${id} AND lo.invoice_id IS NOT NULL AND (i.status IS NULL OR i.status != 'cancelled')
    LIMIT 1
  `;
  if (invoicedLabs.length > 0) {
    return apiError(
      request,
      'Cannot delete treatment plan with invoiced lab order #{id} ("{item_name}"). Void or cancel Invoice #{invoice_number} first.',
      400,
      {
        code: ERROR_CODES.INVOICED_ORDER_MUTATION_PROHIBITED,
        params: {
          id: invoicedLabs[0].id,
          item_name: invoicedLabs[0].item_name,
          invoice_number: invoicedLabs[0].invoice_number || invoicedLabs[0].invoice_id,
        },
      }
    );
  }

  const url = new URL(request.url);
  const hardDelete = url.searchParams.get("hard") === "true";
  const userName = `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.email || "Staff";

  if (!hardDelete) {
    // Unlink appointments so they are not bound to a cancelled plan
    await sql`UPDATE dental_appointments SET treatment_plan_id = NULL WHERE treatment_plan_id = ${id}`;

    // Set planned items to cancelled, leaving completed items intact
    await sql`
      UPDATE dental_treatment_plan_items 
      SET status = 'cancelled' 
      WHERE plan_id = ${id} AND (status IS NULL OR status = 'planned')
    `;

    // Mark plan as cancelled
    const updated = await sql`
      UPDATE dental_treatment_plans
      SET status = 'cancelled', updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description)
      VALUES (
        ${id}, ${user.id}, ${userName}, 'status_change',
        ${'Treatment plan cancelled and archived by ' + userName}
      )
    `;

    await logAudit(user.id, "CANCEL_TREATMENT_PLAN", "treatment_plan", id, existing[0], updated[0], request);
    return Response.json({ success: true, plan: updated[0], archived: true });
  }

  // Hard delete: R7 guard against deleting plan with linked lab orders
  const linkedOrders = await sql`
    SELECT id, item_name FROM dental_lab_orders WHERE treatment_plan_id = ${id}
  `;
  if (linkedOrders.length > 0 && url.searchParams.get("unlink_lab_orders") !== "true") {
    return Response.json({
      error: `Cannot delete treatment plan with ${linkedOrders.length} linked lab order(s). Pass unlink_lab_orders=true to confirm unlinking.`,
      linked_orders_count: linkedOrders.length,
    }, { status: 409 });
  }

  if (linkedOrders.length > 0) {
    await sql`
      UPDATE dental_lab_orders
      SET treatment_plan_id = NULL, procedure_id = NULL, updated_at = NOW()
      WHERE treatment_plan_id = ${id}
    `;
    for (const lo of linkedOrders) {
      await logAudit(
        user.id,
        "UNLINK_LAB_ORDER_FROM_PLAN",
        "lab_order",
        lo.id,
        { treatment_plan_id: id },
        { treatment_plan_id: null },
        request
      );
    }
  }

  await sql`DELETE FROM dental_treatment_plans WHERE id = ${id}`;
  await logAudit(user.id, "DELETE_TREATMENT_PLAN", "treatment_plan", id, existing[0], null, request);

  return Response.json({ success: true });
}