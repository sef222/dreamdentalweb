import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_procedures");
  if (denied) return denied;

  const { id } = params;

  const templates = await sql`
    SELECT t.*, c.name as category_name
    FROM dental_procedure_templates t
    LEFT JOIN dental_procedure_categories c ON t.category_id = c.id
    WHERE t.id = ${id}
  `;

  if (!templates.length) return Response.json({ error: "Not found" }, { status: 404 });
  const template = templates[0];

  const materials = await sql`
    SELECT m.*, i.name as inventory_item_name, i.unit
    FROM dental_procedure_template_materials m
    JOIN dental_inventory_items i ON m.inventory_item_id = i.id
    WHERE m.template_id = ${id}
  `;
  template.materials = materials;

  const pricing = await sql`
    SELECT * FROM dental_procedure_pricing
    WHERE template_id = ${id}
  `;
  template.pricing = pricing;

  return Response.json({ template });
}

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  const { id } = params;

  try {
    const body = await request.json();
    const {
      name,
      name_ar,
      category_id,
      default_cost,
      estimated_duration_minutes,
      description,
      emoji,
      color_tag,
      is_active,
      recall_interval_days,
      recall_notes,
      materials,
    } = body;

    const oldTemplate = await sql`SELECT * FROM dental_procedure_templates WHERE id = ${id}`;

    const template = await sql`
      UPDATE dental_procedure_templates SET
        name = COALESCE(${name}, name),
        name_ar = COALESCE(${name_ar}, name_ar),
        category_id = COALESCE(${category_id}, category_id),
        default_cost = COALESCE(${default_cost}, default_cost),
        estimated_duration_minutes = COALESCE(${estimated_duration_minutes}, estimated_duration_minutes),
        description = COALESCE(${description}, description),
        emoji = COALESCE(${body.emoji}, emoji),
        color_tag = COALESCE(${body.color_tag}, color_tag),
        tooth_selection_support = COALESCE(${body.tooth_selection_support}, tooth_selection_support),
        is_active = COALESCE(${body.is_active}, is_active),
        recall_interval_days = COALESCE(${body.recall_interval_days}, recall_interval_days),
        recall_notes = COALESCE(${recall_notes}, recall_notes),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    // Handle materials update (delete all and re-insert for simplicity)
    if (materials !== undefined) {
      await sql`DELETE FROM dental_procedure_template_materials WHERE template_id = ${id}`;
      for (const mat of materials) {
        if (mat.inventory_item_id) {
          await sql`
            INSERT INTO dental_procedure_template_materials (template_id, inventory_item_id, quantity_used)
            VALUES (${id}, ${mat.inventory_item_id}, ${mat.quantity_used || 1})
          `;
        }
      }
    }

    await logAudit(user.id, "UPDATE_PROCEDURE_TEMPLATE", "procedure_template", id, oldTemplate[0], template[0], request);
    return Response.json({ template: template[0] });

  } catch (e) {
    console.error("Update procedure error:", e);
    return Response.json({ error: "Failed to update procedure template" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  const { id } = params;

  const oldTemplate = await sql`SELECT * FROM dental_procedure_templates WHERE id = ${id}`;

  const template = await sql`
    UPDATE dental_procedure_templates SET
      is_active = false,
      updated_at = NOW()
    WHERE id = ${id}
    RETURNING *
  `;

  await logAudit(user.id, "DELETE_PROCEDURE_TEMPLATE", "procedure_template", id, oldTemplate[0], template[0], request);
  return Response.json({ success: true });
}
