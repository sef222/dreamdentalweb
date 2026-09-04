import { describe, it, expect } from 'vitest';
import {
  moneyNumber,
  normalizeProcedureCatalog,
  evaluateBundleIntegrity,
  evaluateBundleDiscounts,
  calculateProcedurePricing,
} from './pricing-engine';

describe('pricing-engine', () => {
  it('converts values to money numbers correctly', () => {
    expect(moneyNumber('12.34')).toBe(12.34);
    expect(moneyNumber(undefined)).toBe(0);
    expect(moneyNumber('invalid')).toBe(0);
  });

  it('evaluates bundle integrity correctly', () => {
    const bundle = {
      id: 'b1',
      items: [
        { template_id: 't1', quantity: 1, sort_order: 0, is_required: true },
        { template_id: 't2', quantity: 2, sort_order: 1, is_required: false },
      ],
      ignore_order: true,
    };

    const groupItems = [
      { template_id: 't2', quantity: 2, bundle_sort_order: 1, bundle_definition_required: false },
      { template_id: 't1', quantity: 1, bundle_sort_order: 0, bundle_definition_required: true },
    ];

    const integrity = evaluateBundleIntegrity(groupItems, bundle);
    expect(integrity.intact).toBe(true);
    expect(integrity.modified_reasons).toHaveLength(0);
  });

  it('calculates bundle discounts and procedure pricing', () => {
    const templates = [
      { id: 't1', name: 'Exam', default_cost: 100 },
      { id: 't2', name: 'Cleaning', default_cost: 150 },
    ];
    const bundles = [
      {
        id: 'b1',
        name: 'Preventative Care',
        discount_type: 'percent',
        discount_value: 20,
        items: [
          { template_id: 't1', quantity: 1, sort_order: 0, is_required: true },
          { template_id: 't2', quantity: 1, sort_order: 1, is_required: true },
        ],
      },
    ];

    const catalog = normalizeProcedureCatalog(templates, bundles, []);

    const items = [
      {
        template_id: 't1',
        procedure_name: 'Exam',
        cost: 100,
        unit_price: 100,
        quantity: 1,
        selected: true,
        source_bundle_id: 'b1',
        bundle_instance_id: 'inst_1',
        bundle_sort_order: 0,
        bundle_definition_quantity: 1,
        bundle_definition_required: true,
      },
      {
        template_id: 't2',
        procedure_name: 'Cleaning',
        cost: 150,
        unit_price: 150,
        quantity: 1,
        selected: true,
        source_bundle_id: 'b1',
        bundle_instance_id: 'inst_1',
        bundle_sort_order: 1,
        bundle_definition_quantity: 1,
        bundle_definition_required: true,
      },
    ];

    const result = calculateProcedurePricing({ items, catalog, bundles });
    expect(result.totals.subtotal).toBe(250);
    expect(result.totals.bundleDiscount).toBe(50); // 20% of 250 = 50
    expect(result.totals.total).toBe(200);
  });
});
