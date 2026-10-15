import sql from "../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_procedures");
  if (denied) return denied;

  const url = new URL(request.url);
  const category_id = url.searchParams.get("category_id");
  const search = url.searchParams.get("search");
  const active_only = url.searchParams.get("active_only");

  // Dynamic parameterized query
  let query = `
    SELECT t.*, c.name as category_name
    FROM dental_procedure_templates t
    LEFT JOIN dental_procedure_categories c ON t.category_id = c.id
    WHERE 1=1
  `;
  const values = [];
  let idx = 1;

  if (category_id) {
    query += ` AND t.category_id = $${idx++}`;
    values.push(category_id);
  }
  if (search) {
    query += ` AND (t.name ILIKE $${idx} OR t.description ILIKE $${idx})`;
    values.push(`%${search}%`);
    idx++;
  }
  if (active_only === "true") {
    query += ` AND t.is_active = true`;
  }

  query += ` ORDER BY t.name ASC`;

  // Fetch categories and templates in parallel to eliminate sequential roundtrips
  const [categories, templates] = await Promise.all([
    sql`SELECT * FROM dental_procedure_categories ORDER BY id ASC`,
    sql(query, values),
  ]);

  // Fetch materials for these templates
  if (templates.length > 0) {
    const templateIds = templates.map((t) => t.id);
    const materials = await sql`
      SELECT m.*, i.name as inventory_item_name, i.unit
      FROM dental_procedure_template_materials m
      JOIN dental_inventory_items i ON m.inventory_item_id = i.id
      WHERE m.template_id = ANY(${templateIds})
    `;
    
    // Group materials by template_id
    const materialsMap = materials.reduce((acc, curr) => {
      if (!acc[curr.template_id]) acc[curr.template_id] = [];
      acc[curr.template_id].push(curr);
      return acc;
    }, {});

    templates.forEach(t => {
      t.materials = materialsMap[t.id] || [];
    });
  }

  return Response.json({ templates, categories });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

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
      tooth_selection_support,
      is_active,
      recall_interval_days,
      recall_notes,
      materials, // Array of { inventory_item_id, quantity_used }
    } = body;

    if (!name) return Response.json({ error: "Name is required" }, { status: 400 });

    const template = await sql`
      INSERT INTO dental_procedure_templates (
        name, name_ar, category_id, default_cost, estimated_duration_minutes,
        description, emoji, color_tag, is_active, recall_interval_days, recall_notes
      )
      VALUES (
        ${name}, ${name_ar || null}, ${category_id || null}, ${default_cost || 0},
        ${estimated_duration_minutes || 30}, ${description || null}, ${emoji || null},
        ${color_tag || null}, ${is_active !== false}, ${recall_interval_days || null}, ${recall_notes || null}
      )
      RETURNING *
    `;

    const newTemplate = template[0];

    // Insert materials
    if (materials && materials.length > 0) {
      for (const mat of materials) {
        if (mat.inventory_item_id) {
          await sql`
            INSERT INTO dental_procedure_template_materials (template_id, inventory_item_id, quantity_used)
            VALUES (${newTemplate.id}, ${mat.inventory_item_id}, ${mat.quantity_used || 1})
          `;
        }
      }
    }

    await logAudit(user.id, "CREATE_PROCEDURE_TEMPLATE", "procedure_template", newTemplate.id, null, newTemplate, request);
    return Response.json({ template: newTemplate }, { status: 201 });

  } catch (e) {
    console.error("Create procedure error:", e);
    return Response.json({ error: "Failed to create procedure template" }, { status: 500 });
  }
}