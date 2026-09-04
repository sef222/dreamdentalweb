import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["view_labs", "view_appointments"]);
  if (denied) return denied;

  const rawParams = await params;
  const id = parseInt(rawParams.id, 10);
  if (isNaN(id) || id <= 0) {
    return Response.json({ error: "Invalid lab order ID" }, { status: 400 });
  }

  const orders = await sql`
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
    WHERE l.id = ${id}
  `;

  if (!orders.length) {
    return Response.json({ error: "Lab order not found" }, { status: 404 });
  }

  const canViewFinancial = user.role_name === "Administrator" || user.permissions.includes("view_financial");
  const orderData = { ...orders[0] };
  if (!canViewFinancial) {
    delete orderData.cost;
    delete orderData.patient_fee;
  }

  return Response.json({ order: orderData });
}

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["edit_labs", "edit_appointments"]);
  if (denied) return denied;

  const rawParams = await params;
  const id = parseInt(rawParams.id, 10);
  if (isNaN(id) || id <= 0) {
    return Response.json({ error: "Invalid lab order ID" }, { status: 400 });
  }

  const old = await sql`SELECT * FROM dental_lab_orders WHERE id = ${id}`;
  if (!old.length) {
    return Response.json({ error: "Lab order not found" }, { status: 404 });
  }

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
      invoice_id,
      notes,
    } = body;

    const updated = await sql`
      UPDATE dental_lab_orders SET
        patient_id = COALESCE(${patient_id || null}, patient_id),
        doctor_id = COALESCE(${doctor_id || null}, doctor_id),
        lab_name = COALESCE(${lab_name || null}, lab_name),
        item_name = COALESCE(${item_name || null}, item_name),
        status = COALESCE(${status || null}, status),
        patient_fee = COALESCE(${patient_fee !== undefined ? patient_fee : null}, patient_fee),
        cost = COALESCE(${cost !== undefined ? cost : null}, cost),
        appointment_id = COALESCE(${appointment_id !== undefined ? appointment_id : null}, appointment_id),
        invoice_id = COALESCE(${invoice_id !== undefined ? invoice_id : null}, invoice_id),
        notes = COALESCE(${notes !== undefined ? notes : null}, notes),
        updated_at = NOW()
      WHERE id = ${id} RETURNING *
    `;

    await logAudit(
      user.id,
      "UPDATE_LAB_ORDER",
      "lab_order",
      id,
      old[0],
      updated[0],
      request,
    );

    return Response.json({ order: updated[0] });
  } catch (e) {
    console.error("Update lab order error:", e);
    return Response.json({ error: e.message || "Failed to update lab order" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["edit_labs", "edit_appointments"]);
  if (denied) return denied;

  const rawParams = await params;
  const id = parseInt(rawParams.id, 10);
  if (isNaN(id) || id <= 0) {
    return Response.json({ error: "Invalid lab order ID" }, { status: 400 });
  }

  const old = await sql`SELECT * FROM dental_lab_orders WHERE id = ${id}`;
  if (!old.length) {
    return Response.json({ error: "Lab order not found" }, { status: 404 });
  }

  await sql`DELETE FROM dental_lab_orders WHERE id = ${id}`;

  await logAudit(
    user.id,
    "DELETE_LAB_ORDER",
    "lab_order",
    id,
    old[0],
    null,
    request,
  );

  return Response.json({ success: true });
}
