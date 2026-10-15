import { getAuthUser, requirePermission, logAudit } from "../../../utils/auth-helper.js";
import { reconcileAppointmentInventory } from "../../../utils/inventory-reconciliation.js";
import { runInventoryReconciliationMigration } from "../../../utils/migration.js";
import { apiError, ERROR_CODES } from "../../../utils/api-localization.js";

export async function POST(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_appointments");
  if (denied) return denied;

  const id = parseInt(params.id, 10);
  if (isNaN(id) || id <= 0) {
    return apiError(request, "Invalid appointment ID", 400, { code: ERROR_CODES.INVALID_INPUT });
  }

  await runInventoryReconciliationMigration();

  try {
    const body = await request.json().catch(() => ({}));
    const { strategy = "waste", reason, items, new_status = "cancelled" } = body;

    const result = await reconcileAppointmentInventory({
      appointmentId: id,
      newStatus: new_status,
      strategy,
      reason,
      items,
      userId: user.id,
    });

    await logAudit(
      user.id,
      "RECONCILE_INVENTORY",
      "appointment",
      id,
      null,
      result,
      request
    );

    return Response.json({
      success: true,
      message: "Appointment inventory reconciled successfully",
      ...result,
    });
  } catch (err) {
    console.error("Error reconciling appointment inventory:", err);
    return apiError(
      request,
      err.message || "Failed to reconcile appointment inventory",
      500,
      { code: ERROR_CODES.INVENTORY_RECONCILIATION_FAILED }
    );
  }
}
