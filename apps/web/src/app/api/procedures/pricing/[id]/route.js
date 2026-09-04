import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../../utils/auth-helper.js";

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  const { id } = params;

  try {
    const body = await request.json();
    const { pricing_type, price, label } = body;

    const oldPricing = await sql`SELECT * FROM dental_procedure_pricing WHERE id = ${id}`;
    if (!oldPricing.length) return Response.json({ error: "Not found" }, { status: 404 });

    const pricing = await sql`
      UPDATE dental_procedure_pricing SET
        pricing_type = COALESCE(${pricing_type}, pricing_type),
        price = COALESCE(${price}, price),
        label = COALESCE(${label}, label),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    await logAudit(user.id, "UPDATE_PROCEDURE_PRICING", "procedure_pricing", id, oldPricing[0], pricing[0], request);
    return Response.json({ pricing: pricing[0] });

  } catch (e) {
    console.error("Update procedure pricing error:", e);
    if (e.code === '23505') {
      return Response.json({ error: "Pricing type already exists for this procedure" }, { status: 400 });
    }
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  const { id } = params;

  try {
    const oldPricing = await sql`SELECT * FROM dental_procedure_pricing WHERE id = ${id}`;
    if (!oldPricing.length) return Response.json({ error: "Not found" }, { status: 404 });

    await sql`DELETE FROM dental_procedure_pricing WHERE id = ${id}`;
    await logAudit(user.id, "DELETE_PROCEDURE_PRICING", "procedure_pricing", id, oldPricing[0], null, request);

    return Response.json({ success: true });
  } catch (e) {
    console.error("Delete procedure pricing error:", e);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
