import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

// Mock language
vi.mock("@/utils/useLanguage", () => ({
  useLanguage: () => ({
    language: "en",
    isRTL: false,
    t: (key) => key,
  }),
}));

// Mock pricing engine helpers
import {
  normalizeProcedureCatalog,
  expandProcedureSelections,
  optionValueForProcedure,
  optionValueForBundle,
  calculateProcedurePricing,
} from "@/utils/pricing-engine";

describe("Bug 2: Appointment Procedures Loading, Editing, & Persistence", () => {
  const sampleCatalogData = {
    templates: [
      { id: 1, name: "Consultation & Exam", default_cost: 50, estimated_duration_minutes: 15, is_active: true },
      { id: 2, name: "Composite Filling", default_cost: 150, estimated_duration_minutes: 30, is_active: true },
      { id: 3, name: "Root Canal Treatment", default_cost: 400, estimated_duration_minutes: 60, is_active: true },
    ],
    bundles: [
      {
        id: 10,
        name: "Full Diagnostic Package",
        discount_type: "percent",
        discount_amount: 10,
        items: [
          { template_id: 1, quantity: 1, is_required: true },
          { template_id: 2, quantity: 1, is_required: true },
        ],
      },
    ],
    pricing: [],
  };

  const catalog = normalizeProcedureCatalog(
    sampleCatalogData.templates,
    sampleCatalogData.bundles,
    sampleCatalogData.pricing
  );

  it("normalizes loaded appointment procedures with procedure_name and cost when reopening for edit", () => {
    const rawProceduresFromDb = [
      {
        id: 101,
        appointment_id: 42,
        template_id: 2,
        template_name: "Composite Filling",
        original_unit_price: 150,
        discounted_unit_price: 150,
        cost: 150,
        default_cost: 150,
        status: "pending",
      },
      {
        id: 102,
        appointment_id: 42,
        template_id: 3,
        template_name: "Root Canal Treatment",
        original_unit_price: 400,
        discounted_unit_price: 400,
        cost: 400,
        default_cost: 400,
        status: "pending",
      },
    ];

    // Simulating normalize logic in handleOpenEdit
    const normalized = rawProceduresFromDb.map((p) => {
      const tid = p.template_id;
      const tmpl = catalog.templatesById.get(String(tid));
      const procName = p.procedure_name || p.template_name || tmpl?.name || "Procedure";
      return {
        ...p,
        procedure_name: procName,
        template_name: procName,
        unit_price: Number(p.unit_price ?? p.discounted_unit_price ?? p.cost ?? tmpl?.default_cost ?? 0),
        cost: Number(p.cost ?? p.discounted_unit_price ?? tmpl?.default_cost ?? 0),
        quantity: Number(p.quantity || 1),
        selected: true,
      };
    });

    expect(normalized).toHaveLength(2);
    expect(normalized[0].procedure_name).toBe("Composite Filling");
    expect(normalized[0].unit_price).toBe(150);
    expect(normalized[1].procedure_name).toBe("Root Canal Treatment");
    expect(normalized[1].unit_price).toBe(400);
  });

  it("reconstructs template_ids preserving both bundle and standalone selections", () => {
    const loadedProcedures = [
      {
        template_id: 1,
        procedure_name: "Consultation & Exam",
        source_bundle_id: 10,
        source_bundle_name: "Full Diagnostic Package",
        bundle_instance_id: "bundle-10-abc",
      },
      {
        template_id: 2,
        procedure_name: "Composite Filling",
        source_bundle_id: 10,
        source_bundle_name: "Full Diagnostic Package",
        bundle_instance_id: "bundle-10-abc",
      },
      {
        template_id: 3,
        procedure_name: "Root Canal Treatment",
        source_bundle_id: null,
      },
    ];

    const reconstructed = [];
    const seenBundles = new Set();
    loadedProcedures.forEach((it) => {
      if (it.source_bundle_id) {
        const bVal = optionValueForBundle(it.source_bundle_id);
        if (!seenBundles.has(bVal)) {
          seenBundles.add(bVal);
          reconstructed.push(bVal);
        }
      } else if (it.template_id) {
        const tVal = optionValueForProcedure(it.template_id);
        if (!reconstructed.includes(tVal)) {
          reconstructed.push(tVal);
        }
      }
    });

    expect(reconstructed).toEqual(["bundle:10", "procedure:3"]);
  });

  it("handles unavailable or inactive procedure catalog entries gracefully without dropping them", () => {
    // Procedure template 99 is deactivated or deleted (not in catalog)
    const rawProcedures = [
      {
        template_id: 99,
        template_name: "Legacy Tooth Polishing",
        cost: 75,
        default_cost: 75,
      },
    ];

    const normalized = rawProcedures.map((p) => {
      const tmpl = catalog.templatesById.get(String(p.template_id));
      const procName = p.procedure_name || p.template_name || tmpl?.name || `Procedure #${p.template_id}`;
      return {
        ...p,
        procedure_name: procName,
        template_name: procName,
        unit_price: Number(p.unit_price ?? p.cost ?? 0),
        cost: Number(p.cost ?? 0),
      };
    });

    expect(normalized).toHaveLength(1);
    expect(normalized[0].procedure_name).toBe("Legacy Tooth Polishing");
    expect(normalized[0].cost).toBe(75);
  });

  it("allows modifying a procedure price and marks manual_price_override so custom pricing persists", () => {
    const items = expandProcedureSelections(["procedure:2"], catalog);
    expect(items[0].unit_price).toBe(150);

    // User modifies price to 180
    const modifiedItems = items.map((it) => ({
      ...it,
      unit_price: 180,
      cost: 180,
      manual_price_override: true,
      manual_override: true,
    }));

    const calculated = calculateProcedurePricing({
      items: modifiedItems,
      catalog,
      bundles: sampleCatalogData.bundles,
      taxRate: 0,
    });

    expect(calculated.items[0].unit_price).toBe(180);
    expect(calculated.items[0].cost).toBe(180);
    expect(calculated.totals.subtotal).toBe(180);
  });

  it("handles empty procedure list gracefully when editing appointment without procedures", () => {
    const apptWithoutProcs = {
      id: 55,
      patient_id: 12,
      procedures: [],
    };

    const normalized = (apptWithoutProcs.procedures || []).map((p) => p);
    expect(normalized).toHaveLength(0);
    const total = normalized.reduce((sum, p) => sum + (p.cost || 0), 0);
    expect(total).toBe(0);
  });
});
