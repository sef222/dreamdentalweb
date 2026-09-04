import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../utils/auth-helper.js";

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "financial_management");
  if (denied) return denied;

  const { id } = params;

  try {
    await sql`DELETE FROM dental_procedure_commissions WHERE id = ${id}`;
    return Response.json({ success: true });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to delete commission" }, { status: 500 });
  }
}
