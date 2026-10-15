import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import {
  linkLabOrderToPlan,
  unlinkLabOrder,
  moveLabOrder,
  validateOrderUpdate,
  sanitizeLabOrderFinancials,
  LabOrderValidationError,
} from "../../utils/lab-orders-data.js";
import { apiError, ERROR_CODES } from "../../utils/api-localization.js";

import { sanitizeLabOrder } from "../../utils/money-visibility.js";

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

  return Response.json({ order: sanitizeLabOrder(orders[0], user) });
}

export async function handleUpdate(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["edit_labs", "edit_appointments"]);
  if (denied) return denied;

  const rawParams = await params;
  const id = parseInt(rawParams.id, 10);
  if (isNaN(id) || id <= 0) {
    return Response.json({ error: "Invalid lab order ID" }, { status: 400 });
  }

  try {
    const body = await request.json();

    // 1. Action-based routing
    if (body.action === "link" || body.action === "unlink") {
      // link/unlink = (edit_labs or edit_appointments) AND view_treatment_plans
      const planDenied = requirePermission(user, "view_treatment_plans");
      if (planDenied) return planDenied;

      if (body.action === "link") {
        const res = await linkLabOrderToPlan(id, body.treatment_plan_id, body.procedure_id, user, body, request);
        return Response.json({ order: res.order, success: true });
      } else {
        const res = await unlinkLabOrder(id, user, body, request);
        return Response.json({ order: res.order, success: true });
      }
    }

    if (body.action === "move") {
      // move = (edit_labs or edit_appointments) AND view_treatment_plans (access to plans)
      const planDenied = requirePermission(user, "view_treatment_plans");
      if (planDenied) return planDenied;
      const res = await moveLabOrder(id, body.treatment_plan_id, body.procedure_id, user, body, request);
      return Response.json({ order: res.order, success: true });
    }

    // 2. Standard field updates with R6 and R2 validation
    const oldOrder = await validateOrderUpdate(id, body);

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

    // If changing treatment_plan_id directly via PUT
    if (
      treatment_plan_id !== undefined &&
      Number(treatment_plan_id) !== Number(oldOrder.treatment_plan_id)
    ) {
      const planDenied = requirePermission(user, ["view_treatment_plans", "edit_treatment_plans"]);
      if (planDenied) return planDenied;
      if (treatment_plan_id === null || treatment_plan_id === 0) {
        await unlinkLabOrder(id, user, body, request);
      } else {
        await linkLabOrderToPlan(id, treatment_plan_id, procedure_id, user, { allow_move: true, ...body }, request);
      }
    }

    let nextPatientId = patient_id !== undefined ? patient_id : oldOrder.patient_id;
    let nextDoctorId = doctor_id !== undefined ? doctor_id : oldOrder.doctor_id;
    let nextLabName = lab_name !== undefined ? lab_name : oldOrder.lab_name;
    let nextItemName = item_name !== undefined ? item_name : oldOrder.item_name;
    let nextStatus = status !== undefined ? status : oldOrder.status;
    let nextPatientFee = patient_fee !== undefined ? Number(patient_fee) : Number(oldOrder.patient_fee || 0);
    let nextCost = cost !== undefined ? Number(cost) : Number(oldOrder.cost || 0);
    let nextApptId = appointment_id !== undefined ? appointment_id : oldOrder.appointment_id;
    let nextPlanId = treatment_plan_id !== undefined ? treatment_plan_id : oldOrder.treatment_plan_id;
    let nextProcId = procedure_id !== undefined ? procedure_id : (body.treatment_plan_item_id !== undefined ? body.treatment_plan_item_id : oldOrder.procedure_id);
    let nextInvoiceId = invoice_id !== undefined ? invoice_id : oldOrder.invoice_id;
    let nextNotes = notes !== undefined ? notes : oldOrder.notes;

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
      oldOrder,
      updated[0],
      request,
    );

    return Response.json({ order: sanitizeLabOrderFinancials(updated[0], user) });
  } catch (e) {
    if (e instanceof LabOrderValidationError) {
      return apiError(request, e.message, e.statusCode, {
        code: e.code || ERROR_CODES.INVALID_INPUT,
        params: e.params || {},
        ...(e.details || {}),
      });
    }
    console.error("Update lab order error:", e);
    return apiError(request, e.message || "Failed to update lab order", 500);
  }
}

export const PUT = handleUpdate;
export const PATCH = handleUpdate;

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["edit_labs", "edit_appointments"], request);
  if (denied) return denied;

  const rawParams = await params;
  const id = parseInt(rawParams.id, 10);
  if (isNaN(id) || id <= 0) {
    return apiError(request, "Invalid lab order ID", 400, { code: ERROR_CODES.INVALID_INPUT });
  }

  const old = await sql`SELECT * FROM dental_lab_orders WHERE id = ${id}`;
  if (!old.length) {
    return apiError(request, "Lab order not found", 404, { code: ERROR_CODES.NOT_FOUND });
  }

  // Guard: cannot delete an invoiced lab order
  if (old[0].invoice_id) {
    const inv = await sql`SELECT id, status FROM dental_invoices WHERE id = ${old[0].invoice_id} LIMIT 1`;
    if (inv.length && inv[0].status !== "cancelled") {
      return apiError(
        request,
        "Cannot delete an invoiced lab order (Invoice #{invoice_id}). Please void or credit the invoice first.",
        409,
        {
          code: ERROR_CODES.INVOICED_ORDER_MUTATION_PROHIBITED,
          params: { invoice_id: old[0].invoice_id },
        }
      );
    }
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
