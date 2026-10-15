import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial", request);
  if (denied) return denied;

  const { id } = params;

  try {
    const deleted = await sql`DELETE FROM dental_procedure_commissions WHERE id = ${id} RETURNING *`;
    await logAudit(
      user.id,
      "DELETE_COMMISSION_OVERRIDE",
      "procedure_commission",
      parseInt(id, 10) || null,
      deleted[0] || { id },
      null,
      request,
    );
    return Response.json({ success: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to delete commission" }, { status: 500 });
  }
}
