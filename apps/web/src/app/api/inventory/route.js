import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";
import { sanitizeInventoryItem } from "../utils/money-visibility.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_inventory");
  if (denied) return denied;

  const url = new URL(request.url);
  const search = url.searchParams.get("search") || "";
  const category_id = url.searchParams.get("category_id");
  const low_stock = url.searchParams.get("low_stock") === "true";

  let query = `
    SELECT i.*, c.name as category_name
    FROM dental_inventory_items i
    LEFT JOIN dental_inventory_categories c ON i.category_id = c.id
    WHERE i.is_active = true
  `;
  const values = [];
  let idx = 1;

  if (search) {
    query += ` AND (LOWER(i.name) LIKE LOWER($${idx}) OR i.sku LIKE $${idx} OR i.cabinet_label LIKE $${idx} OR i.location LIKE $${idx})`;
    values.push(`%${search}%`);
    idx++;
  }
  if (category_id) {
    query += ` AND i.category_id = $${idx++}`;
    values.push(category_id);
  }
  if (low_stock) {
    query += ` AND i.quantity <= i.min_quantity`;
  }

  const limitParam = url.searchParams.get("limit");
  const pageParam = url.searchParams.get("page");
  const limit = limitParam ? Math.min(200, Math.max(1, parseInt(limitParam, 10))) : (url.searchParams.get("all") === "true" ? null : 150);
  const page = pageParam ? Math.max(1, parseInt(pageParam, 10)) : 1;
  const offset = limit ? (page - 1) * limit : 0;

  query += " ORDER BY i.name ASC";
  if (limit) {
    query += ` LIMIT $${idx++} OFFSET $${idx++}`;
    values.push(limit, offset);
  }

  const items = await sql(query, values);
  const categories =
    await sql`SELECT * FROM dental_inventory_categories ORDER BY name`;
  const lowStockCount =
    await sql`SELECT COUNT(*) FROM dental_inventory_items WHERE is_active = true AND quantity <= min_quantity`;
  const expiringCount =
    await sql`SELECT COUNT(*) FROM dental_inventory_items WHERE is_active = true AND expiry_date IS NOT NULL AND expiry_date <= NOW() + INTERVAL '30 days'`;
  const totalCount =
    await sql`SELECT COUNT(*) FROM dental_inventory_items WHERE is_active = true`;

  return Response.json({
    items: items.map((it) => sanitizeInventoryItem(it, user)),
    categories,
    low_stock_count: parseInt(lowStockCount[0].count),
    expiring_count: parseInt(expiringCount[0].count),
    total_count: parseInt(totalCount[0].count),
  });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_inventory");
  if (denied) return denied;

  try {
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
    } = body;
    if (!name)
      return Response.json({ error: "Item name required" }, { status: 400 });

    const txResults = await sql.transaction(async (tx) => {
      const inserted = await tx`
        INSERT INTO dental_inventory_items (name, sku, category_id, description, quantity, current_stock, unit, min_quantity, max_quantity, unit_cost, selling_price, expiry_date, location, cabinet_label, supplier_name, supplier_contact, barcode)
        VALUES (${name}, ${sku || null}, ${category_id || null}, ${description || null}, ${quantity || 0}, ${quantity || 0}, ${unit || "unit"}, ${min_quantity || 0}, ${max_quantity || null}, ${unit_cost || 0}, ${selling_price || 0}, ${expiry_date || null}, ${location || null}, ${cabinet_label || null}, ${supplier_name || null}, ${supplier_contact || null}, ${barcode || null})
        RETURNING *
      `;

      if (quantity && parseFloat(quantity) > 0 && inserted[0]?.id) {
        await tx`
          INSERT INTO dental_inventory_transactions (item_id, transaction_type, quantity, quantity_before, quantity_after, notes, performed_by)
          VALUES (${inserted[0].id}, 'initial_stock', ${quantity}, 0, ${quantity}, 'Initial stock entry', ${user.id})
        `;
      }
      return inserted;
    });
    const item = Array.isArray(txResults) ? txResults : [];

    await logAudit(
      user.id,
      "CREATE_INVENTORY_ITEM",
      "inventory",
      item[0].id,
      null,
      item[0],
      request,
    );
    return Response.json({ item: item[0] }, { status: 201 });
  } catch (e) {
    console.error("Create inventory error:", e);
    return Response.json({ error: "Failed to create item" }, { status: 500 });
  }
}
