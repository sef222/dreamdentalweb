import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../../utils/auth-helper.js";
import { ensureBundleWorkflowSchema } from "../../../utils/procedure-pricing.js";

function validateBundleItems(items = []) {
  for (const item of items) {
    if (item.bundle_id || item.source_bundle_id || item.kind === "bundle" || item.type === "bundle") {
      return "Nested bundles are not supported. Add procedure templates only.";
    }
    if (!item.template_id) return "Every bundle item must reference a procedure template.";
  }
  return null;
}

export async function PUT(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  const { id } = await params;

  try {
    await ensureBundleWorkflowSchema();
    const body = await request.json();
    const { name, name_ar, emoji, description, discount_percent, discount_type, discount_amount, ignore_order, is_active, items } = body;
    const validationError = items !== undefined ? validateBundleItems(items || []) : null;
    if (validationError) return Response.json({ error: validationError }, { status: 400 });

    const oldBundle = await sql`SELECT * FROM dental_procedure_bundles WHERE id = ${id}`;
    if (oldBundle.length === 0) {
      return Response.json({ error: "Bundle not found" }, { status: 404 });
    }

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

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_procedures");
  if (denied) return denied;

  const { id } = await params;

  try {
    await ensureBundleWorkflowSchema();
    const oldBundle = await sql`SELECT * FROM dental_procedure_bundles WHERE id = ${id}`;
    if (oldBundle.length === 0) {
      return Response.json({ error: "Bundle not found" }, { status: 404 });
    }

    await sql`DELETE FROM dental_procedure_bundle_items WHERE bundle_id = ${id}`;
    await sql`DELETE FROM dental_procedure_bundles WHERE id = ${id}`;

    await logAudit(user.id, "DELETE_PROCEDURE_BUNDLE", "procedure_bundle", id, oldBundle[0], null, request);
    return Response.json({ success: true });
  } catch (e) {
    console.error("Delete bundle error:", e);
    return Response.json({ error: "Failed to delete bundle" }, { status: 500 });
  }
}
