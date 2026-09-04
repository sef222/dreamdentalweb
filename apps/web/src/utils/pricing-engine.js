export function moneyNumber(value) {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function roundMoney(value) {
  return Number(moneyNumber(value).toFixed(2));
}

export function makeBundleInstanceId(bundleId) {
  const random =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `bundle-${bundleId}-${random}`;
}

export function normalizeProcedureCatalog(templates = [], bundles = [], pricing = []) {
  const templatesById = new Map(templates.map((template) => [String(template.id), template]));
  const bundlesById = new Map(bundles.map((bundle) => [String(bundle.id), bundle]));
  const pricesByTemplateAndRule = new Map();

  pricing.forEach((price) => {
    const key = `${price.template_id}:${price.pricing_type}`;
    pricesByTemplateAndRule.set(key, price);
  });

  return { templatesById, bundlesById, pricesByTemplateAndRule };
}

export function optionValueForProcedure(templateId) {
  return `procedure:${templateId}`;
}

export function optionValueForBundle(bundleId) {
  return `bundle:${bundleId}`;
}

export function procedureRowFromTemplate(template, extras = {}) {
  return {
    template_id: template.id,
    procedure_name: template.name,
    description: template.name,
    cost: moneyNumber(template.default_cost),
    unit_price: moneyNumber(template.default_cost),
    default_cost: moneyNumber(template.default_cost),
    estimated_duration_minutes: Number(template.estimated_duration_minutes || 0),
    quantity: 1,
    notes: "",
    selected: true,
    ...extras,
  };
}

export function expandProcedureSelections(selectionValues = [], catalog) {
  const { templatesById, bundlesById } = catalog;
  const rows = [];

  selectionValues.forEach((selection) => {
    const raw = String(selection);
    const [kind, id] = raw.includes(":") ? raw.split(":") : ["procedure", raw];

    if (kind === "bundle") {
      const bundle = bundlesById.get(String(id));
      if (!bundle) return;
      const bundleInstanceId = makeBundleInstanceId(bundle.id);

      (bundle.items || []).forEach((bundleItem, index) => {
        const template = templatesById.get(String(bundleItem.template_id));
        if (!template) return;
        const quantity = moneyNumber(bundleItem.quantity || 1) || 1;
        rows.push(procedureRowFromTemplate(template, {
          source_bundle_id: bundle.id,
          source_bundle_name: bundle.name,
          bundle_instance_id: bundleInstanceId,
          bundle_sort_order: moneyNumber(bundleItem.sort_order ?? index),
          bundle_definition_quantity: quantity,
          bundle_definition_required: bundleItem.is_required !== false,
          quantity,
        }));
      });
      return;
    }

    const template = templatesById.get(String(id));
    if (template) rows.push(procedureRowFromTemplate(template));
  });

  return rows;
}

export function applyPricingRuleToItems(items = [], catalog, pricingRuleId) {
  if (!pricingRuleId) {
    return items.map((item) => ({ ...item, pricing_rule_id: "", pricing_rule_name: "" }));
  }

  return items.map((item) => {
    const manualOverride = Boolean(item.manual_price_override || item.manual_override);
    if (manualOverride) {
      return {
        ...item,
        manual_price_override: true,
        manual_override: true,
        pricing_rule_id: pricingRuleId,
      };
    }

    const rulePrice = catalog.pricesByTemplateAndRule.get(`${item.template_id}:${pricingRuleId}`);
    const nextPrice = rulePrice ? moneyNumber(rulePrice.price) : moneyNumber(item.default_cost ?? item.unit_price ?? item.cost);
    return {
      ...item,
      unit_price: nextPrice,
      cost: nextPrice,
      pricing_rule_id: pricingRuleId,
      pricing_rule_name: rulePrice?.label || pricingRuleId,
    };
  });
}

const bundleDiscountStrategies = {
  fixed: (bundle) => moneyNumber(bundle.discount_amount ?? bundle.discount_value),
  percent: (bundle, subtotal) => subtotal * (moneyNumber(bundle.discount_percent ?? bundle.discount_value) / 100),
  percentage: (bundle, subtotal) => subtotal * (moneyNumber(bundle.discount_percent ?? bundle.discount_value) / 100),
};

export function normalizeDiscountType(type) {
  return type === "percentage" ? "percent" : type || "percent";
}

export function getBundleDiscount(bundle, subtotal) {
  const discountType = normalizeDiscountType(
    bundle.discount_type || (moneyNumber(bundle.discount_amount) > 0 ? "fixed" : "percent"),
  );
  const strategy = bundleDiscountStrategies[discountType] || (() => 0);
  const discountValue = strategy(bundle, subtotal);
  return roundMoney(Math.min(Math.max(discountValue, 0), subtotal));
}

function expectedBundleItems(bundle) {
  return (bundle.items || []).map((item, index) => ({
    template_id: String(item.template_id),
    quantity: moneyNumber(item.quantity || 1),
    sort_order: moneyNumber(item.sort_order ?? index),
    is_required: item.is_required !== false,
  }));
}

function actualBundleItems(groupItems) {
  return groupItems.map((item, index) => ({
    ...item,
    template_id: String(item.template_id),
    quantity: moneyNumber(item.quantity || 1),
    bundle_sort_order: moneyNumber(item.bundle_sort_order ?? index),
    bundle_definition_required: item.bundle_definition_required !== false,
  }));
}

function itemSignature(item, includeOrder) {
  const base = `${item.template_id}:${item.quantity}:${item.is_required ?? item.bundle_definition_required}`;
  return includeOrder ? `${item.sort_order ?? item.bundle_sort_order}:${base}` : base;
}

/**
 * Helper to sort items by pre-computing signature strings once per item.
 * Avoids repeated string concatenations during comparator callbacks in Array.prototype.sort().
 */
function sortItemsBySignature(items) {
  const keyed = items.map((item) => ({ item, sig: itemSignature(item, false) }));
  keyed.sort((a, b) => a.sig.localeCompare(b.sig));
  return keyed.map((entry) => entry.item);
}

export function evaluateBundleIntegrity(groupItems = [], bundle) {
  const expected = expectedBundleItems(bundle);
  const actual = actualBundleItems(groupItems);
  const checkOrder = !bundle.ignore_order;
  const modifiedReasons = [];

  if (expected.length !== actual.length) modifiedReasons.push("procedure_count_changed");

  const expectedRequired = expected.filter((item) => item.is_required);
  const actualRequired = actual.filter((item) => item.bundle_definition_required);
  if (expectedRequired.length !== actualRequired.length) {
    modifiedReasons.push("required_procedure_count_changed");
  }

  const expectedCompare = checkOrder ? expected : sortItemsBySignature(expected);
  const actualCompare = checkOrder ? actual : sortItemsBySignature(actual);

  const max = Math.max(expectedCompare.length, actualCompare.length);
  for (let index = 0; index < max; index++) {
    const exp = expectedCompare[index];
    const act = actualCompare[index];
    if (!exp || !act) continue;

    if (String(act.template_id) !== String(exp.template_id)) {
      modifiedReasons.push(checkOrder ? "procedure_or_order_changed" : "procedure_changed");
    }
    if (moneyNumber(act.quantity) !== moneyNumber(exp.quantity)) {
      modifiedReasons.push("quantity_changed");
    }
    if (Boolean(act.bundle_definition_required) !== Boolean(exp.is_required)) {
      modifiedReasons.push("required_status_changed");
    }
    if (checkOrder && moneyNumber(act.bundle_sort_order) !== moneyNumber(exp.sort_order)) {
      modifiedReasons.push("order_changed");
    }
  }

  for (const required of expectedRequired) {
    const match = actual.find(
      (item) =>
        String(item.template_id) === String(required.template_id) &&
        moneyNumber(item.quantity) === moneyNumber(required.quantity) &&
        item.bundle_definition_required !== false,
    );
    if (!match) modifiedReasons.push("required_quantity_changed");
  }

  return {
    intact: modifiedReasons.length === 0,
    modified_reasons: [...new Set(modifiedReasons)],
  };
}

export function evaluateBundleDiscounts(items = [], bundles = []) {
  const bundlesById = new Map(bundles.map((bundle) => [String(bundle.id), bundle]));
  const groups = new Map();

  items.forEach((item, index) => {
    if (!item.bundle_instance_id || !item.source_bundle_id || item.selected === false) return;
    if (!groups.has(item.bundle_instance_id)) groups.set(item.bundle_instance_id, []);
    groups.get(item.bundle_instance_id).push({ ...item, index });
  });

  const statuses = [];
  const discountsByIndex = new Map();

  groups.forEach((groupItems, instanceId) => {
    const first = groupItems[0];
    const bundle = bundlesById.get(String(first.source_bundle_id));
    if (!bundle) return;

    const orderedItems = [...groupItems].sort(
      (a, b) => Number(a.bundle_sort_order ?? a.index) - Number(b.bundle_sort_order ?? b.index),
    );
    const integrity = evaluateBundleIntegrity(orderedItems, bundle);
    const subtotal = orderedItems.reduce(
      (sum, item) => sum + moneyNumber(item.quantity || 1) * moneyNumber(item.unit_price ?? item.cost),
      0,
    );
    const discountAmount = integrity.intact ? getBundleDiscount(bundle, subtotal) : 0;
    const discountType = normalizeDiscountType(bundle.discount_type || "percent");

    if (discountAmount > 0 && subtotal > 0) {
      let allocated = 0;
      orderedItems.forEach((item, index) => {
        const lineTotal = moneyNumber(item.quantity || 1) * moneyNumber(item.unit_price ?? item.cost);
        const discount =
          index === orderedItems.length - 1
            ? roundMoney(discountAmount - allocated)
            : roundMoney((lineTotal / subtotal) * discountAmount);
        allocated += discount;
        discountsByIndex.set(item.index, discount);
      });
    }

    statuses.push({
      bundle_instance_id: instanceId,
      source_bundle_id: first.source_bundle_id,
      source_bundle_name: first.source_bundle_name || bundle.name,
      intact: integrity.intact,
      status: integrity.intact ? "Intact" : "Modified",
      modified_reasons: integrity.modified_reasons,
      discount_type: discountType,
      discount_amount: discountAmount,
      bundle_discount_amount: discountAmount,
      bundle_discount_type: discountType,
      bundle_total_value: roundMoney(subtotal),
      message: integrity.intact && discountAmount > 0 ? "Bundle Discount Applied" : "Bundle Modified - Package Discount Removed",
    });
  });

  const nextItems = items.map((item, index) => {
    const bundle_discount_amount = discountsByIndex.get(index) || 0;
    const original_unit_price = moneyNumber(item.unit_price ?? item.cost);
    const qty = moneyNumber(item.quantity || 1);
    const lineTotal = qty * original_unit_price;
    const discountedLineTotal = Math.max(lineTotal - bundle_discount_amount, 0);
    const discounted_unit_price = qty > 0 ? roundMoney(discountedLineTotal / qty) : original_unit_price;
    const status = item.bundle_instance_id
      ? statuses.find((entry) => entry.bundle_instance_id === item.bundle_instance_id)
      : null;

    return {
      ...item,
      original_unit_price,
      discounted_unit_price,
      bundle_discount_amount,
      bundle_discount_type: status?.bundle_discount_type || item.bundle_discount_type || null,
    };
  });

  return { items: nextItems, statuses };
}

export function applyManualOverrides(items = []) {
  return items.map((item) => {
    const manualOverride = Boolean(item.manual_price_override || item.manual_override);
    if (!manualOverride) return item;

    const overridePrice = moneyNumber(item.manual_unit_price ?? item.unit_price ?? item.cost);
    return {
      ...item,
      unit_price: overridePrice,
      cost: overridePrice,
      discounted_unit_price: overridePrice,
      manual_price_override: true,
      manual_override: true,
    };
  });
}

export function calculateInvoiceTotals(items = [], discount = 0, discountType = "fixed", taxRate = 0) {
  const selected = items.filter((item) => item.selected !== false);
  const subtotal = selected.reduce(
    (sum, item) => sum + moneyNumber(item.quantity || 1) * moneyNumber(item.unit_price),
    0,
  );
  const bundleDiscount = selected.reduce((sum, item) => sum + moneyNumber(item.bundle_discount_amount), 0);
  const manualDiscount =
    discountType === "percent" ? subtotal * (moneyNumber(discount) / 100) : moneyNumber(discount);
  const taxable = Math.max(subtotal - bundleDiscount - manualDiscount, 0);
  const taxAmount = taxable * (moneyNumber(taxRate) / 100);

  return {
    subtotal: roundMoney(subtotal),
    bundleDiscount: roundMoney(bundleDiscount),
    manualDiscount: roundMoney(manualDiscount),
    taxAmount: roundMoney(taxAmount),
    total: roundMoney(taxable + taxAmount),
  };
}

export function calculateProcedurePricing({
  items = [],
  catalog = normalizeProcedureCatalog(),
  bundles = [],
  pricingRuleId = "",
  invoiceDiscount = 0,
  invoiceDiscountType = "fixed",
  taxRate = 0,
} = {}) {
  const pricedItems = applyPricingRuleToItems(items, catalog, pricingRuleId);
  const bundled = evaluateBundleDiscounts(pricedItems, bundles);
  const overrideItems = applyManualOverrides(bundled.items);
  const totals = calculateInvoiceTotals(overrideItems, invoiceDiscount, invoiceDiscountType, taxRate);

  return {
    items: overrideItems,
    bundleStatuses: bundled.statuses,
    statuses: bundled.statuses,
    totals,
    audit: {
      calculation_version: "bundle-pricing-v2",
      pipeline: [
        "expand_bundles",
        "apply_pricing_rule",
        "apply_bundle_discount",
        "apply_manual_price_overrides",
        "apply_invoice_discount",
        "apply_taxes",
        "calculate_totals",
      ],
    },
  };
}
