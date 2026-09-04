import sql from "../../utils/sql.js";
import { getAuthUser } from "../../utils/auth-helper.js";
import {
  aggregateProcedureMaterials,
  calculateMaterialShortages,
} from "../../../../utils/material-check.js";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

function procedureIdFromValue(value) {
  const raw = String(value || "");
  return raw.includes(":") ? raw.split(":")[1] : raw;
}

export async function POST(request) {
  const user = await getAuthUser(request);
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE_HEADERS });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { items = [], template_ids = [], template_id, treatment_plan_id } = body;

    const resolvedProcedures = [];

    // 1. If explicit items are provided
    if (Array.isArray(items) && items.length > 0) {
      for (const item of items) {
        if (!item || !item.template_id) continue;
        resolvedProcedures.push({
          template_id: Number(item.template_id),
          procedure_name: item.procedure_name || item.template_name || "",
          quantity: parseFloat(item.quantity) > 0 ? parseFloat(item.quantity) : 1,
        });
      }
    }
    // 2. Otherwise if template_ids are provided
    else if (Array.isArray(template_ids) && template_ids.length > 0) {
      for (const rawId of template_ids) {
        const str = String(rawId || "").trim();
        if (!str) continue;

        if (str.startsWith("bundle:")) {
          const bundleId = Number(str.slice(7));
          if (bundleId) {
            const bundleItems = await sql`
              SELECT bi.template_id, bi.quantity, t.name as template_name
              FROM dental_procedure_bundle_items bi
              JOIN dental_procedure_templates t ON bi.template_id = t.id
              WHERE bi.bundle_id = ${bundleId}
            `;
            for (const bi of bundleItems) {
              resolvedProcedures.push({
                template_id: Number(bi.template_id),
                procedure_name: bi.template_name || "",
                quantity: parseFloat(bi.quantity) > 0 ? parseFloat(bi.quantity) : 1,
              });
            }
          }
        } else {
          const tid = Number(procedureIdFromValue(str));
          if (tid) {
            resolvedProcedures.push({
              template_id: tid,
              procedure_name: "",
              quantity: 1,
            });
          }
        }
      }
    }
    // 3. Otherwise if single template_id is provided
    else if (template_id) {
      const tid = Number(procedureIdFromValue(template_id));
      if (tid) {
        resolvedProcedures.push({
          template_id: tid,
          procedure_name: "",
          quantity: 1,
        });
      }
    }
    // 4. Otherwise if treatment_plan_id is provided
    else if (treatment_plan_id) {
      const planItems = await sql`
        SELECT tpi.template_id, tpi.procedure_name
        FROM dental_treatment_plan_items tpi
        WHERE tpi.plan_id = ${treatment_plan_id} AND tpi.template_id IS NOT NULL
      `;
      for (const pi of planItems) {
        resolvedProcedures.push({
          template_id: Number(pi.template_id),
          procedure_name: pi.procedure_name || "",
          quantity: 1,
        });
      }
    }

    // If no procedures found, no material check required
    if (resolvedProcedures.length === 0) {
      return Response.json(
        { has_shortages: false, shortages: [] },
        { headers: NO_CACHE_HEADERS },
      );
    }

    const uniqueTemplateIds = [
      ...new Set(resolvedProcedures.map((p) => p.template_id)),
    ];

    // Query linked materials for these procedures (always fresh from database)
    const linkedMaterials = await sql`
      SELECT m.template_id, m.inventory_item_id, m.quantity_used,
             t.name as template_name, i.name as inventory_item_name, i.unit
      FROM dental_procedure_template_materials m
      JOIN dental_procedure_templates t ON m.template_id = t.id
      JOIN dental_inventory_items i ON m.inventory_item_id = i.id
      WHERE m.template_id = ANY(${uniqueTemplateIds})
    `;

    if (linkedMaterials.length === 0) {
      return Response.json(
        { has_shortages: false, shortages: [] },
        { headers: NO_CACHE_HEADERS },
      );
    }

    // Build template name lookup and materials-by-template map
    const materialsByTemplate = new Map();
    const templateNames = new Map();

    for (const row of linkedMaterials) {
      templateNames.set(row.template_id, row.template_name);
      const list = materialsByTemplate.get(row.template_id) || [];
      list.push({
        inventory_item_id: row.inventory_item_id,
        quantity_used: row.quantity_used,
        item_name: row.inventory_item_name,
        unit: row.unit,
      });
      materialsByTemplate.set(row.template_id, list);
    }

    // Backfill any missing procedure names in resolvedProcedures
    for (const proc of resolvedProcedures) {
      if (!proc.procedure_name && templateNames.has(proc.template_id)) {
        proc.procedure_name = templateNames.get(proc.template_id);
      }
    }

    // Aggregate requirements scaling by procedure quantity and merging common materials
    const requirements = aggregateProcedureMaterials(resolvedProcedures, materialsByTemplate);
    if (requirements.length === 0) {
      return Response.json(
        { has_shortages: false, shortages: [] },
        { headers: NO_CACHE_HEADERS },
      );
    }

    // Fetch current, live inventory stock from database for required items (NO caching)
    const neededItemIds = requirements.map((r) => r.material_id);
    const liveInventoryItems = await sql`
      SELECT id, name, quantity, unit, is_active
      FROM dental_inventory_items
      WHERE id = ANY(${neededItemIds})
    `;

    const inventoryByItemId = new Map(
      liveInventoryItems.map((item) => [item.id, item]),
    );

    // Compute any shortages
    const shortages = calculateMaterialShortages(requirements, inventoryByItemId);

    return Response.json(
      {
        has_shortages: shortages.length > 0,
        shortages,
      },
      { headers: NO_CACHE_HEADERS },
    );
  } catch (error) {
    console.error("Material check error:", error);
    return Response.json(
      { error: "Failed to check materials availability" },
      { status: 500, headers: NO_CACHE_HEADERS },
    );
  }
}
