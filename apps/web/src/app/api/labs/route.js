import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["view_labs", "view_appointments"]);
  if (denied) return denied;

  try {

    const url = new URL(request.url);
    const rawPatientId = url.searchParams.get("patient_id");
    const patient_id = (rawPatientId && rawPatientId !== "undefined" && rawPatientId !== "null" && !isNaN(parseInt(rawPatientId, 10)))
      ? parseInt(rawPatientId, 10)
      : null;
    const status = url.searchParams.get("status");
    const unassigned = url.searchParams.get("unassigned") || url.searchParams.get("unassigned_received");
    const unbilled = url.searchParams.get("unbilled");
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = parseInt(url.searchParams.get("limit") || "50");
    const offset = (page - 1) * limit;

    const rawPlanId = url.searchParams.get("treatment_plan_id");
    const treatment_plan_id = (rawPlanId && !isNaN(parseInt(rawPlanId, 10))) ? parseInt(rawPlanId, 10) : null;
    const rawProcId = url.searchParams.get("procedure_id");
    const procedure_id = (rawProcId && !isNaN(parseInt(rawProcId, 10))) ? parseInt(rawProcId, 10) : null;

    let query = `
      SELECT l.*,
        p.first_name || ' ' || p.last_name as patient_name, p.file_number,
        u.first_name || ' ' || u.last_name as doctor_name,
        a.scheduled_at as appointment_scheduled_at, a.status as appointment_status,
        i.invoice_number, i.status as invoice_status,
        tp.title as treatment_plan_title,
        tpi.procedure_name
      FROM dental_lab_orders l
      LEFT JOIN dental_patients p ON l.patient_id = p.id
      LEFT JOIN dental_users u ON l.doctor_id = u.id
      LEFT JOIN dental_appointments a ON l.appointment_id = a.id
      LEFT JOIN dental_invoices i ON l.invoice_id = i.id
      LEFT JOIN dental_treatment_plans tp ON l.treatment_plan_id = tp.id
      LEFT JOIN dental_treatment_plan_items tpi ON l.procedure_id = tpi.id
      WHERE 1=1
    `;
    const values = [];
    let idx = 1;

    if (patient_id) {
      query += ` AND l.patient_id = $${idx++}`;
      values.push(patient_id);
    }
    if (treatment_plan_id) {
      query += ` AND (l.treatment_plan_id = $${idx} OR l.procedure_id IN (SELECT id FROM dental_treatment_plan_items WHERE plan_id = $${idx}))`;
      values.push(treatment_plan_id);
      idx++;
    }
    if (procedure_id) {
      query += ` AND l.procedure_id = $${idx++}`;
      values.push(procedure_id);
    }
    if (status && status !== "all" && unassigned !== "true") {
      if (status === "sent" || status === "sent_to_lab") {
        query += ` AND l.status IN ('sent', 'sent_to_lab', 'pending')`;
      } else {
        query += ` AND l.status = $${idx++}`;
        values.push(status);
      }
    }
    if (unassigned === "true") {
      query += ` AND l.status = 'received' AND (l.appointment_id IS NULL OR l.appointment_id = 0)`;
    }
    if (unbilled === "true") {
      query += ` AND l.invoice_id IS NULL AND l.status IN ('received', 'delivered')`;
    }

    query += ` ORDER BY l.updated_at DESC LIMIT $${idx++} OFFSET $${idx++}`;
    values.push(limit, offset);

    const orders = await sql(query, values);

    const canViewFinancial = user.role_name === "Administrator" || user.permissions.includes("view_financial");

    let stats = {};
    if (canViewFinancial) {
      const statsRows = await sql`
        SELECT
          COUNT(*) as total_count,
          COUNT(*) FILTER (WHERE status = 'draft') as draft_count,
          COUNT(*) FILTER (WHERE status IN ('sent', 'sent_to_lab', 'pending')) as sent_count,
          COUNT(*) FILTER (WHERE status IN ('sent', 'sent_to_lab', 'pending')) as pending_count,
          COUNT(*) FILTER (WHERE status = 'received') as received_count,
          COUNT(*) FILTER (WHERE status = 'received' AND (appointment_id IS NULL OR appointment_id = 0)) as ready_unassigned_count,
          COUNT(*) FILTER (WHERE status = 'delivered') as delivered_count,
          SUM(patient_fee) as total_patient_fees,
          SUM(cost) as total_costs,
          SUM(patient_fee - cost) as total_margin
        FROM dental_lab_orders
      `;
      stats = statsRows[0] || {};
    } else {
      const countsRows = await sql`
        SELECT
          COUNT(*) as total_count,
          COUNT(*) FILTER (WHERE status = 'draft') as draft_count,
          COUNT(*) FILTER (WHERE status IN ('sent', 'sent_to_lab', 'pending')) as sent_count,
          COUNT(*) FILTER (WHERE status IN ('sent', 'sent_to_lab', 'pending')) as pending_count,
          COUNT(*) FILTER (WHERE status = 'received') as received_count,
          COUNT(*) FILTER (WHERE status = 'received' AND (appointment_id IS NULL OR appointment_id = 0)) as ready_unassigned_count,
          COUNT(*) FILTER (WHERE status = 'delivered') as delivered_count
        FROM dental_lab_orders
      `;
      stats = countsRows[0] || {};
    }

    return Response.json({ orders, lab_orders: orders, stats });
  } catch (err) {
    console.error("GET /api/labs error:", err);
    return Response.json({ error: err.message || "Failed to load lab orders", orders: [], lab_orders: [], stats: {} }, { status: 500 });
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["edit_labs", "edit_appointments"]);
  if (denied) return denied;

  try {
    const body = await request.json();
    const {
      patient_id,
      doctor_id,
      lab_name,
      item_name,
      status,
      patient_fee,
      cost,
      appointment_id,
      treatment_plan_id,
      procedure_id,
      notes,
    } = body;

    if (!patient_id || !lab_name || !item_name) {
      return Response.json(
        { error: "Patient, lab name, and item name are required" },
        { status: 400 },
      );
    }

    let effPlanId = treatment_plan_id || null;
    let effProcId = procedure_id || body.treatment_plan_item_id || null;
    let effApptId = appointment_id || null;

    if (effProcId && (!effPlanId || !effApptId)) {
      const procRows = await sql`
        SELECT plan_id, appointment_id FROM dental_treatment_plan_items WHERE id = ${effProcId} LIMIT 1
      `;
      if (procRows.length) {
        if (!effPlanId) effPlanId = procRows[0].plan_id;
        if (!effApptId) effApptId = procRows[0].appointment_id;
      } else {
        const apRows = await sql`
          SELECT ap.appointment_id, tpi.id as tpi_id, tpi.plan_id
          FROM dental_appointment_procedures ap
          LEFT JOIN dental_treatment_plan_items tpi ON tpi.appointment_procedure_id = ap.id
          WHERE ap.id = ${effProcId} LIMIT 1
        `;
        if (apRows.length) {
          if (!effApptId) effApptId = apRows[0].appointment_id;
          if (apRows[0].plan_id && !effPlanId) effPlanId = apRows[0].plan_id;
          if (apRows[0].tpi_id) effProcId = apRows[0].tpi_id;
        }
      }
    }

    if (effApptId && !effPlanId) {
      const apptRows = await sql`
        SELECT treatment_plan_id FROM dental_appointments WHERE id = ${effApptId} LIMIT 1
      `;
      if (apptRows.length && apptRows[0].treatment_plan_id) {
        effPlanId = apptRows[0].treatment_plan_id;
      }
    }

    const order = await sql`
      INSERT INTO dental_lab_orders (
        patient_id, doctor_id, lab_name, item_name, status,
        patient_fee, cost, appointment_id, treatment_plan_id, procedure_id, notes
      )
      VALUES (
        ${patient_id},
        ${doctor_id || user.id},
        ${lab_name},
        ${item_name},
        ${status || "sent"},
        ${patient_fee || 0},
        ${cost || 0},
        ${effApptId || null},
        ${effPlanId || null},
        ${effProcId || null},
        ${notes || null}
      )
      RETURNING *
    `;

    await logAudit(
      user.id,
      "CREATE_LAB_ORDER",
      "lab_order",
      order[0].id,
      null,
      order[0],
      request,
    );

    return Response.json({ order: order[0] }, { status: 201 });
  } catch (e) {
    console.error("Create lab order error:", e);
    return Response.json({ error: e.message || "Failed to create lab order" }, { status: 500 });
  }
}
