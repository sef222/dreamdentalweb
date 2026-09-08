import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import { populateAppointmentData } from "../route.js";
import { parseWorkingHours, getAppointmentTimeMinutes } from "../../utils/working-hours.js";
import { getClinicTimezone, localDatetimeToUtcIso } from "../../utils/time-service.js";
import { syncAppointmentProceduresToTreatmentPlan, updatePlanEstimatedCost } from "../../utils/treatment-plan-schema.js";

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_appointments");
  if (denied) return denied;
  const numericId = parseInt(params.id, 10);
  if (isNaN(numericId) || numericId <= 0) {
    return Response.json({ error: "Invalid appointment ID" }, { status: 400 });
  }
  const id = numericId;
  const rows = await sql`
    SELECT a.*, p.first_name || ' ' || p.last_name as patient_name, p.file_number,
      (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as patient_phone,
      u.first_name || ' ' || u.last_name as dentist_name,
      c.name as chair_name, c.room as chair_room,
      tp.title as treatment_plan_title
    FROM dental_appointments a
    LEFT JOIN dental_patients p ON a.patient_id = p.id
    LEFT JOIN dental_users u ON a.dentist_id = u.id
    LEFT JOIN dental_chairs c ON a.chair_id = c.id
    LEFT JOIN dental_treatment_plans tp ON a.treatment_plan_id = tp.id
    WHERE a.id = ${id}
  `;
  if (!rows.length)
    return Response.json({ error: "Appointment not found" }, { status: 404 });

  const procedures = await sql`
    SELECT ap.*, pt.name as template_name, pt.emoji as template_emoji, pt.default_cost
    FROM dental_appointment_procedures ap
    LEFT JOIN dental_procedure_templates pt ON ap.template_id = pt.id
    WHERE ap.appointment_id = ${id}
  `;

  const lab_orders = await sql`
    SELECT lo.*
    FROM dental_lab_orders lo
    WHERE lo.appointment_id = ${id}
  `;

  return Response.json({ appointment: rows[0], procedures, lab_orders });
}

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_appointments");
  if (denied) return denied;
  const numericId = parseInt(params.id, 10);
  if (isNaN(numericId) || numericId <= 0) {
    return Response.json({ error: "Invalid appointment ID" }, { status: 400 });
  }
  const id = numericId;
  const old = await sql`SELECT * FROM dental_appointments WHERE id = ${id}`;
  if (!old.length)
    return Response.json({ error: "Not found" }, { status: 404 });

  const body = await request.json();
  const {
    patient_id,
    dentist_id,
    chair_id,
    scheduled_at,
    duration_minutes,
    treatment_type,
    treatment_plan_id,
    items,
    lab_order_id,
    notes,
    status,
  } = body;

  // Allow updating appointment duration and time anytime (including outside working hours)
  const timezone = await getClinicTimezone();
  const scheduledAtUtc = scheduled_at ? localDatetimeToUtcIso(scheduled_at, timezone) : null;

  if (!body.force_override && (scheduledAtUtc || chair_id || dentist_id)) {
    const existingAppt = await sql`SELECT scheduled_at, duration_minutes, chair_id, dentist_id FROM dental_appointments WHERE id = ${id}`;
    if (existingAppt.length) {
      const effStart = scheduledAtUtc || existingAppt[0].scheduled_at;
      const effDuration = parseInt(duration_minutes || existingAppt[0].duration_minutes || 30, 10);
      const effEnd = new Date(new Date(effStart).getTime() + effDuration * 60000).toISOString();
      const effChair = chair_id !== undefined ? chair_id : existingAppt[0].chair_id;
      const effDentist = dentist_id !== undefined ? dentist_id : existingAppt[0].dentist_id;

      if (effChair) {
        const chairConflicts = await sql`
          SELECT a.id, a.scheduled_at, a.duration_minutes, p.first_name || ' ' || p.last_name as patient_name, c.name as chair_name
          FROM dental_appointments a
          LEFT JOIN dental_patients p ON a.patient_id = p.id
          LEFT JOIN dental_chairs c ON a.chair_id = c.id
          WHERE a.chair_id = ${effChair}
            AND a.id != ${id}
            AND a.status NOT IN ('cancelled', 'no-show')
            AND a.scheduled_at < ${effEnd}::timestamptz
            AND (a.scheduled_at + (COALESCE(a.duration_minutes, 30) || ' minutes')::interval) > ${effStart}::timestamptz
          LIMIT 1
        `;
        if (chairConflicts.length) {
          return Response.json({
            error: `Chair "${chairConflicts[0].chair_name || 'Selected chair'}" is already booked for patient ${chairConflicts[0].patient_name || 'another appointment'} at this time.`,
            conflict: true,
            conflict_type: "chair",
            conflict_appointment: chairConflicts[0],
          }, { status: 409 });
        }
      }

      if (effDentist) {
        const dentistConflicts = await sql`
          SELECT a.id, a.scheduled_at, a.duration_minutes, p.first_name || ' ' || p.last_name as patient_name, u.first_name || ' ' || u.last_name as dentist_name
          FROM dental_appointments a
          LEFT JOIN dental_patients p ON a.patient_id = p.id
          LEFT JOIN dental_users u ON a.dentist_id = u.id
          WHERE a.dentist_id = ${effDentist}
            AND a.id != ${id}
            AND a.status NOT IN ('cancelled', 'no-show')
            AND a.scheduled_at < ${effEnd}::timestamptz
            AND (a.scheduled_at + (COALESCE(a.duration_minutes, 30) || ' minutes')::interval) > ${effStart}::timestamptz
          LIMIT 1
        `;
        if (dentistConflicts.length) {
          return Response.json({
            error: `Dentist "${dentistConflicts[0].dentist_name || 'Selected dentist'}" already has an appointment with ${dentistConflicts[0].patient_name || 'another patient'} at this time.`,
            conflict: true,
            conflict_type: "dentist",
            conflict_appointment: dentistConflicts[0],
          }, { status: 409 });
        }
      }
    }
  }

  const updated = await sql`
    UPDATE dental_appointments SET
      patient_id = COALESCE(${patient_id || null}, patient_id),
      dentist_id = COALESCE(${dentist_id || null}, dentist_id),
      chair_id = COALESCE(${chair_id || null}, chair_id),
      scheduled_at = COALESCE(${scheduledAtUtc || null}, scheduled_at),
      duration_minutes = COALESCE(${duration_minutes || null}, duration_minutes),
      treatment_type = COALESCE(${treatment_type || null}, treatment_type),
      treatment_plan_id = COALESCE(${treatment_plan_id || null}, treatment_plan_id),
      notes = COALESCE(${notes !== undefined ? notes : null}, notes),
      status = COALESCE(${status || null}, status),
      updated_at = NOW()
    WHERE id = ${id} RETURNING *
  `;

  if (lab_order_id) {
    await sql`
      UPDATE dental_lab_orders
      SET appointment_id = ${id}, updated_at = NOW()
      WHERE id = ${lab_order_id}
    `;
  }

  if (items && Array.isArray(items) && items.length > 0) {
    await sql`DELETE FROM dental_appointment_procedures WHERE appointment_id = ${id}`;
    const itemsToInsert = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.template_id) continue;
      itemsToInsert.push([
        id,
        item.template_id,
        item.source_bundle_id || null,
        item.source_bundle_name || null,
        item.bundle_instance_id || null,
        item.bundle_sort_order ?? i,
        item.original_unit_price || item.unit_price || item.cost || null,
        item.discounted_unit_price || null,
        item.bundle_discount_amount || 0,
        item.bundle_discount_type || null,
        item.manual_price_override || item.manual_override || false,
        item.pricing_rule_id || null,
        item.pricing_rule_name || null,
        item.discounted_unit_price || item.unit_price || item.cost || null,
        'pending'
      ]);
    }

    if (itemsToInsert.length > 0) {
      const cols = 15;
      const valuesStr = itemsToInsert.map((_, i) =>
        `(${Array.from({length: cols}, (_, j) => `$${i * cols + j + 1}`).join(', ')})`
      ).join(', ');

      const flatValues = itemsToInsert.flat();
      const insertQuery = `
        INSERT INTO dental_appointment_procedures (
          appointment_id, template_id, source_bundle_id, source_bundle_name,
          bundle_instance_id, bundle_sort_order, original_unit_price, discounted_unit_price,
          bundle_discount_amount, bundle_discount_type, manual_price_override,
          pricing_rule_id, pricing_rule_name, cost_override, status
        )
        VALUES ${valuesStr}
      `;
      await sql(insertQuery, flatValues);
    }
  }

  // If status changed to completed, deduct inventory, update procedure status, and mark linked lab orders as delivered (done)
  if (old[0].status !== "completed" && status === "completed") {
    // 1. Mark procedures as completed
    await sql`UPDATE dental_appointment_procedures SET status = 'completed' WHERE appointment_id = ${id}`;
    
    // 2. Mark linked lab orders as delivered (finished/done)
    await sql`
      UPDATE dental_lab_orders
      SET status = 'delivered', updated_at = NOW()
      WHERE appointment_id = ${id}
    `;
    
    // 2. Deduct inventory items based on procedure templates
    const procs = await sql`SELECT template_id FROM dental_appointment_procedures WHERE appointment_id = ${id}`;
    const tids = procs.map(p => p.template_id);
    if (tids.length > 0) {
      const invItems = await sql`
        SELECT inventory_item_id, quantity_used 
        FROM dental_procedure_template_materials 
        WHERE template_id = ANY(${tids})
      `;
      // Deduct from dental_inventory_items safely preventing negative stock
      for (const item of invItems) {
        const qtyUsed = parseFloat(item.quantity_used || 0);
        if (qtyUsed <= 0) continue;

        const updateRes = await sql`
          UPDATE dental_inventory_items 
          SET quantity = GREATEST(0, quantity - ${qtyUsed}), updated_at = NOW()
          WHERE id = ${item.inventory_item_id}
          RETURNING quantity
        `;
        
        if (updateRes.length > 0) {
          const qtyAfter = parseFloat(updateRes[0].quantity);
          const qtyBefore = qtyAfter + qtyUsed;
          
          // Log transaction
          await sql`
            INSERT INTO dental_inventory_transactions (item_id, transaction_type, quantity, quantity_before, quantity_after, notes, performed_by)
            VALUES (${item.inventory_item_id}, 'used', ${-qtyUsed}, ${qtyBefore}, ${qtyAfter}, ${'Used in Appointment #' + id}, ${user.id})
          `;
        }
      }
    }
  }

  const targetPlanId = updated[0]?.treatment_plan_id || old[0]?.treatment_plan_id;
  if (targetPlanId) {
    await syncAppointmentProceduresToTreatmentPlan(id, updated[0]?.treatment_plan_id, updated[0]?.status || status);
  }

  const fullAppt = await populateAppointmentData(id);

  await logAudit(
    user.id,
    "UPDATE_APPOINTMENT",
    "appointment",
    parseInt(id),
    old[0],
    fullAppt || updated[0],
    request,
  );
  return Response.json({ appointment: fullAppt || updated[0] });
}

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "delete_appointments");
  if (denied) return denied;
  const numericId = parseInt(params.id, 10);
  if (isNaN(numericId) || numericId <= 0) {
    return Response.json({ error: "Invalid appointment ID" }, { status: 400 });
  }
  const id = numericId;
  const old = await sql`SELECT * FROM dental_appointments WHERE id = ${id}`;
  if (!old.length)
    return Response.json({ error: "Appointment not found" }, { status: 404 });

  try {
    if (old[0]?.treatment_plan_id) {
      await sql`
        UPDATE dental_treatment_plan_items 
        SET appointment_id = NULL, 
            appointment_procedure_id = NULL,
            status = CASE WHEN is_invoiced = true THEN status ELSE 'planned' END
        WHERE appointment_id = ${id}
      `;
      await updatePlanEstimatedCost(old[0].treatment_plan_id);
    }
    await sql`UPDATE dental_lab_orders SET appointment_id = NULL WHERE appointment_id = ${id}`;
    await sql`UPDATE dental_invoices SET appointment_id = NULL WHERE appointment_id = ${id}`;
    await sql`UPDATE dental_invoice_items SET appointment_id = NULL WHERE appointment_id = ${id}`;
    const deleted = await sql`DELETE FROM dental_appointments WHERE id = ${id} RETURNING *`;

    await logAudit(
      user.id,
      "DELETE_APPOINTMENT",
      "appointment",
      parseInt(id),
      old[0],
      null,
      request,
    );
    return Response.json({ success: true, appointment: deleted[0] });
  } catch (e) {
    console.error("Delete appointment error:", e);
    return Response.json(
      { error: "Failed to delete appointment" },
      { status: 500 },
    );
  }
}
