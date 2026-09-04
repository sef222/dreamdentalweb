import { describe, it, expect } from "vitest";
import {
  aggregateProcedureMaterials,
  calculateMaterialShortages,
  formatQuantityWithUnit,
} from "./material-check.js";

describe("material-check utility", () => {
  describe("formatQuantityWithUnit", () => {
    it("formats units correctly with singular and plural", () => {
      expect(formatQuantityWithUnit(1, "unit")).toBe("1 unit");
      expect(formatQuantityWithUnit(2, "unit")).toBe("2 units");
      expect(formatQuantityWithUnit(0, "unit")).toBe("0 units");
      expect(formatQuantityWithUnit(1.5, "unit")).toBe("1.5 units");
    });

    it("formats custom units properly", () => {
      expect(formatQuantityWithUnit(1, "syr")).toBe("1 syr");
      expect(formatQuantityWithUnit(2.5, "box")).toBe("2.5 box");
      expect(formatQuantityWithUnit(10, "pcs")).toBe("10 pcs");
    });
  });

  describe("aggregateProcedureMaterials", () => {
    it("scales material requirement with procedure quantity", () => {
      // Procedure 7 (Composite Filling) requires 2 units of Material 8 (Composite Resin)
      const materialsByTemplate = new Map([
        [
          7,
          [
            {
              inventory_item_id: 8,
              quantity_used: 2,
              item_name: "Composite Resin",
              unit: "unit",
            },
          ],
        ],
      ]);

      // 3 Composite Fillings
      const procedures = [
        { template_id: 7, procedure_name: "Composite Filling", quantity: 3 },
      ];

      const aggregated = aggregateProcedureMaterials(procedures, materialsByTemplate);
      expect(aggregated).toHaveLength(1);
      expect(aggregated[0].material_id).toBe(8);
      expect(aggregated[0].required_quantity).toBe(6); // 2 * 3 = 6
      expect(aggregated[0].procedures).toEqual(["Composite Filling"]);
    });

    it("aggregates same material across multiple different procedures", () => {
      // Procedure 1 uses 1.5 units of Gloves (id 1)
      // Procedure 2 uses 1 unit of Gloves (id 1)
      const materialsByTemplate = new Map([
        [
          1,
          [
            {
              inventory_item_id: 1,
              quantity_used: 1.5,
              item_name: "Examination Gloves",
              unit: "box",
            },
          ],
        ],
        [
          2,
          [
            {
              inventory_item_id: 1,
              quantity_used: 1,
              item_name: "Examination Gloves",
              unit: "box",
            },
          ],
        ],
      ]);

      const procedures = [
        { template_id: 1, procedure_name: "Routine Cleaning", quantity: 2 },
        { template_id: 2, procedure_name: "Deep Cleaning", quantity: 1 },
      ];

      const aggregated = aggregateProcedureMaterials(procedures, materialsByTemplate);
      expect(aggregated).toHaveLength(1);
      expect(aggregated[0].material_id).toBe(1);
      // (1.5 * 2) + (1 * 1) = 4
      expect(aggregated[0].required_quantity).toBe(4);
      expect(aggregated[0].procedures).toContain("Routine Cleaning");
      expect(aggregated[0].procedures).toContain("Deep Cleaning");
    });

    it("handles procedures without linked materials gracefully", () => {
      const materialsByTemplate = new Map();
      const procedures = [
        { template_id: 99, procedure_name: "Consultation", quantity: 1 },
      ];

      const aggregated = aggregateProcedureMaterials(procedures, materialsByTemplate);
      expect(aggregated).toHaveLength(0);
    });
  });

  describe("calculateMaterialShortages", () => {
    it("identifies shortage when in stock < required", () => {
      const requirements = [
        {
          material_id: 8,
          material_name: "Composite Resin",
          unit: "unit",
          required_quantity: 2,
          procedures: ["Composite Filling"],
        },
      ];

      const inventory = new Map([
        [
          8,
          {
            id: 8,
            name: "Composite Resin",
            quantity: 1,
            unit: "unit",
            is_active: true,
          },
        ],
      ]);

      const shortages = calculateMaterialShortages(requirements, inventory);
      expect(shortages).toHaveLength(1);
      expect(shortages[0]).toEqual({
        material_id: 8,
        material_name: "Composite Resin",
        unit: "unit",
        required_quantity: 2,
        available_quantity: 1,
        shortage_amount: 1,
        procedures: ["Composite Filling"],
      });
    });

    it("returns empty array when all materials are in stock", () => {
      const requirements = [
        {
          material_id: 8,
          material_name: "Composite Resin",
          unit: "unit",
          required_quantity: 2,
          procedures: ["Composite Filling"],
        },
      ];

      const inventory = new Map([
        [
          8,
          {
            id: 8,
            name: "Composite Resin",
            quantity: 5,
            unit: "unit",
            is_active: true,
          },
        ],
      ]);

      const shortages = calculateMaterialShortages(requirements, inventory);
      expect(shortages).toHaveLength(0);
    });

    it("treats inactive or missing inventory item as 0 available", () => {
      const requirements = [
        {
          material_id: 99,
          material_name: "Special Adhesive",
          unit: "btl",
          required_quantity: 1,
          procedures: ["Bonding"],
        },
      ];

      const inventory = new Map(); // Not in inventory
      const shortages = calculateMaterialShortages(requirements, inventory);
      expect(shortages).toHaveLength(1);
      expect(shortages[0].available_quantity).toBe(0);
      expect(shortages[0].shortage_amount).toBe(1);
    });

    it("handles decimal quantities accurately", () => {
      const requirements = [
        {
          material_id: 7,
          material_name: "Irrigation Solution",
          unit: "ml",
          required_quantity: 2.75,
          procedures: ["Root Canal"],
        },
      ];

      const inventory = new Map([
        [
          7,
          {
            id: 7,
            name: "Irrigation Solution",
            quantity: 1.25,
            unit: "ml",
            is_active: true,
          },
        ],
      ]);

      const shortages = calculateMaterialShortages(requirements, inventory);
      expect(shortages).toHaveLength(1);
      expect(shortages[0].required_quantity).toBe(2.75);
      expect(shortages[0].available_quantity).toBe(1.25);
      expect(shortages[0].shortage_amount).toBe(1.5);
    });
  });
});
