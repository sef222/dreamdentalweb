import sql from "./sql.js";
import {
  expandProcedureSelections,
  normalizeProcedureCatalog,
  calculateProcedurePricing,
} from "../../../utils/pricing-engine.js";

let schemaEnsured = false;

export async function ensureBundleWorkflowSchema() {
  if (schemaEnsured) return;
  try {
    await sql`
      ALTER TABLE dental_procedure_bundles
        ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'percent',
        ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS ignore_order BOOLEAN NOT NULL DEFAULT false
    `;

    await sql`
      ALTER TABLE dental_procedure_bundle_items
        ADD COLUMN IF NOT EXISTS quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS is_required BOOLEAN NOT NULL DEFAULT true
    `;

    await sql`
      ALTER TABLE dental_appointment_procedures
        ADD COLUMN IF NOT EXISTS source_bundle_id INTEGER REFERENCES dental_procedure_bundles(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS source_bundle_name TEXT,
        ADD COLUMN IF NOT EXISTS bundle_instance_id TEXT,
        ADD COLUMN IF NOT EXISTS bundle_sort_order INTEGER,
        ADD COLUMN IF NOT EXISTS original_unit_price NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS discounted_unit_price NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT,
        ADD COLUMN IF NOT EXISTS manual_price_override BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
        ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
        ADD COLUMN IF NOT EXISTS is_invoiced BOOLEAN NOT NULL DEFAULT false
    `;

    await sql`
      ALTER TABLE dental_treatment_plan_items
        ADD COLUMN IF NOT EXISTS template_id INTEGER REFERENCES dental_procedure_templates(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS source_bundle_id INTEGER REFERENCES dental_procedure_bundles(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS source_bundle_name TEXT,
        ADD COLUMN IF NOT EXISTS bundle_instance_id TEXT,
        ADD COLUMN IF NOT EXISTS bundle_sort_order INTEGER,
        ADD COLUMN IF NOT EXISTS original_unit_price NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS discounted_unit_price NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT,
        ADD COLUMN IF NOT EXISTS manual_price_override BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
        ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
        ADD COLUMN IF NOT EXISTS is_invoiced BOOLEAN NOT NULL DEFAULT false
    `;

    await sql`
      ALTER TABLE dental_invoices
        ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
        ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
        ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT
    `;

    await sql`
      ALTER TABLE dental_invoice_items
        ADD COLUMN IF NOT EXISTS original_unit_price NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS discounted_unit_price NUMERIC(12,2),
        ADD COLUMN IF NOT EXISTS manual_price_override BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
        ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
        ADD COLUMN IF NOT EXISTS source_bundle_id INTEGER REFERENCES dental_procedure_bundles(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS source_bundle_name TEXT,
        ADD COLUMN IF NOT EXISTS bundle_instance_id TEXT,
        ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_bundle_instance
        ON dental_appointment_procedures (bundle_instance_id)
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_bundle_instance
        ON dental_treatment_plan_items (bundle_instance_id)
    `;

    await sql`
      CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_bundle_instance
        ON dental_invoice_items (invoice_id, bundle_instance_id)
    `;

    schemaEnsured = true;
  } catch (e) {
    console.error("Error ensuring bundle workflow schema:", e);
  }
}

export async function loadProcedureCatalog({ activeOnly = true } = {}) {
  await ensureBundleWorkflowSchema();

  const templates = activeOnly
    ? await sql`SELECT * FROM dental_procedure_templates WHERE is_active = true ORDER BY name ASC`
    : await sql`SELECT * FROM dental_procedure_templates ORDER BY name ASC`;

  const bundles = activeOnly
    ? await sql`SELECT * FROM dental_procedure_bundles WHERE is_active = true ORDER BY name ASC`
    : await sql`SELECT * FROM dental_procedure_bundles ORDER BY name ASC`;

  const pricing = await sql`SELECT * FROM dental_procedure_pricing ORDER BY pricing_type ASC, template_id ASC`;

  if (bundles.length > 0) {
    const bundleIds = bundles.map((bundle) => bundle.id);
    const items = await sql`
      SELECT bi.*, t.name as template_name, t.emoji as template_emoji, t.default_cost, t.estimated_duration_minutes
      FROM dental_procedure_bundle_items bi
      JOIN dental_procedure_templates t ON bi.template_id = t.id
      WHERE bi.bundle_id = ANY(${bundleIds})
      ORDER BY bi.bundle_id ASC, bi.sort_order ASC, bi.id ASC
    `;

    const byBundle = items.reduce((acc, item) => {
      if (!acc[item.bundle_id]) acc[item.bundle_id] = [];
      acc[item.bundle_id].push(item);
      return acc;
    }, {});

    bundles.forEach((bundle) => {
      bundle.items = byBundle[bundle.id] || [];
    });
  }

  return {
    templates,
    bundles,
    pricing,
    catalog: normalizeProcedureCatalog(templates, bundles, pricing),
  };
}

export async function expandProcedureInput(values = []) {
  const { catalog } = await loadProcedureCatalog();
  return expandProcedureSelections(values, catalog);
}

export async function calculateBundlePricing(items = [], discount = 0, discountType = "fixed", taxRate = 0, pricingRuleId = "") {
  const { bundles, catalog } = await loadProcedureCatalog();
  const calculated = calculateProcedurePricing({
    items,
    catalog,
    bundles,
    pricingRuleId,
    invoiceDiscount: discount,
    invoiceDiscountType: discountType,
    taxRate,
  });

  return {
    ...calculated,
    statuses: calculated.bundleStatuses,
  };
}
