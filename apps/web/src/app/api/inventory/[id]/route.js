import sql from "../../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";
import { sanitizeInventoryItem } from "../../utils/money-visibility.js";

export async function PUT(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "edit_inventory");
    if (denied) return denied;
    const numericId = parseInt(params.id, 10);
    if (isNaN(numericId) || numericId <= 0) {
      return Response.json({ error: "Invalid inventory item ID" }, { status: 400 });
    }
    const id = numericId;
    const old = await sql`SELECT * FROM dental_inventory_items WHERE id = ${id}`;
    if (!old.length)
      return Response.json({ error: "Not found" }, { status: 404 });

    const body = await request.json();
    const {
      name,
      sku,
      category_id,
      description,
      quantity,
      unit,
      min_quantity,
      max_quantity,
      unit_cost,
      selling_price,
      expiry_date,
      location,
      cabinet_label,
      supplier_name,
      supplier_contact,
      barcode,
      adjustment_notes,
    } = body;

    const qtyBefore = parseFloat(old[0].quantity);
    const qtyAfter = quantity !== undefined ? parseFloat(quantity) : qtyBefore;

    const txResults = await sql.transaction((tx) => {
      const operations = [
        tx`
          UPDATE dental_inventory_items SET
            name = COALESCE(${name || null}, name),
            sku = COALESCE(${sku === "" ? null : (sku !== undefined ? sku : null)}, sku),
            category_id = COALESCE(${category_id === "" ? null : (category_id || null)}, category_id),
            description = COALESCE(${description !== undefined ? description : null}, description),
            quantity = COALESCE(${quantity === "" ? null : (quantity !== undefined ? quantity : null)}, quantity),
            current_stock = COALESCE(${quantity === "" ? null : (quantity !== undefined ? quantity : null)}, current_stock, quantity),
            unit = COALESCE(${unit || null}, unit),
            min_quantity = COALESCE(${min_quantity === "" ? null : (min_quantity !== undefined ? min_quantity : null)}, min_quantity),
            max_quantity = COALESCE(${max_quantity === "" ? null : (max_quantity !== undefined ? max_quantity : null)}, max_quantity),
            unit_cost = COALESCE(${unit_cost === "" ? null : (unit_cost !== undefined ? unit_cost : null)}, unit_cost),
            selling_price = COALESCE(${selling_price === "" ? null : (selling_price !== undefined ? selling_price : null)}, selling_price),
            expiry_date = COALESCE(${expiry_date === "" ? null : (expiry_date !== undefined ? expiry_date : null)}, expiry_date),
            location = COALESCE(${location !== undefined ? location : null}, location),
            cabinet_label = COALESCE(${cabinet_label !== undefined ? cabinet_label : null}, cabinet_label),
            supplier_name = COALESCE(${supplier_name !== undefined ? supplier_name : null}, supplier_name),
            supplier_contact = COALESCE(${supplier_contact !== undefined ? supplier_contact : null}, supplier_contact),
            barcode = COALESCE(${barcode !== undefined ? barcode : null}, barcode),
            updated_at = NOW()
          WHERE id = ${id} RETURNING *
        `,
      ];

      if (quantity !== undefined && qtyAfter !== qtyBefore) {
        operations.push(
          tx`
            INSERT INTO dental_inventory_transactions (item_id, transaction_type, quantity, quantity_before, quantity_after, notes, performed_by)
            VALUES (${id}, 'adjustment', ${qtyAfter - qtyBefore}, ${qtyBefore}, ${qtyAfter}, ${adjustment_notes || "Manual adjustment"}, ${user.id})
          `
        );
      }

      return operations;
    });
    const updated = txResults[0] || [];

    await logAudit(
      user.id,
      "UPDATE_INVENTORY_ITEM",
      "inventory",
      parseInt(id),
      old[0],
      updated[0],
      request,
    );
    return Response.json({ item: updated[0] });
  } catch (e) {
    console.error("Update inventory item error:", e);
    return Response.json({ error: "Failed to update inventory item" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "edit_inventory");
    if (denied) return denied;
    const numericId = parseInt(params.id, 10);
    if (isNaN(numericId) || numericId <= 0) {
      return Response.json({ error: "Invalid inventory item ID" }, { status: 400 });
    }
    const id = numericId;
    await sql`UPDATE dental_inventory_items SET is_active = false, updated_at = NOW() WHERE id = ${id}`;
    await logAudit(
      user.id,
      "DELETE_INVENTORY_ITEM",
      "inventory",
      parseInt(id),
      null,
      null,
      request,
    );
    return Response.json({ success: true });
  } catch (e) {
    console.error("Delete inventory item error:", e);
    return Response.json({ error: "Failed to delete inventory item" }, { status: 500 });
  }
}

export async function GET(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "view_inventory");
    if (denied) return denied;
    const numericId = parseInt(params.id, 10);
    if (isNaN(numericId) || numericId <= 0) {
      return Response.json({ error: "Invalid inventory item ID" }, { status: 400 });
    }
    const id = numericId;
    const item =
      await sql`SELECT i.*, c.name as category_name FROM dental_inventory_items i LEFT JOIN dental_inventory_categories c ON i.category_id = c.id WHERE i.id = ${id}`;
    if (!item.length)
      return Response.json({ error: "Not found" }, { status: 404 });
    const transactions = await sql`
      SELECT t.*, u.first_name || ' ' || u.last_name as performed_by_name
      FROM dental_inventory_transactions t
      LEFT JOIN dental_users u ON t.performed_by = u.id
      WHERE t.item_id = ${id} ORDER BY t.created_at DESC LIMIT 20
    `;
    return Response.json({ item: sanitizeInventoryItem(item[0], user), transactions });
  } catch (e) {
    console.error("Get inventory item error:", e);
    return Response.json({ error: "Failed to load inventory item" }, { status: 500 });
  }
}
