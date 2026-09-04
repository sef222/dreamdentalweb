import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_procedures");
  if (denied) return denied;

  const recalls = await sql`
    SELECT r.*,
           p.first_name || ' ' || p.last_name as patient_name, p.file_number,
           (SELECT phone FROM dental_patient_phones WHERE patient_id = p.id AND is_primary = true LIMIT 1) as patient_phone,
           t.name as template_name, t.emoji as template_emoji
    FROM dental_procedure_recalls r
    JOIN dental_patients p ON r.patient_id = p.id
    JOIN dental_procedure_templates t ON r.procedure_template_id = t.id
    ORDER BY r.recall_date ASC
  `;

  return Response.json({ recalls });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { patient_id, procedure_template_id, appointment_id, recall_date, status } = body;

    if (!patient_id || !procedure_template_id || !recall_date) {
      return Response.json({ error: "patient_id, procedure_template_id, and recall_date are required" }, { status: 400 });
    }

    const recall = await sql`
      INSERT INTO dental_procedure_recalls (
        patient_id, procedure_template_id, appointment_id, recall_date, status
      )
      VALUES (
        ${patient_id}, ${procedure_template_id}, ${appointment_id || null}, ${recall_date}, ${status || 'pending'}
      )
      RETURNING *
    `;

    await logAudit(user.id, "CREATE_PROCEDURE_RECALL", "procedure_recall", recall[0].id, null, recall[0], request);
    return Response.json({ recall: recall[0] }, { status: 201 });
  } catch (e) {
    console.error("Create recall error:", e);
    return Response.json({ error: "Failed to create recall" }, { status: 500 });
  }
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { id, status, recall_date } = body;

    if (!id) return Response.json({ error: "id is required" }, { status: 400 });

    const oldRecall = await sql`SELECT * FROM dental_procedure_recalls WHERE id = ${id}`;

    const recall = await sql`
      UPDATE dental_procedure_recalls SET
        status = COALESCE(${status}, status),
        recall_date = COALESCE(${recall_date}, recall_date),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    await logAudit(user.id, "UPDATE_PROCEDURE_RECALL", "procedure_recall", id, oldRecall[0], recall[0], request);
    return Response.json({ recall: recall[0] });

  } catch (e) {
    console.error("Update recall error:", e);
    return Response.json({ error: "Failed to update recall" }, { status: 500 });
  }
}
