import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";
import { ensureBundleWorkflowSchema } from "../utils/procedure-pricing.js";

function procedureIdFromValue(value) {
  const raw = String(value || "");
  return raw.includes(":") ? raw.split(":")[1] : raw;
}

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_treatment_plans");
  if (denied) return denied;

  const url = new URL(request.url);
  const patient_id = url.searchParams.get("patient_id");

  let plans;
  if (patient_id) {
    plans = await sql`
      SELECT tp.*, u.first_name || ' ' || u.last_name as dentist_name,
        p.first_name || ' ' || p.last_name as patient_name,
        a.id as appointment_id,
        a.scheduled_at as appointment_scheduled_at,
        a.status as appointment_status,
        a.duration_minutes as appointment_duration_minutes
      FROM dental_treatment_plans tp
      LEFT JOIN dental_users u ON tp.dentist_id = u.id
      LEFT JOIN dental_patients p ON tp.patient_id = p.id
      LEFT JOIN LATERAL (
        SELECT id, scheduled_at, status, duration_minutes
        FROM dental_appointments
        WHERE treatment_plan_id = tp.id
        ORDER BY scheduled_at ASC
        LIMIT 1
      ) a ON true
      WHERE tp.patient_id = ${patient_id}
      ORDER BY tp.created_at DESC
    `;
  } else {
    plans = await sql`
      SELECT tp.*, u.first_name || ' ' || u.last_name as dentist_name,
        p.first_name || ' ' || p.last_name as patient_name,
        a.id as appointment_id,
        a.scheduled_at as appointment_scheduled_at,
        a.status as appointment_status,
        a.duration_minutes as appointment_duration_minutes
      FROM dental_treatment_plans tp
      LEFT JOIN dental_users u ON tp.dentist_id = u.id
      LEFT JOIN dental_patients p ON tp.patient_id = p.id
      LEFT JOIN LATERAL (
        SELECT id, scheduled_at, status, duration_minutes
        FROM dental_appointments
        WHERE treatment_plan_id = tp.id
        ORDER BY scheduled_at ASC
        LIMIT 1
      ) a ON true
      ORDER BY tp.created_at DESC LIMIT 50
    `;
  }

  if (plans.length > 0) {
    const planIds = plans.map(p => p.id);
    const patientIds = [...new Set(plans.map(p => p.patient_id))];

    const [allAppointments, allLabOrders, allItems] = await Promise.all([
      sql`
        SELECT id, scheduled_at, status, duration_minutes, treatment_type, treatment_plan_id
        FROM dental_appointments
        WHERE treatment_plan_id = ANY(${planIds})
        ORDER BY scheduled_at ASC
      `,
      sql`
        SELECT lo.*
        FROM dental_lab_orders lo
        WHERE lo.patient_id = ANY(${patientIds})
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

    const apptsByPlan = new Map();
    for (const appt of allAppointments) {
      const list = apptsByPlan.get(appt.treatment_plan_id) || [];
      list.push(appt);
      apptsByPlan.set(appt.treatment_plan_id, list);
    }

    const apptIdsByPlan = new Map();
    for (const [planId, appts] of apptsByPlan.entries()) {
      apptIdsByPlan.set(planId, new Set(appts.map(a => a.id)));
    }

    const labsByPatient = new Map();
    for (const lo of allLabOrders) {
      const list = labsByPatient.get(lo.patient_id) || [];
      list.push(lo);
      labsByPatient.set(lo.patient_id, list);
    }

    for (const plan of plans) {
      plan.items = itemsByPlan.get(plan.id) || [];
      plan.appointments = apptsByPlan.get(plan.id) || [];
      const patientLabs = labsByPatient.get(plan.patient_id) || [];
      const planApptIds = apptIdsByPlan.get(plan.id) || new Set();
      plan.lab_orders = patientLabs.filter(
        lo => !lo.appointment_id || planApptIds.has(lo.appointment_id)
      );
    }
  }

  return Response.json({ plans });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_treatment_plans");
  if (denied) return denied;

  await ensureBundleWorkflowSchema();
  const body = await request.json();
  const {
    patient_id,
    dentist_id,
    title,
    description,
    estimated_cost,
    notes,
    items,
    scheduled_at,
    duration_minutes,
    chair_id,
  } = body;
  if (!patient_id || !title)
    return Response.json(
      { error: "patient_id and title required" },
      { status: 400 },
    );

  const plan = await sql`
    INSERT INTO dental_treatment_plans (patient_id, dentist_id, title, description, estimated_cost, notes)
    VALUES (${patient_id}, ${dentist_id || user.id}, ${title}, ${description || null}, ${estimated_cost || 0}, ${notes || null})
    RETURNING *
  `;

  if (items && items.length) {
    if (items.length > 0) {
      const itemsToInsert = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        itemsToInsert.push([
          plan[0].id,
          item.template_id || null,
          item.procedure_name,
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
          item.tooth_numbers || [],
          item.discounted_unit_price || item.unit_price || item.cost || 0,
          item.notes || null,
          i
        ]);
      }

      const cols = 18;
      const valuesStr = itemsToInsert.map((_, i) =>
        `(${Array.from({length: cols}, (_, j) => `$${i * cols + j + 1}`).join(', ')})`
      ).join(', ');

      const flatValues = itemsToInsert.flat();

      const insertQuery = `
        INSERT INTO dental_treatment_plan_items (
          plan_id, template_id, procedure_name, source_bundle_id, source_bundle_name,
          bundle_instance_id, bundle_sort_order, original_unit_price, discounted_unit_price,
          bundle_discount_amount, bundle_discount_type, manual_price_override,
          pricing_rule_id, pricing_rule_name, tooth_numbers, cost, notes, sort_order
        )
        VALUES ${valuesStr}
      `;

      await sql(insertQuery, flatValues);
    }
  }

  let appointment = null;
  if (scheduled_at) {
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
        ${dentist_id || user.id},
        ${chair_id || null},
        ${scheduled_at},
        ${duration_minutes || 60},
        ${title},
        ${plan[0].id},
        ${notes || null},
        'scheduled',
        ${user.id}
      )
      RETURNING *
    `;
    appointment = appt[0];

    if (items && items.length > 0 && appointment) {
      const itemsToInsert = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item.template_id) continue;
        itemsToInsert.push([
          appointment.id,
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
  }

  if (body.lab_order_id && appointment) {
    await sql`
      UPDATE dental_lab_orders
      SET appointment_id = ${appointment.id}, updated_at = NOW()
      WHERE id = ${body.lab_order_id}
    `;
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
