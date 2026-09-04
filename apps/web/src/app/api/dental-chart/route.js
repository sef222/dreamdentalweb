import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "dental_charting");
  if (denied) return denied;

  const url = new URL(request.url);
  const patient_id = url.searchParams.get("patient_id");
  if (!patient_id)
    return Response.json({ error: "patient_id required" }, { status: 400 });

  const entries = await sql`
    SELECT ce.*, u.first_name || ' ' || u.last_name as recorded_by_name
    FROM dental_chart_entries ce
    LEFT JOIN dental_users u ON ce.recorded_by = u.id
    WHERE ce.patient_id = ${patient_id}
    ORDER BY ce.recorded_at DESC
  `;
  return Response.json({ entries });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "dental_charting");
  if (denied) return denied;

  const body = await request.json();
  const { patient_id, tooth_number, surface, condition, treatment, notes } =
    body;
  if (!patient_id || !tooth_number || !condition)
    return Response.json(
      { error: "patient_id, tooth_number, condition required" },
      { status: 400 },
    );

  const entry = await sql`
    INSERT INTO dental_chart_entries (patient_id, tooth_number, surface, condition, treatment, notes, recorded_by)
    VALUES (${patient_id}, ${tooth_number}, ${surface || null}, ${condition}, ${treatment || null}, ${notes || null}, ${user.id})
    RETURNING *
  `;
  await logAudit(
    user.id,
    "CREATE_CHART_ENTRY",
    "dental_chart",
    entry[0].id,
    null,
    entry[0],
    request,
  );
  return Response.json({ entry: entry[0] }, { status: 201 });
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "dental_charting");
  if (denied) return denied;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const { surface, condition, treatment, notes } = await request.json();
  if (!id || !condition)
    return Response.json({ error: "id and condition required" }, { status: 400 });

  const old = await sql`SELECT * FROM dental_chart_entries WHERE id = ${id}`;
  if (!old.length)
    return Response.json({ error: "Chart entry not found" }, { status: 404 });

  const updated = await sql`
    UPDATE dental_chart_entries
    SET surface = ${surface || null},
        condition = ${condition},
        treatment = ${treatment || null},
        notes = ${notes || null}
    WHERE id = ${id}
    RETURNING *
  `;
  await logAudit(
    user.id,
    "UPDATE_CHART_ENTRY",
    "dental_chart",
    parseInt(id),
    old[0],
    updated[0],
    request,
  );
  return Response.json({ entry: updated[0] });
}

export async function DELETE(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "dental_charting");
  if (denied) return denied;

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return Response.json({ error: "id required" }, { status: 400 });

  await sql`DELETE FROM dental_chart_entries WHERE id = ${id}`;
  await logAudit(
    user.id,
    "DELETE_CHART_ENTRY",
    "dental_chart",
    parseInt(id),
    null,
    null,
    request,
  );
  return Response.json({ success: true });
}
