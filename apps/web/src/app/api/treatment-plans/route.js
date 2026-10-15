import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";
import { ensureBundleWorkflowSchema } from "../utils/procedure-pricing.js";
import { ensureTreatmentPlanSchema, syncAppointmentProceduresToTreatmentPlan, updatePlanEstimatedCost } from "../utils/treatment-plan-schema.js";
import { linkLabOrderToPlan } from "../utils/lab-orders-data.js";
import { sanitizeTreatmentPlan } from "../utils/money-visibility.js";

function procedureIdFromValue(value) {
  const raw = String(value || "");
  return raw.includes(":") ? raw.split(":")[1] : raw;
}

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_treatment_plans");
  if (denied) return denied;

  await ensureTreatmentPlanSchema();

  const url = new URL(request.url);
  const patient_id = url.searchParams.get("patient_id");

  let plans;
  if (patient_id) {
    plans = await sql`
      SELECT tp.*, u.first_name || ' ' || u.last_name as dentist_name,
        p.first_name || ' ' || p.last_name as patient_name,
        p.file_number
      FROM dental_treatment_plans tp
      LEFT JOIN dental_users u ON tp.dentist_id = u.id
      LEFT JOIN dental_patients p ON tp.patient_id = p.id
      WHERE tp.patient_id = ${patient_id}
      ORDER BY tp.created_at DESC
    `;
  } else {
    plans = await sql`
      SELECT tp.*, u.first_name || ' ' || u.last_name as dentist_name,
        p.first_name || ' ' || p.last_name as patient_name,
        p.file_number
      FROM dental_treatment_plans tp
      LEFT JOIN dental_users u ON tp.dentist_id = u.id
      LEFT JOIN dental_patients p ON tp.patient_id = p.id
      ORDER BY tp.created_at DESC LIMIT 50
    `;
  }

  if (plans.length > 0) {
    const planIds = plans.map(p => p.id);
    const patientIds = [...new Set(plans.map(p => p.patient_id))];

    const [allAppointments, allLabOrders, allItems] = await Promise.all([
      sql`
        SELECT DISTINCT a.id, a.scheduled_at, a.status, a.duration_minutes, a.treatment_type, a.treatment_plan_id, a.patient_id
        FROM dental_appointments a
        LEFT JOIN dental_treatment_plan_items tpi ON tpi.appointment_id = a.id
        WHERE (
          a.treatment_plan_id = ANY(${planIds})
          OR tpi.plan_id = ANY(${planIds})
          OR a.patient_id = ANY(${patientIds})
        )
        ORDER BY a.scheduled_at ASC, a.id ASC
      `.catch(() => []),
      sql`
        SELECT lo.*
        FROM dental_lab_orders lo
        WHERE lo.treatment_plan_id = ANY(${planIds})
           OR lo.procedure_id IN (SELECT id FROM dental_treatment_plan_items WHERE plan_id = ANY(${planIds}))
           OR lo.patient_id = ANY(${patientIds})
        ORDER BY lo.created_at DESC
      `.catch(() => []),
      sql`
        SELECT tpi.*, t.name as template_name, t.estimated_duration_minutes
        FROM dental_treatment_plan_items tpi
        LEFT JOIN dental_procedure_templates t ON tpi.template_id = t.id
        WHERE tpi.plan_id = ANY(${planIds})
        ORDER BY tpi.sort_order ASC, tpi.id ASC
      `.catch(() => [])
    ]);

    const itemsByPlan = new Map();
    for (const item of allItems) {
      const list = itemsByPlan.get(item.plan_id) || [];
      list.push(item);
      itemsByPlan.set(item.plan_id, list);
    }

    const now = new Date();
    const nowTime = now.getTime();
    const EXCLUDED_STATUSES = new Set(["cancelled", "completed", "no-show"]);

    for (const plan of plans) {
      plan.items = itemsByPlan.get(plan.id) || [];
      const planItemIds = new Set(plan.items.map(it => it.id));
      const planItemApptIds = new Set(plan.items.map(it => it.appointment_id).filter(Boolean));
      const otherPlanApptIds = new Set(
        allItems.filter(it => it.plan_id !== plan.id && it.appointment_id).map(it => it.appointment_id)
      );

      // Appointments matching this plan specifically (sorted chronologically)
      const planAppts = allAppointments
        .filter((a) => a.treatment_plan_id === plan.id || planItemApptIds.has(a.id))
        .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
      plan.appointments = planAppts;
      const planApptIds = new Set(planAppts.map(a => a.id));

      // Lab orders linked to this treatment plan, its procedures, or its appointments
      plan.lab_orders = allLabOrders.filter(lo =>
        lo.treatment_plan_id === plan.id ||
        (lo.procedure_id && planItemIds.has(lo.procedure_id)) ||
        (lo.appointment_id && planApptIds.has(lo.appointment_id) && (!lo.treatment_plan_id || lo.treatment_plan_id === plan.id))
      );

      // Card-level summary statistics
      const procedure_count = plan.items.length;
      const completed_count = plan.items.filter((i) => i.status === "completed").length;
      const in_progress_count = plan.items.filter((i) => i.status === "in_progress").length;
      const planned_count = plan.items.filter((i) => !i.status || i.status === "planned").length;
      const cancelled_count = plan.items.filter((i) => i.status === "cancelled").length;
      const active_denom = procedure_count - cancelled_count;
      const progress_percent = active_denom > 0 ? Math.round((completed_count / active_denom) * 100) : 0;

      // Real upcoming appointments for this patient (strictly future or ongoing, not cancelled/completed/no-show)
      const patientUpcoming = allAppointments
        .filter((a) => {
          if (a.patient_id !== plan.patient_id) return false;
          if (EXCLUDED_STATUSES.has(a.status)) return false;
          const schedTime = new Date(a.scheduled_at).getTime();
          if (isNaN(schedTime)) return false;
          const durationMins = a.duration_minutes || 30;
          const endTime = schedTime + durationMins * 60000;
          return schedTime >= nowTime || endTime >= nowTime || (schedTime >= nowTime - 12 * 3600000 && ["scheduled", "confirmed", "in_progress", "arrived"].includes(a.status));
        })
        .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());

      // 1. Prioritize chronologically earliest upcoming appointment linked to this plan
      const upcomingPlanAppt = patientUpcoming.find(
        (a) => a.treatment_plan_id === plan.id || planItemApptIds.has(a.id)
      );

      // 2. Fallback to chronologically earliest upcoming appointment for patient that is NOT claimed by another plan
      const unassignedPatientAppt = patientUpcoming.find((a) => {
        const isOtherPlan = (a.treatment_plan_id != null && a.treatment_plan_id !== plan.id) || otherPlanApptIds.has(a.id);
        return !isOtherPlan;
      });

      const upcoming = upcomingPlanAppt || unassignedPatientAppt || null;

      plan.procedure_count = procedure_count;
      plan.completed_count = completed_count;
      plan.in_progress_count = in_progress_count;
      plan.planned_count = planned_count;
      plan.cancelled_count = cancelled_count;
      plan.progress_percent = progress_percent;
      plan.appointments_count = plan.appointments.length;
      plan.upcoming_appointment = upcoming ? upcoming.scheduled_at : null;
      plan.upcoming_appointment_id = upcoming ? upcoming.id : null;
    }
  }

  const sanitizedPlans = plans.map((plan) => sanitizeTreatmentPlan(plan, user));
  return Response.json({ plans: sanitizedPlans });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_treatment_plans");
  if (denied) return denied;

  await ensureBundleWorkflowSchema();
  await ensureTreatmentPlanSchema();
  const body = await request.json();
  const {
    patient_id,
    dentist_id,
    title,
    description,
    estimated_cost,
    discount,
    discount_type,
    notes,
    items,
    scheduled_at,
    duration_minutes,
    chair_id,
    appointment_notes,
  } = body;
  if (!patient_id || !title)
    return Response.json(
      { error: "patient_id and title required" },
      { status: 400 },
    );

  const planDiscount = Number(discount || 0);
  const planDiscountType = discount_type || "fixed";
  const calculatedCost = Number(estimated_cost || 0);

  const plan = await sql`
    INSERT INTO dental_treatment_plans (
      patient_id, dentist_id, title, description, estimated_cost, total_cost, discount, discount_type, notes
    )
    VALUES (
      ${patient_id},
      ${dentist_id ? parseInt(dentist_id, 10) : user.id},
      ${title},
      ${description || null},
      ${calculatedCost},
      ${calculatedCost},
      ${planDiscount},
      ${planDiscountType},
      ${notes || null}
    )
    RETURNING *
  `;

  // 1. If first appointment is requested, create it linked to the new treatment plan
  let appointment = null;
  if (scheduled_at) {
    const scheduledDate = new Date(scheduled_at);
    if (!isNaN(scheduledDate.getTime())) {
      const appt = await sql`
        INSERT INTO dental_appointments (
          patient_id,
          dentist_id,
          chair_id,
          scheduled_at,
          duration_minutes,
          treatment_type,
          treatment_plan_id,
          notes,
          status,
          created_by
        )
        VALUES (
          ${patient_id},
          ${dentist_id ? parseInt(dentist_id, 10) : user.id},
          ${chair_id ? parseInt(chair_id, 10) : null},
          ${scheduledDate.toISOString()},
          ${duration_minutes || 60},
          ${(items && items.length > 0) ? items.map(it => it.procedure_name).filter(Boolean).join(', ') || title : title},
          ${plan[0].id},
          ${appointment_notes || notes || null},
          'scheduled',
          ${user.id}
        )
        RETURNING *
      `;
      appointment = appt[0];
    }
  }

  // 2. Insert plan items and link them directly to the appointment & procedures if scheduled
  if (items && Array.isArray(items) && items.length > 0) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const qty = Number(item.quantity || 1);
      const unitPrice = Number(item.discounted_unit_price ?? item.unit_price ?? item.cost ?? 0);
      const totalPrice = item.total_price != null && Number(item.total_price) > 0 ? Number(item.total_price) : qty * unitPrice;
      const itemStatus = item.status || "planned";

      let toothArr = [];
      if (Array.isArray(item.tooth_numbers)) {
        toothArr = item.tooth_numbers.map(s => String(s).trim().replace(/^#/, '')).filter(Boolean);
      } else if (typeof item.tooth_numbers === 'string' && item.tooth_numbers.trim()) {
        toothArr = item.tooth_numbers.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean);
      }

      let apptProcId = null;
      if (appointment && item.template_id) {
        const ap = await sql`
          INSERT INTO dental_appointment_procedures (
            appointment_id, template_id, source_bundle_id, source_bundle_name,
            bundle_instance_id, bundle_sort_order, original_unit_price, discounted_unit_price,
            bundle_discount_amount, bundle_discount_type, manual_price_override,
            pricing_rule_id, pricing_rule_name, cost_override, status
          )
          VALUES (
            ${appointment.id},
            ${item.template_id},
            ${item.source_bundle_id || null},
            ${item.source_bundle_name || null},
            ${item.bundle_instance_id || null},
            ${item.bundle_sort_order ?? i},
            ${item.original_unit_price || unitPrice},
            ${item.discounted_unit_price || null},
            ${Number(item.bundle_discount_amount || 0)},
            ${item.bundle_discount_type || null},
            ${item.manual_price_override || false},
            ${item.pricing_rule_id || null},
            ${item.pricing_rule_name || null},
            ${unitPrice},
            'pending'
          )
          RETURNING id
        `;
        apptProcId = ap[0]?.id || null;
      }

      await sql`
        INSERT INTO dental_treatment_plan_items (
          plan_id, appointment_id, appointment_procedure_id, template_id, procedure_name, description, tooth_numbers, quantity, unit_price, total_price, cost, status, notes, sort_order,
          source_bundle_id, source_bundle_name, bundle_instance_id, original_unit_price, discounted_unit_price, bundle_discount_amount, bundle_discount_type
        )
        VALUES (
          ${plan[0].id},
          ${appointment ? appointment.id : null},
          ${apptProcId},
          ${item.template_id || null},
          ${item.procedure_name || "General Procedure"},
          ${item.description || null},
          ${toothArr},
          ${qty},
          ${unitPrice},
          ${totalPrice},
          ${totalPrice},
          ${itemStatus},
          ${item.notes || null},
          ${item.sort_order ?? (i + 1)},
          ${item.source_bundle_id || null},
          ${item.source_bundle_name || null},
          ${item.bundle_instance_id || null},
          ${item.original_unit_price || null},
          ${item.discounted_unit_price || null},
          ${Number(item.bundle_discount_amount || 0)},
          ${item.bundle_discount_type || null}
        )
      `;
    }
    await updatePlanEstimatedCost(plan[0].id);
  }

  // Record plan creation in history
  const userName = user.first_name ? `${user.first_name} ${user.last_name}` : user.username || "Staff";
  await sql`
    INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
    VALUES (
      ${plan[0].id},
      ${user.id},
      ${userName},
      'plan_created',
      ${`Treatment plan created with ${items ? items.length : 0} procedure(s)${appointment ? " and initial appointment scheduled" : ""}`},
      ${JSON.stringify({ title, items_count: items?.length || 0, appointment_id: appointment?.id || null })}::jsonb
    )
  `.catch(err => console.error("Error writing plan history:", err));

  if (body.lab_order_id) {
    try {
      await linkLabOrderToPlan(body.lab_order_id, plan[0].id, body.procedure_id || null, user, {}, request);
      if (appointment) {
        await sql`
          UPDATE dental_lab_orders
          SET appointment_id = ${appointment.id}, updated_at = NOW()
          WHERE id = ${body.lab_order_id}
        `;
      }
    } catch (err) {
      console.warn("Failed to link lab order during plan creation:", err.message);
    }
  }

  await logAudit(
    user.id,
    "CREATE_TREATMENT_PLAN",
    "treatment_plan",
    plan[0].id,
    null,
    plan[0],
    request,
  );
  return Response.json({ plan: plan[0], appointment }, { status: 201 });
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_treatment_plans");
  if (denied) return denied;

  await ensureBundleWorkflowSchema();
  const body = await request.json();
  const {
    id,
    status,
    approved_by,
    action,
    scheduled_at,
    duration_minutes,
    dentist_id,
    chair_id,
    lab_order_id,
    notes,
    procedures,
    expandedItems,
  } = body;
  if (!id) return Response.json({ error: "id required" }, { status: 400 });

  if (action === "add_appointment") {
    if (!scheduled_at) {
      return Response.json(
        { error: "scheduled_at required" },
        { status: 400 },
      );
    }

    const planRows = await sql`
      SELECT * FROM dental_treatment_plans WHERE id = ${id} LIMIT 1
    `;
    if (!planRows.length) {
      return Response.json({ error: "Treatment plan not found" }, { status: 404 });
    }
    const plan = planRows[0];

    const appointment = await sql`
      INSERT INTO dental_appointments (
        patient_id,
        dentist_id,
        chair_id,
        scheduled_at,
        duration_minutes,
        treatment_type,
        treatment_plan_id,
        notes,
        status,
        created_by
      )
      VALUES (
        ${plan.patient_id},
        ${dentist_id || plan.dentist_id || user.id},
        ${chair_id || null},
        ${scheduled_at},
        ${duration_minutes || 60},
        ${plan.title},
        ${id},
        ${notes || plan.notes || null},
        'scheduled',
        ${user.id}
      )
      RETURNING *
    `;

    if (lab_order_id) {
      await sql`
        UPDATE dental_lab_orders
        SET appointment_id = ${appointment[0].id}, updated_at = NOW()
        WHERE id = ${lab_order_id} AND patient_id = ${plan.patient_id}
      `;
    }

    if (expandedItems && expandedItems.length > 0) {
      const itemsToInsert = [];
      for (let i = 0; i < expandedItems.length; i++) {
        const item = expandedItems[i];
        if (!item.template_id) continue;
        itemsToInsert.push([
          appointment[0].id,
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
    } else if (procedures && procedures.length > 0) {
      const procsToInsert = [];
      for (const t_id of procedures) {
        const procedureId = procedureIdFromValue(t_id);
        if (!procedureId || String(t_id).startsWith("bundle:")) continue;
        procsToInsert.push([appointment[0].id, procedureId, 'pending']);
      }
      if (procsToInsert.length > 0) {
        const valuesStr = procsToInsert.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`).join(', ');
        const flatValues = procsToInsert.flat();
        await sql(`
          INSERT INTO dental_appointment_procedures (appointment_id, template_id, status)
          VALUES ${valuesStr}
        `, flatValues);
      }
    }

    await syncAppointmentProceduresToTreatmentPlan(appointment[0].id, id, 'scheduled');

    await logAudit(
      user.id,
      "ADD_TREATMENT_APPOINTMENT",
      "treatment_plan",
      id,
      null,
      appointment[0],
      request,
    );

    return Response.json({ appointment: appointment[0] });
  }

  const updated = await sql`
    UPDATE dental_treatment_plans SET
      status = COALESCE(${status || null}, status),
      approved_by = COALESCE(${approved_by || null}, approved_by),
      approved_at = CASE WHEN ${status || ""} = 'approved' THEN NOW() ELSE approved_at END,
      updated_at = NOW()
    WHERE id = ${id} RETURNING *
  `;
  await logAudit(
    user.id,
    "UPDATE_TREATMENT_PLAN",
    "treatment_plan",
    id,
    null,
    updated[0],
    request,
  );
  return Response.json({ plan: updated[0] });
}

export async function DELETE(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_treatment_plans");
  if (denied) return denied;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return Response.json({ error: "id required" }, { status: 400 });

  const existing = await sql`
    SELECT * FROM dental_treatment_plans WHERE id = ${id} LIMIT 1
  `;
  if (!existing.length) {
    return Response.json({ error: "Treatment plan not found" }, { status: 404 });
  }

  await sql`DELETE FROM dental_treatment_plans WHERE id = ${id}`;

  await logAudit(
    user.id,
    "DELETE_TREATMENT_PLAN",
    "treatment_plan",
    id,
    existing[0],
    null,
    request,
  );

  return Response.json({ success: true });
}
