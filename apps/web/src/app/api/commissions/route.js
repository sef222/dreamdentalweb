import sql from "../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_financial", request);
  if (denied) return denied;

  const url = new URL(request.url);
  const doctorId = url.searchParams.get("doctor_id");

  try {
    let query;
    if (doctorId) {
      query = sql`SELECT id, doctor_id, template_id as procedure_id, commission_rate FROM dental_procedure_commissions WHERE doctor_id = ${doctorId}`;
    } else {
      query = sql`SELECT id, doctor_id, template_id as procedure_id, commission_rate FROM dental_procedure_commissions`;
    }
    const commissions = await query;
    return Response.json({ commissions });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to fetch commissions" }, { status: 500 });
  }
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial", request);
  if (denied) return denied;

  try {
    const { doctor_id, procedure_id, commission_rate } = await request.json();
    
    // Upsert
    const result = await sql`
      INSERT INTO dental_procedure_commissions (doctor_id, template_id, commission_rate)
      VALUES (${doctor_id}, ${procedure_id}, ${commission_rate})
      ON CONFLICT (doctor_id, template_id) 
      DO UPDATE SET commission_rate = EXCLUDED.commission_rate
      RETURNING id, doctor_id, template_id as procedure_id, commission_rate
    `;

    await logAudit(
      user.id,
      "UPSERT_COMMISSION_OVERRIDE",
      "procedure_commission",
      result[0]?.id || null,
      null,
      result[0] || { doctor_id, procedure_id, commission_rate },
      request,
    );
    
    return Response.json({ commission: result[0] });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Failed to save commission" }, { status: 500 });
  }
}
