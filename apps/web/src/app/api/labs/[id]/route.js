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
      treatment_plan_id,
      procedure_id,
      invoice_id,
      notes,
    } = body;

    let nextPatientId = patient_id !== undefined ? patient_id : old[0].patient_id;
    let nextDoctorId = doctor_id !== undefined ? doctor_id : old[0].doctor_id;
    let nextLabName = lab_name !== undefined ? lab_name : old[0].lab_name;
    let nextItemName = item_name !== undefined ? item_name : old[0].item_name;
    let nextStatus = status !== undefined ? status : old[0].status;
    let nextPatientFee = patient_fee !== undefined ? Number(patient_fee) : Number(old[0].patient_fee || 0);
    let nextCost = cost !== undefined ? Number(cost) : Number(old[0].cost || 0);
    let nextApptId = appointment_id !== undefined ? appointment_id : old[0].appointment_id;
    let nextPlanId = treatment_plan_id !== undefined ? treatment_plan_id : old[0].treatment_plan_id;
    let nextProcId = procedure_id !== undefined ? procedure_id : (body.treatment_plan_item_id !== undefined ? body.treatment_plan_item_id : old[0].procedure_id);
    let nextInvoiceId = invoice_id !== undefined ? invoice_id : old[0].invoice_id;
    let nextNotes = notes !== undefined ? notes : old[0].notes;

    if (nextProcId && !nextPlanId) {
      const procRows = await sql`
        SELECT plan_id, appointment_id FROM dental_treatment_plan_items WHERE id = ${nextProcId} LIMIT 1
      `;
      if (procRows.length) {
        nextPlanId = procRows[0].plan_id;
        if (!nextApptId) nextApptId = procRows[0].appointment_id;
      }
    }

    if (nextApptId && !nextPlanId) {
      const apptRows = await sql`
        SELECT treatment_plan_id FROM dental_appointments WHERE id = ${nextApptId} LIMIT 1
      `;
      if (apptRows.length && apptRows[0].treatment_plan_id) {
        nextPlanId = apptRows[0].treatment_plan_id;
      }
    }

    const updated = await sql`
      UPDATE dental_lab_orders SET
        patient_id = ${nextPatientId},
        doctor_id = ${nextDoctorId},
        lab_name = ${nextLabName},
        item_name = ${nextItemName},
        status = ${nextStatus},
        patient_fee = ${nextPatientFee},
        cost = ${nextCost},
        appointment_id = ${nextApptId},
        treatment_plan_id = ${nextPlanId},
        procedure_id = ${nextProcId},
        invoice_id = ${nextInvoiceId},
        notes = ${nextNotes},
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
