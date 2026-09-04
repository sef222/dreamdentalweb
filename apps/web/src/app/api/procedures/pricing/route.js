import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_procedures");
  if (denied) return denied;

  const url = new URL(request.url);
  const template_id = url.searchParams.get("template_id");

  let pricing;
  if (template_id) {
    pricing = await sql`
      SELECT p.*, t.name as template_name, t.emoji as template_emoji 
      FROM dental_procedure_pricing p
      JOIN dental_procedure_templates t ON p.template_id = t.id
      WHERE p.template_id = ${template_id}
      ORDER BY p.template_id ASC, p.created_at ASC
    `;
  } else {
    pricing = await sql`
      SELECT p.*, t.name as template_name, t.emoji as template_emoji 
      FROM dental_procedure_pricing p
      JOIN dental_procedure_templates t ON p.template_id = t.id
      ORDER BY p.template_id ASC, p.created_at ASC
    `;
  }

  return Response.json({ pricing });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { template_id, pricing_type, price, label } = body;

    if (!template_id || !pricing_type || price === undefined) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }

    const inserted = await sql`
      INSERT INTO dental_procedure_pricing (template_id, pricing_type, price, label)
      VALUES (${template_id}, ${pricing_type}, ${price}, ${label || null})
      RETURNING *
    `;

    await logAudit(user.id, "CREATE_PROCEDURE_PRICING", "procedure_pricing", inserted[0].id, null, inserted[0], request);
    return Response.json({ pricing: inserted[0] });

  } catch (e) {
    console.error("Create procedure pricing error:", e);
    if (e.code === '23505') { // unique violation
      return Response.json({ error: "Pricing type already exists for this procedure" }, { status: 400 });
    }
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
