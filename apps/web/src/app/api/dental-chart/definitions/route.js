import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "dental_charting", request);
  if (denied) return denied;

  const definitions = await sql`
    SELECT * FROM dental_tooth_state_definitions
    WHERE is_active = true
    ORDER BY sort_order ASC
  `;

  return Response.json({ definitions });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["settings_access", "user_management"], request);
  if (denied) return denied;

  const body = await request.json();
  const { key, label, category, color, supports_surfaces, visual_marker, sort_order, is_active } = body;

  if (!key || !label || !color) {
    return Response.json({ error: "key, label, and color are required" }, { status: 400 });
  }

  const inserted = await sql`
    INSERT INTO dental_tooth_state_definitions (key, label, category, color, supports_surfaces, visual_marker, sort_order, is_active)
    VALUES (${key.toLowerCase()}, ${label}, ${category || 'condition'}, ${color}, ${supports_surfaces || false}, ${visual_marker || 'surface_fill'}, ${sort_order || 99}, ${is_active !== undefined ? is_active : true})
    ON CONFLICT (key) DO UPDATE SET
      label = EXCLUDED.label,
      category = EXCLUDED.category,
      color = EXCLUDED.color,
      supports_surfaces = EXCLUDED.supports_surfaces,
      visual_marker = EXCLUDED.visual_marker,
      sort_order = EXCLUDED.sort_order,
      is_active = EXCLUDED.is_active,
      updated_at = NOW()
    RETURNING *
  `;

  await logAudit(
    user.id,
    "UPSERT_TOOTH_DEFINITION",
    "tooth_state_definition",
    inserted[0]?.id || null,
    null,
    inserted[0],
    request,
  );

  return Response.json({ definition: inserted[0] });
}
