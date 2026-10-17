import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";
import { ensureBundleWorkflowSchema } from "../utils/procedure-pricing.js";
import { syncAppointmentProceduresToTreatmentPlan } from "../utils/treatment-plan-schema.js";
import { parseWorkingHours, getAppointmentTimeMinutes } from "@/utils/working-hours";
import { getClinicTimezone, getDayRange, localDatetimeToUtcIso } from "../utils/time-service.js";
import { sanitizeAppointment } from "../utils/money-visibility.js";

export function procedureIdFromValue(value) {
  const raw = String(value || "");
  return raw.includes(":") ? raw.split(":")[1] : raw;
}

export async function populateAppointmentData(appointmentId, userContext = null) {
  const result = await sql`
    SELECT a.*,
      p.first_name || ' ' || p.last_name as patient_name, p.file_number,
      (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as patient_phone,
      u.first_name || ' ' || u.last_name as dentist_name,
      c.name as chair_name, c.room as chair_room,
      tp.title as treatment_plan_title,
      (
        SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
          'id', ap.id,
          'appointment_id', ap.appointment_id,
          'template_id', ap.template_id,
          'template_name', pt.name,
          'procedure_name', pt.name,
          'template_emoji', pt.emoji,
          'source_bundle_id', ap.source_bundle_id,
          'source_bundle_name', ap.source_bundle_name,
          'bundle_instance_id', ap.bundle_instance_id,
          'bundle_sort_order', ap.bundle_sort_order,
          'original_unit_price', ap.original_unit_price,
          'discounted_unit_price', ap.discounted_unit_price,
          'bundle_discount_amount', ap.bundle_discount_amount,
          'bundle_discount_type', ap.bundle_discount_type,
          'manual_price_override', ap.manual_price_override,
          'pricing_rule_id', ap.pricing_rule_id,
          'pricing_rule_name', ap.pricing_rule_name,
          'cost_override', ap.cost_override,
          'default_cost', pt.default_cost,
          'unit_price', COALESCE(ap.discounted_unit_price, ap.original_unit_price, ap.cost_override, pt.default_cost, 0),
          'cost', COALESCE(ap.discounted_unit_price, ap.cost_override, pt.default_cost, 0),
          'status', ap.status
        )), '[]'::json)
        FROM dental_appointment_procedures ap
        LEFT JOIN dental_procedure_templates pt ON ap.template_id = pt.id
        WHERE ap.appointment_id = a.id
      ) as procedures,
      (
        SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
          'id', lo.id,
          'item_name', lo.item_name,
          'lab_name', lo.lab_name,
          'status', lo.status,
          'patient_fee', lo.patient_fee,
          'cost', lo.cost
        )), '[]'::json)
        FROM dental_lab_orders lo
        WHERE lo.appointment_id = a.id
      ) as lab_orders,
      EXISTS (
        SELECT 1 FROM dental_lab_orders lo
        WHERE lo.appointment_id = a.id
      ) as has_lab_order,
      EXISTS (
        SELECT 1 FROM dental_lab_orders lo
        WHERE lo.appointment_id = a.id AND lo.status = 'received'
      ) as has_lab_ready
    FROM dental_appointments a
    LEFT JOIN dental_patients p ON a.patient_id = p.id
    LEFT JOIN dental_users u ON a.dentist_id = u.id
    LEFT JOIN dental_chairs c ON a.chair_id = c.id
    LEFT JOIN dental_treatment_plans tp ON a.treatment_plan_id = tp.id
    WHERE a.id = ${appointmentId}
    LIMIT 1
  `;
  const appt = result[0] || null;
  if (appt && userContext) {
    return sanitizeAppointment(appt, userContext);
  }
  return appt;
}

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_appointments");
  if (denied) return denied;

  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  const start = url.searchParams.get("start");
  const end = url.searchParams.get("end");
  const dentist_id = url.searchParams.get("dentist_id");
  const status = url.searchParams.get("status");

  let query = `
    SELECT a.*, 
      p.first_name || ' ' || p.last_name as patient_name, p.file_number,
      (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as patient_phone,
      u.first_name || ' ' || u.last_name as dentist_name,
      c.name as chair_name, c.room as chair_room,
      tp.title as treatment_plan_title,
      (
        SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
          'id', ap.id,
          'appointment_id', ap.appointment_id,
          'template_id', ap.template_id,
          'template_name', pt.name,
          'procedure_name', pt.name,
          'template_emoji', pt.emoji,
          'source_bundle_id', ap.source_bundle_id,
          'source_bundle_name', ap.source_bundle_name,
          'bundle_instance_id', ap.bundle_instance_id,
          'bundle_sort_order', ap.bundle_sort_order,
          'original_unit_price', ap.original_unit_price,
          'discounted_unit_price', ap.discounted_unit_price,
          'bundle_discount_amount', ap.bundle_discount_amount,
          'bundle_discount_type', ap.bundle_discount_type,
          'manual_price_override', ap.manual_price_override,
          'pricing_rule_id', ap.pricing_rule_id,
          'pricing_rule_name', ap.pricing_rule_name,
          'cost_override', ap.cost_override,
          'default_cost', pt.default_cost,
          'unit_price', COALESCE(ap.discounted_unit_price, ap.original_unit_price, ap.cost_override, pt.default_cost, 0),
          'cost', COALESCE(ap.discounted_unit_price, ap.cost_override, pt.default_cost, 0),
          'status', ap.status
        )), '[]'::json)
        FROM dental_appointment_procedures ap
        LEFT JOIN dental_procedure_templates pt ON ap.template_id = pt.id
        WHERE ap.appointment_id = a.id
      ) as procedures,
      (
        SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
          'id', lo.id,
          'item_name', lo.item_name,
          'lab_name', lo.lab_name,
          'status', lo.status,
          'patient_fee', lo.patient_fee,
          'cost', lo.cost
        )), '[]'::json)
        FROM dental_lab_orders lo
        WHERE lo.appointment_id = a.id
      ) as lab_orders,
      EXISTS (
        SELECT 1 FROM dental_lab_orders lo
        WHERE lo.appointment_id = a.id
      ) as has_lab_order,
      EXISTS (
        SELECT 1 FROM dental_lab_orders lo
        WHERE lo.appointment_id = a.id AND lo.status = 'received'
      ) as has_lab_ready
    FROM dental_appointments a
    LEFT JOIN dental_patients p ON a.patient_id = p.id
    LEFT JOIN dental_users u ON a.dentist_id = u.id
    LEFT JOIN dental_chairs c ON a.chair_id = c.id
    LEFT JOIN dental_treatment_plans tp ON a.treatment_plan_id = tp.id
    WHERE 1=1
  `;
  const values = [];
  let idx = 1;

  if (date) {
    const timezone = await getClinicTimezone();
    const range = getDayRange(date, timezone);
    query += ` AND a.scheduled_at >= $${idx++} AND a.scheduled_at <= $${idx++}`;
    values.push(range.start, range.end);
  }
  if (start) {
    query += ` AND a.scheduled_at >= $${idx++}`;
    values.push(start);
  }
  if (end) {
    query += ` AND a.scheduled_at <= $${idx++}`;
    values.push(end);
  }
  if (dentist_id) {
    query += ` AND a.dentist_id = $${idx++}`;
    values.push(dentist_id);
  }
  if (status) {
    query += ` AND a.status = $${idx++}`;
    values.push(status);
  }

  query += " ORDER BY a.scheduled_at ASC LIMIT 200";

  const appointments = await sql(query, values);
  const sanitized = appointments.map((a) => sanitizeAppointment(a, user));
  return Response.json({ appointments: sanitized });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_appointments");
  if (denied) return denied;

  try {
    await ensureBundleWorkflowSchema();
    const body = await request.json();
    const {
      patient_id,
      dentist_id,
      chair_id,
      scheduled_at,
      duration_minutes,
      treatment_type,
      treatment_plan_id,
      template_ids,
      template_id,
      items,
      notes,
      status,
    } = body;

    if (!patient_id || !scheduled_at)
      return Response.json(
        { error: "Patient and scheduled time required" },
        { status: 400 },
      );

    const timezone = await getClinicTimezone();
    const scheduledAtUtc = localDatetimeToUtcIso(scheduled_at, timezone);
    const durationMins = parseInt(duration_minutes, 10) || 30;
    const endAtUtc = new Date(new Date(scheduledAtUtc).getTime() + durationMins * 60000).toISOString();

    // Check for double-booking conflicts unless force_override is requested
    if (!body.force_override) {
      if (chair_id) {
        const chairConflicts = await sql`
          SELECT a.id, a.scheduled_at, a.duration_minutes, p.first_name || ' ' || p.last_name as patient_name, c.name as chair_name
          FROM dental_appointments a
          LEFT JOIN dental_patients p ON a.patient_id = p.id
          LEFT JOIN dental_chairs c ON a.chair_id = c.id
          WHERE a.chair_id = ${chair_id}
            AND a.status NOT IN ('cancelled', 'no-show')
            AND a.scheduled_at < ${endAtUtc}::timestamptz
            AND (a.scheduled_at + (COALESCE(a.duration_minutes, 30) || ' minutes')::interval) > ${scheduledAtUtc}::timestamptz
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

      if (dentist_id) {
        const dentistConflicts = await sql`
          SELECT a.id, a.scheduled_at, a.duration_minutes, p.first_name || ' ' || p.last_name as patient_name, u.first_name || ' ' || u.last_name as dentist_name
          FROM dental_appointments a
          LEFT JOIN dental_patients p ON a.patient_id = p.id
          LEFT JOIN dental_users u ON a.dentist_id = u.id
          WHERE a.dentist_id = ${dentist_id}
            AND a.status NOT IN ('cancelled', 'no-show')
            AND a.scheduled_at < ${endAtUtc}::timestamptz
            AND (a.scheduled_at + (COALESCE(a.duration_minutes, 30) || ' minutes')::interval) > ${scheduledAtUtc}::timestamptz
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

    const appt = await sql`
      INSERT INTO dental_appointments (patient_id, dentist_id, chair_id, scheduled_at, duration_minutes, treatment_type, treatment_plan_id, notes, status, created_by)
      VALUES (${patient_id}, ${dentist_id || null}, ${chair_id || null}, ${scheduledAtUtc}, ${durationMins}, ${treatment_type || null}, ${treatment_plan_id || null}, ${notes || null}, ${status || "scheduled"}, ${user.id})
      RETURNING *
    `;

    if (body.lab_order_id) {
      if (status === "completed") {
        await sql`
          UPDATE dental_lab_orders
          SET appointment_id = ${appt[0].id}, status = 'delivered', updated_at = NOW()
          WHERE id = ${body.lab_order_id}
        `;
      } else {
        await sql`
          UPDATE dental_lab_orders
          SET appointment_id = ${appt[0].id}, updated_at = NOW()
          WHERE id = ${body.lab_order_id}
        `;
      }
    }

    if (items && items.length > 0) {
      const itemsToInsert = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const tid = procedureIdFromValue(item.template_id);
        if (!tid) continue;
        itemsToInsert.push([
          appt[0].id,
          tid,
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
    } else if (template_ids && template_ids.length > 0) {
      const tidsToInsert = [];
      for (const tid of template_ids) {
        const procedureId = procedureIdFromValue(tid);
        if (!procedureId || String(tid).startsWith("bundle:")) continue;
        tidsToInsert.push([appt[0].id, procedureId, 'pending']);
      }

      if (tidsToInsert.length > 0) {
        const valuesStr = tidsToInsert.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`).join(', ');
        const flatValues = tidsToInsert.flat();
        await sql(`
          INSERT INTO dental_appointment_procedures (appointment_id, template_id, status)
          VALUES ${valuesStr}
        `, flatValues);
      }
    } else if (template_id) {
      const procedureId = procedureIdFromValue(template_id);
      await sql`
        INSERT INTO dental_appointment_procedures (appointment_id, template_id, status)
        VALUES (${appt[0].id}, ${procedureId}, 'pending')
      `;
    }

    if (appt[0].treatment_plan_id) {
      await syncAppointmentProceduresToTreatmentPlan(appt[0].id, appt[0].treatment_plan_id, appt[0].status);
    }

    if (status === "completed") {
      await sql`UPDATE dental_appointment_procedures SET status = 'completed' WHERE appointment_id = ${appt[0].id}`;
      await sql`UPDATE dental_appointments SET inventory_deducted = true WHERE id = ${appt[0].id}`;

      let procs = await sql`SELECT template_id FROM dental_appointment_procedures WHERE appointment_id = ${appt[0].id}`;
      let tids = procs.map(p => p.template_id).filter(Boolean);
      if (!tids.length && treatment_type) {
        const matchProcs = await sql`
          SELECT pt.id as template_id
          FROM dental_procedure_templates pt
          WHERE LOWER(TRIM(pt.name)) = LOWER(TRIM(${treatment_type}))
        `;
        tids = matchProcs.map(p => p.template_id).filter(Boolean);
      }
      if (tids.length > 0) {
        const invItems = await sql`
          SELECT inventory_item_id, quantity_used 
          FROM dental_procedure_template_materials 
          WHERE template_id = ANY(${tids})
        `;
        for (const item of invItems) {
          const qtyUsed = parseFloat(item.quantity_used || 0);
          if (qtyUsed <= 0) continue;

          const updateRes = await sql`
            UPDATE dental_inventory_items 
            SET quantity = GREATEST(0, quantity - ${qtyUsed}),
                current_stock = GREATEST(0, COALESCE(current_stock, quantity) - ${qtyUsed}),
                updated_at = NOW()
            WHERE id = ${item.inventory_item_id}
            RETURNING quantity
          `;

          if (updateRes.length > 0) {
            const qtyAfter = parseFloat(updateRes[0].quantity);
            const qtyBefore = qtyAfter + qtyUsed;

            await sql`
              INSERT INTO dental_inventory_transactions (item_id, transaction_type, quantity, quantity_before, quantity_after, notes, performed_by)
              VALUES (${item.inventory_item_id}, 'used', ${-qtyUsed}, ${qtyBefore}, ${qtyAfter}, ${'Used in Appointment #' + appt[0].id}, ${user.id})
            `;
          }
        }
      }
    }



    // Add to patient timeline
    await sql`
      INSERT INTO dental_patient_timeline (patient_id, event_type, title, description, performed_by)
      VALUES (${patient_id}, 'appointment', 'Appointment Scheduled', ${`Treatment: ${treatment_type || "General"} at ${new Date(scheduled_at).toLocaleString()}`}, ${user.id})
    `;

    const fullAppt = await populateAppointmentData(appt[0].id);

    await logAudit(
      user.id,
      "CREATE_APPOINTMENT",
      "appointment",
      appt[0].id,
      null,
      fullAppt || appt[0],
      request,
    );
    return Response.json({ appointment: fullAppt || appt[0] }, { status: 201 });
  } catch (e) {
    console.error("Create appointment error:", e);
    return Response.json(
      { error: "Failed to create appointment" },
      { status: 500 },
    );
  }
}
