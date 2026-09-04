import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";
import { ensureBundleWorkflowSchema } from "../../utils/procedure-pricing.js";

function validateBundleItems(items = []) {
  for (const item of items) {
    if (item.bundle_id || item.source_bundle_id || item.kind === "bundle" || item.type === "bundle") {
      return "Nested bundles are not supported. Add procedure templates only.";
    }
    if (!item.template_id) return "Every bundle item must reference a procedure template.";
  }
  return null;
}

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_procedures");
  if (denied) return denied;
  await ensureBundleWorkflowSchema();

  const bundles = await sql`SELECT * FROM dental_procedure_bundles ORDER BY name ASC`;

  if (bundles.length > 0) {
    const bundleIds = bundles.map((b) => b.id);
    const items = await sql`
      SELECT bi.*, t.name as template_name, t.emoji as template_emoji, t.default_cost
      FROM dental_procedure_bundle_items bi
      JOIN dental_procedure_templates t ON bi.template_id = t.id
      WHERE bi.bundle_id = ANY(${bundleIds})
      ORDER BY bi.bundle_id ASC, bi.sort_order ASC, bi.id ASC
    `;

    const itemsMap = items.reduce((acc, curr) => {
      if (!acc[curr.bundle_id]) acc[curr.bundle_id] = [];
      acc[curr.bundle_id].push(curr);
      return acc;
    }, {});

    bundles.forEach((bundle) => {
      bundle.items = itemsMap[bundle.id] || [];
      const totalCost = bundle.items.reduce(
        (sum, item) => sum + Number(item.default_cost || 0) * Number(item.quantity || 1),
        0,
      );
      const discount =
        bundle.discount_type === "fixed"
          ? Number(bundle.discount_amount || 0)
          : totalCost * (Number(bundle.discount_percent || 0) / 100);
      bundle.calculated_cost = Math.max(totalCost - discount, 0);
    });
  }

  return Response.json({ bundles });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  try {
    await ensureBundleWorkflowSchema();
    const body = await request.json();
    const { name, name_ar, emoji, description, discount_percent, discount_type, discount_amount, ignore_order, is_active, items } = body;

    if (!name) return Response.json({ error: "Name is required" }, { status: 400 });
    const validationError = validateBundleItems(items || []);
    if (validationError) return Response.json({ error: validationError }, { status: 400 });

    const bundle = await sql`
      INSERT INTO dental_procedure_bundles (
        name, name_ar, emoji, description, discount_percent, discount_type, discount_amount, ignore_order, is_active
      )
      VALUES (
        ${name}, ${name_ar || null}, ${emoji || null}, ${description || null},
        ${discount_percent || 0}, ${discount_type || "percent"}, ${discount_amount || 0}, ${ignore_order === true}, ${is_active !== false}
      )
      RETURNING *
    `;

    const newBundle = bundle[0];

    if (items && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        await sql`
          INSERT INTO dental_procedure_bundle_items (bundle_id, template_id, quantity, is_required, sort_order)
          VALUES (${newBundle.id}, ${item.template_id}, ${item.quantity || 1}, ${item.is_required !== false}, ${i})
        `;
      }
    }

    await logAudit(user.id, "CREATE_PROCEDURE_BUNDLE", "procedure_bundle", newBundle.id, null, newBundle, request);
    return Response.json({ bundle: newBundle }, { status: 201 });
  } catch (e) {
    console.error("Create bundle error:", e);
    return Response.json({ error: "Failed to create bundle" }, { status: 500 });
  }
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  try {
    await ensureBundleWorkflowSchema();
    const body = await request.json();
    const { id, name, name_ar, emoji, description, discount_percent, discount_type, discount_amount, ignore_order, is_active, items } = body;

    if (!id) return Response.json({ error: "id is required" }, { status: 400 });
    const validationError = items !== undefined ? validateBundleItems(items || []) : null;
    if (validationError) return Response.json({ error: validationError }, { status: 400 });

    const oldBundle = await sql`SELECT * FROM dental_procedure_bundles WHERE id = ${id}`;

    const bundle = await sql`
      UPDATE dental_procedure_bundles SET
        name = COALESCE(${name}, name),
        name_ar = COALESCE(${name_ar}, name_ar),
        emoji = COALESCE(${emoji}, emoji),
        description = COALESCE(${description}, description),
        discount_percent = COALESCE(${discount_percent}, discount_percent),
        discount_type = COALESCE(${discount_type}, discount_type),
        discount_amount = COALESCE(${discount_amount}, discount_amount),
        ignore_order = COALESCE(${ignore_order}, ignore_order),
        is_active = COALESCE(${is_active}, is_active),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (items !== undefined) {
      await sql`DELETE FROM dental_procedure_bundle_items WHERE bundle_id = ${id}`;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        await sql`
          INSERT INTO dental_procedure_bundle_items (bundle_id, template_id, quantity, is_required, sort_order)
          VALUES (${id}, ${item.template_id}, ${item.quantity || 1}, ${item.is_required !== false}, ${i})
        `;
      }
    }

    await logAudit(user.id, "UPDATE_PROCEDURE_BUNDLE", "procedure_bundle", id, oldBundle[0], bundle[0], request);
    return Response.json({ bundle: bundle[0] });
  } catch (e) {
    console.error("Update bundle error:", e);
    return Response.json({ error: "Failed to update bundle" }, { status: 500 });
  }
}
