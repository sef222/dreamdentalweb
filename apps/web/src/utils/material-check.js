/**
 * Utilities for procedure material requirements and real-time inventory checking.
 */

/**
 * Format a number cleanly (no unnecessary trailing zeros).
 */
export function formatQuantityNumber(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return "0";
  return Number.isInteger(num) ? num.toString() : parseFloat(num.toFixed(4)).toString();
}

/**
 * Format a quantity with its unit according to English conventions (e.g., "2 units", "1 unit", "1.5 syr").
 */
export function formatQuantityWithUnit(qty, unit = "unit") {
  const num = Number(qty);
  const formatted = formatQuantityNumber(num);
  const normalizedUnit = (unit || "unit").trim().toLowerCase();

  if (normalizedUnit === "unit" || normalizedUnit === "units") {
    return `${formatted} ${num === 1 ? "unit" : "units"}`;
  }
  return `${formatted} ${unit || "unit"}`;
}

/**
 * Aggregates required materials across an array of procedures.
 *
 * @param {Array<{ template_id: number|string, procedure_name?: string, quantity?: number }>} procedures
 * @param {Map<number|string, Array<{ inventory_item_id: number, quantity_used: number, item_name?: string, unit?: string }>>} materialsByTemplate
 * @returns {Array<{ material_id: number, material_name: string, unit: string, required_quantity: number, procedures: string[] }>}
 */
export function aggregateProcedureMaterials(procedures = [], materialsByTemplate = new Map()) {
  const requirements = new Map();

  for (const proc of procedures) {
    const templateId = Number(proc.template_id);
    if (!templateId) continue;

    const procQty = parseFloat(proc.quantity) > 0 ? parseFloat(proc.quantity) : 1;
    const procName = proc.procedure_name || `Procedure #${templateId}`;

    const mats = materialsByTemplate.get(templateId) || materialsByTemplate.get(String(templateId)) || [];

    for (const mat of mats) {
      const matId = Number(mat.inventory_item_id);
      if (!matId) continue;

      const qtyPerProc = parseFloat(mat.quantity_used) || 0;
      if (qtyPerProc <= 0) continue;

      const totalNeeded = Number((qtyPerProc * procQty).toFixed(4));

      if (!requirements.has(matId)) {
        requirements.set(matId, {
          material_id: matId,
          material_name: mat.item_name || mat.inventory_item_name || `Material #${matId}`,
          unit: mat.unit || "unit",
          required_quantity: 0,
          proceduresMap: new Map(), // procName -> quantity needed for that proc
        });
      }

      const req = requirements.get(matId);
      req.required_quantity = Number((req.required_quantity + totalNeeded).toFixed(4));

      const existingProcAmt = req.proceduresMap.get(procName) || 0;
      req.proceduresMap.set(procName, Number((existingProcAmt + totalNeeded).toFixed(4)));
    }
  }

  return Array.from(requirements.values()).map((req) => ({
    material_id: req.material_id,
    material_name: req.material_name,
    unit: req.unit,
    required_quantity: req.required_quantity,
    procedures: Array.from(req.proceduresMap.keys()),
  }));
}

/**
 * Compares required materials against current inventory.
 *
 * @param {Array<{ material_id: number, material_name?: string, unit?: string, required_quantity: number, procedures: string[] }>} requirements
 * @param {Map<number|string, { id: number, name: string, quantity: number|string, unit?: string, is_active?: boolean }>} inventoryByItemId
 * @returns {Array<{ material_id: number, material_name: string, unit: string, required_quantity: number, available_quantity: number, shortage_amount: number, procedures: string[] }>}
 */
export function calculateMaterialShortages(requirements = [], inventoryByItemId = new Map()) {
  const shortages = [];

  for (const req of requirements) {
    const matId = req.material_id;
    const item = inventoryByItemId.get(matId) || inventoryByItemId.get(String(matId));

    // If item is missing or inactive, available quantity is treated as 0
    const available = item && item.is_active !== false
      ? Math.max(0, parseFloat(item.quantity) || 0)
      : 0;

    const availableQuantity = Number(available.toFixed(4));
    const requiredQuantity = Number(req.required_quantity.toFixed(4));

    if (availableQuantity < requiredQuantity) {
      const shortageAmount = Number((requiredQuantity - availableQuantity).toFixed(4));
      shortages.push({
        material_id: matId,
        material_name: item?.name || req.material_name || `Material #${matId}`,
        unit: item?.unit || req.unit || "unit",
        required_quantity: requiredQuantity,
        available_quantity: availableQuantity,
        shortage_amount: shortageAmount,
        procedures: req.procedures || [],
      });
    }
  }

  return shortages;
}
