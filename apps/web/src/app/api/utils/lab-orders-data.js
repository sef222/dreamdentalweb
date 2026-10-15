import sql from "./sql.js";
import { logAudit } from "./auth-helper.js";
import { checkLabOrderPlanLinkEnabled } from "./migration.js";
import { sanitizeLabOrder } from "./money-visibility.js";

export class LabOrderValidationError extends Error {
  constructor(message, statusCode = 400, details = null) {
    super(message);
    this.name = "LabOrderValidationError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

/**
 * Helper to redact financial fields (cost, patient_fee) from lab orders
 * if user lacks financial viewing permissions.
 */
export function sanitizeLabOrderFinancials(order, userContext) {
  return sanitizeLabOrder(order, userContext);
}

/**
 * Creates a new lab order (standalone or linked to a treatment plan/procedure).
 * Enforces R1, R2, R3, R7, and migration availability.
 */
export async function createLabOrder(data, userContext, request = null) {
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
    confirm_completed_plan,
  } = data;

  if (!patient_id || !lab_name || !item_name) {
    throw new LabOrderValidationError("Patient, lab name, and item name are required", 400);
  }

  if (data.invoice_id) {
    throw new LabOrderValidationError(
      "Cannot assign invoice directly when creating a lab order. Invoicing must occur through the billing module.",
      400
    );
  }

  const pid = parseInt(patient_id, 10);
  if (isNaN(pid) || pid <= 0) {
    throw new LabOrderValidationError("Invalid patient ID", 400);
  }

  let effPlanId = treatment_plan_id ? parseInt(treatment_plan_id, 10) : null;
  let effProcId = procedure_id ? parseInt(procedure_id, 10) : null;

  // R2 Guard: Procedure without plan is strictly rejected with HTTP 400
  if (effProcId && !effPlanId) {
    throw new LabOrderValidationError(
      "Cannot link lab order to a procedure without a treatment plan",
      400
    );
  }

  let planDentistId = null;

  // If linking to a treatment plan, validate plan and procedure
  if (effPlanId) {
    if (!checkLabOrderPlanLinkEnabled()) {
      throw new LabOrderValidationError(
        "Lab order treatment plan linking is currently unavailable. Database migration is pending or failed.",
        503
      );
    }

    const planRows = await sql`
      SELECT id, patient_id, status, title, dentist_id
      FROM dental_treatment_plans
      WHERE id = ${effPlanId}
      LIMIT 1
    `;
    if (!planRows.length) {
      throw new LabOrderValidationError("Treatment plan not found", 404);
    }
    const plan = planRows[0];
    planDentistId = plan.dentist_id || null;

    // R3: Order and plan must belong to the same patient
    if (Number(plan.patient_id) !== pid) {
      throw new LabOrderValidationError(
        `Treatment plan belongs to a different patient (plan patient #${plan.patient_id} vs order patient #${pid})`,
        400
      );
    }

    // R7: Plan lifecycle rules
    if (plan.status === "cancelled") {
      throw new LabOrderValidationError(
        "Cannot link lab order to a cancelled treatment plan",
        400
      );
    }
    if (status === "cancelled" || status === "archived") {
      throw new LabOrderValidationError(
        "Cannot create a linked lab order with cancelled or archived status",
        400
      );
    }
    if (plan.status === "completed" && !confirm_completed_plan) {
      throw new LabOrderValidationError(
        "Treatment plan is already completed. Explicit confirmation required to link additional lab orders.",
        400,
        { requires_confirmation: true, plan_status: "completed" }
      );
    }

    // R2: If procedure is specified, must belong to this plan
    if (effProcId) {
      const procRows = await sql`
        SELECT id, plan_id, procedure_name
        FROM dental_treatment_plan_items
        WHERE id = ${effProcId} AND plan_id = ${effPlanId}
        LIMIT 1
      `;
      if (!procRows.length) {
        throw new LabOrderValidationError(
          `Procedure #${effProcId} does not belong to treatment plan #${effPlanId}`,
          400
        );
      }
    }
  }

  // Doctor attribution: if explicitly provided use it; otherwise inherit from plan dentist; never fall back to admin/receptionist creator
  const assignedDoctorId = doctor_id
    ? parseInt(doctor_id, 10)
    : (effPlanId && planDentistId ? planDentistId : (userContext?.role_name === "Dentist" ? userContext.id : null));

  const orderRows = await sql`
    INSERT INTO dental_lab_orders (
      patient_id, doctor_id, lab_name, item_name, status,
      patient_fee, cost, appointment_id, treatment_plan_id, procedure_id, notes
    )
    VALUES (
      ${pid},
      ${assignedDoctorId},
      ${lab_name.trim()},
      ${item_name.trim()},
      ${status || "sent"},
      ${patient_fee != null ? Number(patient_fee) : 0},
      ${cost != null ? Number(cost) : 0},
      ${appointment_id || null},
      ${effPlanId || null},
      ${effProcId || null},
      ${notes || null}
    )
    RETURNING *
  `;
  const order = orderRows[0];

  const userId = userContext?.id || null;
  const userName = userContext?.first_name
    ? `${userContext.first_name} ${userContext.last_name || ""}`.trim()
    : userContext?.username || "Staff";

  await logAudit(
    userId,
    "CREATE_LAB_ORDER",
    "lab_order",
    order.id,
    null,
    order,
    request
  );

  if (effPlanId) {
    let procName = null;
    if (effProcId) {
      const pRow = await sql`SELECT procedure_name FROM dental_treatment_plan_items WHERE id = ${effProcId}`;
      procName = pRow[0]?.procedure_name || null;
    }
    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
      VALUES (
        ${effPlanId},
        ${userId},
        ${userName},
        'lab_order_linked',
        ${`Lab order #${order.id} ("${order.item_name}") created and linked to plan`},
        ${JSON.stringify({
          order_id: order.id,
          lab_name: order.lab_name,
          item_name: order.item_name,
          procedure_id: effProcId,
          procedure_name: procName,
        })}::jsonb
      )
    `.catch((e) => console.error("Error logging plan history on order create:", e));
  }

  return sanitizeLabOrderFinancials(order, userContext);
}

/**
 * Links an existing lab order to a treatment plan and optionally a procedure.
 * Enforces R1, R2, R3, R7, R8 (atomic concurrency & idempotency).
 */
export async function linkLabOrderToPlan(
  orderId,
  planId,
  procedureId = null,
  userContext = null,
  options = {},
  request = null
) {
  if (!checkLabOrderPlanLinkEnabled()) {
    throw new LabOrderValidationError(
      "Lab order treatment plan linking is currently unavailable. Database migration is pending or failed.",
      503
    );
  }

  const oid = parseInt(orderId, 10);
  const pid = parseInt(planId, 10);
  const procId = procedureId ? parseInt(procedureId, 10) : null;

  if (isNaN(oid) || oid <= 0) throw new LabOrderValidationError("Invalid lab order ID", 400);
  if (isNaN(pid) || pid <= 0) throw new LabOrderValidationError("Invalid treatment plan ID", 400);
  if (procedureId && (isNaN(procId) || procId <= 0)) {
    throw new LabOrderValidationError("Invalid procedure ID", 400);
  }

  const orderRows = await sql`
    SELECT * FROM dental_lab_orders WHERE id = ${oid} FOR UPDATE
  `;
  if (!orderRows.length) {
    throw new LabOrderValidationError("Lab order not found", 404);
  }
  const order = orderRows[0];

  // Cannot link cancelled or archived lab orders
  if (order.status === "cancelled" || order.status === "archived") {
    throw new LabOrderValidationError("Cannot link a cancelled or archived lab order", 400);
  }


  const planRows = await sql`
    SELECT id, patient_id, status, title, dentist_id
    FROM dental_treatment_plans WHERE id = ${pid} FOR UPDATE
  `;
  if (!planRows.length) {
    throw new LabOrderValidationError("Treatment plan not found", 404);
  }
  const plan = planRows[0];

  // R3: Cross-patient link rejection
  if (Number(order.patient_id) !== Number(plan.patient_id)) {
    throw new LabOrderValidationError(
      `Cannot link lab order: order patient (#${order.patient_id}) does not match treatment plan patient (#${plan.patient_id})`,
      400
    );
  }

  // R1: Belongs to at most one plan.
  // If already linked to a different plan, require explicit move action or option
  if (order.treatment_plan_id && Number(order.treatment_plan_id) !== pid) {
    if (!options.allow_move) {
      throw new LabOrderValidationError(
        `Lab order #${oid} is already linked to treatment plan #${order.treatment_plan_id}. Use move action to transfer to a different plan.`,
        409,
        { current_plan_id: order.treatment_plan_id, target_plan_id: pid }
      );
    }
    // Lock source plan as well during move
    await sql`SELECT id FROM dental_treatment_plans WHERE id = ${order.treatment_plan_id} FOR UPDATE`;
  }

  // Idempotency check: if already linked to this plan and procedure, return unchanged
  if (
    Number(order.treatment_plan_id) === pid &&
    ((!procId && !order.procedure_id) || Number(order.procedure_id) === procId)
  ) {
    return { order: sanitizeLabOrderFinancials(order, userContext), unchanged: true };
  }

  // R7: Plan status check
  if (plan.status === "cancelled") {
    throw new LabOrderValidationError(
      "Cannot link lab order to a cancelled treatment plan",
      400
    );
  }
  if (plan.status === "completed" && !options.confirm_completed_plan) {
    throw new LabOrderValidationError(
      "Treatment plan is already completed. Explicit confirmation required to link additional lab orders.",
      400,
      { requires_confirmation: true, plan_status: "completed" }
    );
  }

  // R2: Procedure link validation
  let procName = null;
  if (procId) {
    const procRows = await sql`
      SELECT id, plan_id, procedure_name
      FROM dental_treatment_plan_items
      WHERE id = ${procId} AND plan_id = ${pid}
    `;
    if (!procRows.length) {
      throw new LabOrderValidationError(
        `Procedure #${procId} does not belong to treatment plan #${pid}`,
        400
      );
    }
    procName = procRows[0].procedure_name;
  }

  // Supported dentist attribution: credit existing order doctor_id; if unassigned, adopt plan dentist_id
  const assignedDoctorId = order.doctor_id || plan.dentist_id || null;

  const updatedRows = await sql`
    UPDATE dental_lab_orders
    SET treatment_plan_id = ${pid},
        procedure_id = ${procId || null},
        doctor_id = ${assignedDoctorId},
        updated_at = NOW()
    WHERE id = ${oid}
    RETURNING *
  `;
  const updatedOrder = updatedRows[0];

  const userId = userContext?.id || null;
  const userName = userContext?.first_name
    ? `${userContext.first_name} ${userContext.last_name || ""}`.trim()
    : userContext?.username || "Staff";

  await logAudit(
    userId,
    "LINK_LAB_ORDER_TO_PLAN",
    "lab_order",
    oid,
    order,
    updatedOrder,
    request
  );

  // If order was moved from another plan, log history on both
  if (order.treatment_plan_id && Number(order.treatment_plan_id) !== pid) {
    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
      VALUES (
        ${order.treatment_plan_id},
        ${userId},
        ${userName},
        'lab_order_moved_out',
        ${`Lab order #${oid} ("${order.item_name}") moved to treatment plan #${pid}`},
        ${JSON.stringify({ order_id: oid, target_plan_id: pid })}::jsonb
      )
    `.catch((e) => console.error("Error logging plan history move-out:", e));
  }

  await sql`
    INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
    VALUES (
      ${pid},
      ${userId},
      ${userName},
      'lab_order_linked',
      ${`Lab order #${oid} ("${order.item_name}") linked to plan${procName ? ` (Procedure: ${procName})` : ""}`},
      ${JSON.stringify({
        order_id: oid,
        lab_name: order.lab_name,
        item_name: order.item_name,
        procedure_id: procId || null,
        procedure_name: procName || null,
        previous_plan_id: order.treatment_plan_id || null,
      })}::jsonb
    )
  `.catch((e) => console.error("Error logging plan history link:", e));

  return { order: sanitizeLabOrderFinancials(updatedOrder, userContext), unchanged: false };

}

/**
 * Unlinks a lab order from its current treatment plan and procedure.
 * Restores it to a standalone order.
 */
export async function unlinkLabOrder(
  orderId,
  userContext = null,
  options = {},
  request = null
) {
  if (!checkLabOrderPlanLinkEnabled()) {
    throw new LabOrderValidationError(
      "Lab order treatment plan linking is currently unavailable. Database migration is pending or failed.",
      503
    );
  }

  const oid = parseInt(orderId, 10);
  if (isNaN(oid) || oid <= 0) throw new LabOrderValidationError("Invalid lab order ID", 400);

  const orderRows = await sql`
    SELECT * FROM dental_lab_orders WHERE id = ${oid} FOR UPDATE
  `;
  if (!orderRows.length) {
    throw new LabOrderValidationError("Lab order not found", 404);
  }
  const order = orderRows[0];
 

  // Idempotent: if already unlinked, return unchanged
  if (!order.treatment_plan_id && !order.procedure_id) {
    return { order: sanitizeLabOrderFinancials(order, userContext), unchanged: true };
  }

  const prevPlanId = order.treatment_plan_id;
  const prevProcId = order.procedure_id;

  if (prevPlanId) {
    await sql`SELECT id FROM dental_treatment_plans WHERE id = ${prevPlanId} FOR UPDATE`;
  }

  const updatedRows = await sql`
    UPDATE dental_lab_orders
    SET treatment_plan_id = NULL,
        procedure_id = NULL,
        updated_at = NOW()
    WHERE id = ${oid}
    RETURNING *
  `;
  const updatedOrder = updatedRows[0];

  const userId = userContext?.id || null;
  const userName = userContext?.first_name
    ? `${userContext.first_name} ${userContext.last_name || ""}`.trim()
    : userContext?.username || "Staff";

  await logAudit(
    userId,
    "UNLINK_LAB_ORDER_FROM_PLAN",
    "lab_order",
    oid,
    order,
    updatedOrder,
    request
  );

  if (prevPlanId) {
    await sql`
      INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
      VALUES (
        ${prevPlanId},
        ${userId},
        ${userName},
        'lab_order_unlinked',
        ${`Lab order #${oid} ("${order.item_name}") unlinked from plan`},
        ${JSON.stringify({
          order_id: oid,
          previous_plan_id: prevPlanId,
          previous_procedure_id: prevProcId,
          reason: options.reason || "Manual unlink",
        })}::jsonb
      )
    `.catch((e) => console.error("Error logging plan history unlink:", e));
  }

  return { order: sanitizeLabOrderFinancials(updatedOrder, userContext), unchanged: false };

}

/**
 * Moves a lab order from one treatment plan to another.
 */
export async function moveLabOrder(
  orderId,
  newPlanId,
  newProcedureId = null,
  userContext = null,
  options = {},
  request = null
) {
  return await linkLabOrderToPlan(
    orderId,
    newPlanId,
    newProcedureId,
    userContext,
    { ...options, allow_move: true },
    request
  );
}

/**
 * Returns lab orders for the patient of the specified plan that are
 * eligible to be linked to this plan:
 *  - Matches the plan's patient
 *  - Status is NOT cancelled or archived
 *  - Unlinked (treatment_plan_id IS NULL) OR already linked to this plan
 */
export async function getEligibleOrdersForPlan(planId, userContext = null) {
  const pid = parseInt(planId, 10);
  if (isNaN(pid) || pid <= 0) throw new LabOrderValidationError("Invalid treatment plan ID", 400);

  const planRows = await sql`
    SELECT id, patient_id FROM dental_treatment_plans WHERE id = ${pid} LIMIT 1
  `;
  if (!planRows.length) throw new LabOrderValidationError("Treatment plan not found", 404);
  const patientId = planRows[0].patient_id;

  const orders = await sql`
    SELECT lo.*,
      p.first_name || ' ' || p.last_name as patient_name,
      u.first_name || ' ' || u.last_name as doctor_name
    FROM dental_lab_orders lo
    LEFT JOIN dental_patients p ON lo.patient_id = p.id
    LEFT JOIN dental_users u ON lo.doctor_id = u.id
    WHERE lo.patient_id = ${patientId}
      AND lo.status NOT IN ('cancelled', 'archived')
      AND (lo.treatment_plan_id IS NULL OR lo.treatment_plan_id = ${pid})
    ORDER BY lo.created_at DESC
  `;

  return orders;
}

/**
 * Validates updates to general lab order fields.
 * Enforces R6: Cannot change patient_id on an order if it is linked to a treatment plan.
 */
export async function validateOrderUpdate(orderId, updateData) {
  const oid = parseInt(orderId, 10);
  const existingRows = await sql`SELECT * FROM dental_lab_orders WHERE id = ${oid} LIMIT 1`;
  if (!existingRows.length) throw new LabOrderValidationError("Lab order not found", 404);
  const existing = existingRows[0];

  // Guard invoiced lab orders: block changes to patient_id, patient_fee, cost, or doctor with HTTP 409.
  // Plan link and unlink are NOT blocked.
  if (existing.invoice_id) {
    const inv = await sql`SELECT id, status FROM dental_invoices WHERE id = ${existing.invoice_id} LIMIT 1`;
    if (inv.length && inv[0].status !== "cancelled") {
      if (updateData.patient_fee !== undefined && Number(updateData.patient_fee) !== Number(existing.patient_fee)) {
        throw new LabOrderValidationError(
          `Cannot modify patient fee on an invoiced lab order (Invoice #${existing.invoice_id}). Cancel or credit the invoice first.`,
          409
        );
      }
      if (updateData.cost !== undefined && Number(updateData.cost) !== Number(existing.cost)) {
        throw new LabOrderValidationError(
          `Cannot modify lab production cost on an invoiced lab order (Invoice #${existing.invoice_id}). Cancel or credit the invoice first.`,
          409
        );
      }
      if (updateData.patient_id !== undefined && Number(updateData.patient_id) !== Number(existing.patient_id)) {
        throw new LabOrderValidationError(
          `Cannot modify patient on an invoiced lab order (Invoice #${existing.invoice_id}). Cancel or credit the invoice first.`,
          409
        );
      }
      if (updateData.doctor_id !== undefined && Number(updateData.doctor_id) !== Number(existing.doctor_id)) {
        throw new LabOrderValidationError(
          `Cannot modify assigned clinician on an invoiced lab order (Invoice #${existing.invoice_id}). Cancel or credit the invoice first.`,
          409
        );
      }
      if (updateData.status === "cancelled" || updateData.status === "archived") {
        throw new LabOrderValidationError(
          `Cannot cancel or archive an invoiced lab order (Invoice #${existing.invoice_id}). Cancel or credit the invoice first.`,
          409
        );
      }
    }
  }

  // R6 Guard
  if (
    updateData.patient_id !== undefined &&
    updateData.patient_id !== null &&
    Number(updateData.patient_id) !== Number(existing.patient_id)
  ) {
    if (existing.treatment_plan_id) {
      throw new LabOrderValidationError(
        `Cannot change patient on a linked lab order (linked to plan #${existing.treatment_plan_id}). Unlink the order from the treatment plan first.`,
        400
      );
    }
  }

  // R2 Guard on update: procedure without plan
  const nextPlan = updateData.treatment_plan_id !== undefined ? updateData.treatment_plan_id : existing.treatment_plan_id;
  const nextProc = updateData.procedure_id !== undefined ? updateData.procedure_id : existing.procedure_id;
  if (nextProc && !nextPlan) {
    throw new LabOrderValidationError(
      "Cannot set procedure on a lab order without a treatment plan",
      400
    );
  }

  return existing;
}
