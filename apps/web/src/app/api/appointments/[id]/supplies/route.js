import { getAuthUser, requirePermission } from "../../../utils/auth-helper.js";
import { getAppointmentSupplies } from "../../../utils/inventory-reconciliation.js";
import { runInventoryReconciliationMigration } from "../../../utils/migration.js";
import { apiError, ERROR_CODES } from "../../../utils/api-localization.js";

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_appointments");
  if (denied) return denied;

  const id = parseInt(params.id, 10);
  if (isNaN(id) || id <= 0) {
    return apiError(request, "Invalid appointment ID", 400, { code: ERROR_CODES.INVALID_INPUT });
  }

  await runInventoryReconciliationMigration();

  try {
    const data = await getAppointmentSupplies(id);
    if (!data) {
      return apiError(request, "Appointment not found", 404, { code: ERROR_CODES.NOT_FOUND });
    }
    return Response.json(data);
  } catch (err) {
    console.error("Error fetching appointment supplies:", err);
    return apiError(request, err.message || "Failed to fetch appointment supplies", 500);
  }
}
