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

    let query = `
      SELECT l.*,
        p.first_name || ' ' || p.last_name as patient_name, p.file_number,
        u.first_name || ' ' || u.last_name as doctor_name,
        a.scheduled_at as appointment_scheduled_at, a.status as appointment_status,
        i.invoice_number, i.status as invoice_status
      FROM dental_lab_orders l
      LEFT JOIN dental_patients p ON l.patient_id = p.id
      LEFT JOIN dental_users u ON l.doctor_id = u.id
      LEFT JOIN dental_appointments a ON l.appointment_id = a.id
      LEFT JOIN dental_invoices i ON l.invoice_id = i.id
      WHERE 1=1
    `;
    const values = [];
    let idx = 1;

    if (patient_id) {
      query += ` AND l.patient_id = $${idx++}`;
      values.push(patient_id);
    }
    if (status && status !== "all" && unassigned !== "true") {
      query += ` AND l.status = $${idx++}`;
      values.push(status);
    }
    if (unassigned === "true") {
      query += ` AND l.status = 'received' AND l.appointment_id IS NULL`;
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
          COUNT(*) FILTER (WHERE status = 'sent') as sent_count,
          COUNT(*) FILTER (WHERE status = 'received') as received_count,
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
          COUNT(*) FILTER (WHERE status = 'sent') as sent_count,
          COUNT(*) FILTER (WHERE status = 'received') as received_count,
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
      notes,
    } = body;

    if (!patient_id || !lab_name || !item_name) {
      return Response.json(
        { error: "Patient, lab name, and item name are required" },
        { status: 400 },
      );
    }

    const order = await sql`
      INSERT INTO dental_lab_orders (
        patient_id, doctor_id, lab_name, item_name, status,
        patient_fee, cost, appointment_id, notes
      )
      VALUES (
        ${patient_id},
        ${doctor_id || user.id},
        ${lab_name},
        ${item_name},
        ${status || "sent"},
        ${patient_fee || 0},
        ${cost || 0},
        ${appointment_id || null},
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
