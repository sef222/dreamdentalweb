import fs from "node:fs";
import path from "node:path";

if (!process.env.DATABASE_URL) {
  try {
    const envPath = path.resolve(process.cwd(), ".env");
    const contents = fs.readFileSync(envPath, "utf8");
    for (const line of contents.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
      }
    }
  } catch (e) {}
}

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import sql from "../api/utils/sql.js";
import {
  createLabOrder,
  linkLabOrderToPlan,
  unlinkLabOrder,
  moveLabOrder,
  getEligibleOrdersForPlan,
  validateOrderUpdate,
  sanitizeLabOrderFinancials,
  LabOrderValidationError,
} from "../api/utils/lab-orders-data.js";
import {
  runLabOrderPlanLinkMigration,
  checkLabOrderPlanLinkEnabled,
} from "../api/utils/migration.js";

describe("Lab Order to Treatment Plan Linking - Phase 1 Integration Tests", () => {
  let patientAId;
  let patientBId;
  let planAId;
  let planACompletedId;
  let planACancelledId;
  let planBId;
  let procA1Id;
  let procA2Id;
  let procB1Id;
  let adminUser;
  let clinicalUser;
  let nonFinancialUser;
  let unauthorizedUser;

  beforeAll(async () => {
    // Ensure migration is executed
    await runLabOrderPlanLinkMigration();

    adminUser = {
      id: 1,
      role_name: "Administrator",
      permissions: ["view_labs", "edit_labs", "view_treatment_plans", "edit_treatment_plans", "view_financial"],
    };

    clinicalUser = {
      id: 2,
      role_name: "Dentist",
      permissions: ["view_labs", "edit_labs", "view_treatment_plans", "edit_treatment_plans"],
    };

    nonFinancialUser = {
      id: 3,
      role_name: "Receptionist",
      permissions: ["view_labs", "view_appointments"],
    };

    unauthorizedUser = {
      id: 4,
      role_name: "Guest",
      permissions: [],
    };

    // Create synthetic test fixture patients
    const ts = Date.now();
    const [pa] = await sql`
      INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
      VALUES ('SyntheticTest', 'PatientA', 'female', '1990-01-01', ${'SYN-A-' + ts})
      RETURNING id;
    `;
    patientAId = pa.id;

    const [pb] = await sql`
      INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
      VALUES ('SyntheticTest', 'PatientB', 'male', '1992-05-15', ${'SYN-B-' + ts})
      RETURNING id;
    `;
    patientBId = pb.id;

    // Create synthetic treatment plans
    const [pA] = await sql`
      INSERT INTO dental_treatment_plans (patient_id, title, status)
      VALUES (${patientAId}, 'Synthetic Plan A (Active)', 'draft')
      RETURNING id;
    `;
    planAId = pA.id;

    const [pAComp] = await sql`
      INSERT INTO dental_treatment_plans (patient_id, title, status)
      VALUES (${patientAId}, 'Synthetic Plan A (Completed)', 'completed')
      RETURNING id;
    `;
    planACompletedId = pAComp.id;

    const [pACanc] = await sql`
      INSERT INTO dental_treatment_plans (patient_id, title, status)
      VALUES (${patientAId}, 'Synthetic Plan A (Cancelled)', 'cancelled')
      RETURNING id;
    `;
    planACancelledId = pACanc.id;

    const [pB] = await sql`
      INSERT INTO dental_treatment_plans (patient_id, title, status)
      VALUES (${patientBId}, 'Synthetic Plan B (Active)', 'draft')
      RETURNING id;
    `;
    planBId = pB.id;

    // Create procedures for Plan A and Plan B
    const [prA1] = await sql`
      INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
      VALUES (${planAId}, 'Crown Tooth #14', 1200, 1, 1200)
      RETURNING id;
    `;
    procA1Id = prA1.id;

    const [prA2] = await sql`
      INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
      VALUES (${planAId}, 'Bridge Tooth #15-17', 2400, 1, 2400)
      RETURNING id;
    `;
    procA2Id = prA2.id;

    const [prB1] = await sql`
      INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
      VALUES (${planBId}, 'Denture Lower', 1800, 1, 1800)
      RETURNING id;
    `;
    procB1Id = prB1.id;
  });

  afterAll(async () => {
    // Teardown synthetic fixtures
    if (patientAId) {
      await sql`DELETE FROM dental_patients WHERE id = ${patientAId}`;
    }
    if (patientBId) {
      await sql`DELETE FROM dental_patients WHERE id = ${patientBId}`;
    }
  });

  // ─── 1. MIGRATION & AVAILABILITY ──────────────────────────────────────────
  describe("Migration & Schema Verification", () => {
    it("reports lab order plan linking feature as enabled", () => {
      expect(checkLabOrderPlanLinkEnabled()).toBe(true);
    });

    it("executes migration idempotently without errors", async () => {
      const res = await runLabOrderPlanLinkMigration();
      expect(res).toBe(true);
    });

    it("has composite foreign keys recorded on dental_lab_orders", async () => {
      const constraints = await sql`
        SELECT conname FROM pg_constraint
        WHERE conrelid = 'dental_lab_orders'::regclass
      `;
      const names = constraints.map((c) => c.conname);
      expect(names).toContain("fk_dental_lab_orders_plan_patient");
      expect(names).toContain("fk_dental_lab_orders_proc_plan");
    });
  });

  // ─── 2. RULE R10: STANDALONE ORDERS ──────────────────────────────────────
  describe("Rule R10: Standalone Lab Orders", () => {
    it("creates a standalone lab order without treatment plan or procedure", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Standalone Dental Lab",
          item_name: "Nightguard Standard",
          status: "sent",
          patient_fee: 500,
          cost: 150,
        },
        adminUser
      );

      expect(order.id).toBeDefined();
      expect(order.treatment_plan_id).toBeNull();
      expect(order.procedure_id).toBeNull();
      expect(order.patient_id).toBe(patientAId);
    });
  });

  // ─── 3. RULES R1, R2, R3: LINKING VALIDATION ─────────────────────────────
  describe("Rules R1, R2, R3: Core Linking Rules", () => {
    it("Rule R2: Rejects creating a lab order with procedure but no treatment plan (HTTP 400)", async () => {
      await expect(
        createLabOrder(
          {
            patient_id: patientAId,
            lab_name: "Lab Alpha",
            item_name: "Crown Single",
            procedure_id: procA1Id,
            // treatment_plan_id omitted!
          },
          adminUser
        )
      ).rejects.toThrow("Cannot link lab order to a procedure without a treatment plan");
    });

    it("Rule R2: Rejects linking procedure from a different treatment plan (HTTP 400)", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Alpha",
          item_name: "Crown Single",
        },
        adminUser
      );

      await expect(
        linkLabOrderToPlan(order.id, planAId, procB1Id, adminUser)
      ).rejects.toThrow(/does not belong to treatment plan/);
    });

    it("Rule R3: Rejects cross-patient linking (HTTP 400)", async () => {
      // Order belongs to Patient A, Plan belongs to Patient B
      const orderA = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Cross",
          item_name: "Cross Order",
        },
        adminUser
      );

      await expect(
        linkLabOrderToPlan(orderA.id, planBId, null, adminUser)
      ).rejects.toThrow(/does not match treatment plan patient/);
    });

    it("Raw SQL: Composite Foreign Key blocks cross-patient link at database level", async () => {
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, lab_name, item_name)
        VALUES (${patientAId}, 'Raw Lab', 'Raw Crown')
        RETURNING id;
      `;

      let dbError = null;
      try {
        // Attempting to link order of patientA to planB (patientB)
        await sql`
          UPDATE dental_lab_orders
          SET treatment_plan_id = ${planBId}
          WHERE id = ${order.id};
        `;
      } catch (err) {
        dbError = err.message;
      }

      expect(dbError).toContain("violates foreign key constraint");
    });

    it("Successfully links lab order to treatment plan and valid procedure", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Swiss Precision Lab",
          item_name: "Zirconia Crown #14",
        },
        adminUser
      );

      const res = await linkLabOrderToPlan(order.id, planAId, procA1Id, adminUser);
      expect(res.order.treatment_plan_id).toBe(planAId);
      expect(res.order.procedure_id).toBe(procA1Id);
      expect(res.unchanged).toBe(false);
    });
  });

  // ─── 4. RULE R4 & R5: STATUS & COST INDEPENDENCE ─────────────────────────
  describe("Rules R4 & R5: Status and Cost Independence", () => {
    it("Rule R4: Live status is independent; linking preserves original order status", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Beta",
          item_name: "Model Cast",
          status: "received",
        },
        adminUser
      );

      const res = await linkLabOrderToPlan(order.id, planAId, null, adminUser);
      expect(res.order.status).toBe("received");
    });

    it("Rule R5: Linking or unlinking does NOT alter treatment plan estimated cost", async () => {
      const [planBefore] = await sql`
        SELECT estimated_cost FROM dental_treatment_plans WHERE id = ${planAId}
      `;

      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Cost Test",
          item_name: "Cost Test Item",
          patient_fee: 9999,
          cost: 3333,
        },
        adminUser
      );

      await linkLabOrderToPlan(order.id, planAId, procA1Id, adminUser);

      const [planAfter] = await sql`
        SELECT estimated_cost FROM dental_treatment_plans WHERE id = ${planAId}
      `;

      expect(Number(planAfter.estimated_cost)).toBe(Number(planBefore.estimated_cost));
    });
  });

  // ─── 5. RULE R6: PATIENT CHANGE GUARD ────────────────────────────────────
  describe("Rule R6: Patient Change Guard", () => {
    it("Rejects changing patient_id on a linked order before unlinking (HTTP 400)", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Guard",
          item_name: "Guarded Item",
          treatment_plan_id: planAId,
        },
        adminUser
      );

      await expect(
        validateOrderUpdate(order.id, { patient_id: patientBId })
      ).rejects.toThrow(/Cannot change patient on a linked lab order/);
    });

    it("Allows changing patient_id after unlinking the order", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Guard 2",
          item_name: "Guarded Item 2",
          treatment_plan_id: planAId,
        },
        adminUser
      );

      // Unlink first
      await unlinkLabOrder(order.id, adminUser);

      // Validation should now pass
      const validated = await validateOrderUpdate(order.id, { patient_id: patientBId });
      expect(validated.id).toBe(order.id);
    });
  });

  // ─── 6. RULE R7: PLAN LIFECYCLE ──────────────────────────────────────────
  describe("Rule R7: Plan Lifecycle Guards", () => {
    it("Rejects linking to a cancelled treatment plan (HTTP 400)", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Cancelled",
          item_name: "Item Cancelled",
        },
        adminUser
      );

      await expect(
        linkLabOrderToPlan(order.id, planACancelledId, null, adminUser)
      ).rejects.toThrow(/Cannot link lab order to a cancelled treatment plan/);
    });

    it("Rejects linking to a completed plan without explicit confirmation (HTTP 400)", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Completed",
          item_name: "Item Completed",
        },
        adminUser
      );

      await expect(
        linkLabOrderToPlan(order.id, planACompletedId, null, adminUser)
      ).rejects.toThrow(/Treatment plan is already completed/);
    });

    it("Allows linking to a completed plan with explicit confirm_completed_plan: true", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Completed Confirmed",
          item_name: "Item Completed Confirmed",
        },
        adminUser
      );

      const res = await linkLabOrderToPlan(order.id, planACompletedId, null, adminUser, {
        confirm_completed_plan: true,
      });
      expect(res.order.treatment_plan_id).toBe(planACompletedId);
    });
  });

  // ─── 7. RULE R8: IDEMPOTENCY & CONCURRENCY ───────────────────────────────
  describe("Rule R8: Concurrency and Idempotency", () => {
    it("Linking an order already linked to the same plan/procedure is idempotent", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Idempotent",
          item_name: "Item Idempotent",
        },
        adminUser
      );

      await linkLabOrderToPlan(order.id, planAId, procA1Id, adminUser);
      const resSecond = await linkLabOrderToPlan(order.id, planAId, procA1Id, adminUser);

      expect(resSecond.unchanged).toBe(true);
      expect(resSecond.order.treatment_plan_id).toBe(planAId);
    });

    it("Rejects linking to a different plan without allow_move option (HTTP 409)", async () => {
      // Create a second plan for Patient A
      const [pA2] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${patientAId}, 'Synthetic Plan A2')
        RETURNING id;
      `;

      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Move Test",
          item_name: "Item Move Test",
          treatment_plan_id: planAId,
        },
        adminUser
      );

      await expect(
        linkLabOrderToPlan(order.id, pA2.id, null, adminUser, { allow_move: false })
      ).rejects.toThrow(/Use move action to transfer/);

      // Move action succeeds
      const moved = await moveLabOrder(order.id, pA2.id, null, adminUser);
      expect(moved.order.treatment_plan_id).toBe(pA2.id);

      await sql`DELETE FROM dental_treatment_plans WHERE id = ${pA2.id}`;
    });
  });

  // ─── 8. RULE R9: AUDIT AND CLINICAL HISTORY ──────────────────────────────
  describe("Rule R9: Audit and Treatment Plan History", () => {
    it("Records lab_order_linked and lab_order_unlinked in dental_treatment_plan_history", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab History Audit",
          item_name: "Veneer Porcelain",
        },
        adminUser
      );

      await linkLabOrderToPlan(order.id, planAId, procA1Id, adminUser);

      const linkHistory = await sql`
        SELECT * FROM dental_treatment_plan_history
        WHERE plan_id = ${planAId} AND change_type = 'lab_order_linked'
        ORDER BY created_at DESC
        LIMIT 1;
      `;
      expect(linkHistory.length).toBe(1);
      expect(linkHistory[0].details?.order_id).toBe(order.id);

      await unlinkLabOrder(order.id, adminUser);

      const unlinkHistory = await sql`
        SELECT * FROM dental_treatment_plan_history
        WHERE plan_id = ${planAId} AND change_type = 'lab_order_unlinked'
        ORDER BY created_at DESC
        LIMIT 1;
      `;
      expect(unlinkHistory.length).toBe(1);
      expect(unlinkHistory[0].details?.order_id).toBe(order.id);
    });
  });

  // ─── 9. ELIGIBLE ORDERS QUERY ────────────────────────────────────────────
  describe("Eligible Lab Orders Query", () => {
    it("returns only unlinked orders for the plan patient", async () => {
      const standalone = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Eligible Lab",
          item_name: "Unlinked Item",
        },
        adminUser
      );

      const eligible = await getEligibleOrdersForPlan(planAId, adminUser);
      const ids = eligible.map((o) => o.id);
      expect(ids).toContain(standalone.id);

      // Now link it to Plan A
      await linkLabOrderToPlan(standalone.id, planAId, null, adminUser);

      // Should no longer be eligible
      const eligibleAfter = await getEligibleOrdersForPlan(planAId, adminUser);
      const idsAfter = eligibleAfter.map((o) => o.id);
      expect(idsAfter).not.toContain(standalone.id);
    });
  });

  // ─── 10. FINANCIAL REDACTION & PERMISSION SANITIZATION ───────────────────
  describe("Financial Redaction & Permissions", () => {
    it("redacts cost and patient_fee when user lacks view_financial", () => {
      const rawOrder = {
        id: 999,
        item_name: "Crown",
        cost: 450,
        patient_fee: 1200,
      };

      const sanitized = sanitizeLabOrderFinancials(rawOrder, nonFinancialUser);
      expect(sanitized.cost).toBeUndefined();
      expect(sanitized.patient_fee).toBeUndefined();
      expect(sanitized.item_name).toBe("Crown");
    });

    it("preserves cost and patient_fee for Administrator or view_financial users", () => {
      const rawOrder = {
        id: 999,
        item_name: "Crown",
        cost: 450,
        patient_fee: 1200,
      };

      const sanitizedAdmin = sanitizeLabOrderFinancials(rawOrder, adminUser);
      expect(sanitizedAdmin.cost).toBe(450);
      expect(sanitizedAdmin.patient_fee).toBe(1200);
    });
  });

  // ─── 11. TRIGGER SYNC & PROCEDURE DELETION CASCADE ───────────────────────
  describe("Trigger Sync & Procedure Deletion", () => {
    it("trigger trg_dental_lab_order_sync automatically sets procedure_id = NULL when treatment_plan_id is set to NULL", async () => {
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, procedure_id, lab_name, item_name)
        VALUES (${patientAId}, ${planAId}, ${procA1Id}, 'Trigger Test Lab', 'Trigger Item')
        RETURNING *;
      `;
      expect(order.treatment_plan_id).toBe(planAId);
      expect(order.procedure_id).toBe(procA1Id);

      // Update treatment_plan_id to NULL
      const [updated] = await sql`
        UPDATE dental_lab_orders
        SET treatment_plan_id = NULL
        WHERE id = ${order.id}
        RETURNING *;
      `;

      expect(updated.treatment_plan_id).toBeNull();
      expect(updated.procedure_id).toBeNull();
    });

    it("deleting a procedure item detaches procedure_id on linked lab order via foreign key ON DELETE SET NULL", async () => {
      // Create dedicated procedure item to delete
      const [itemToDelete] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${planAId}, 'Procedure to Delete', 500, 1, 500)
        RETURNING id;
      `;

      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Lab Cascade Test",
          item_name: "Item Cascade Test",
          treatment_plan_id: planAId,
          procedure_id: itemToDelete.id,
        },
        adminUser
      );

      expect(order.procedure_id).toBe(itemToDelete.id);

      // Delete procedure item
      await sql`DELETE FROM dental_treatment_plan_items WHERE id = ${itemToDelete.id}`;

      // Fetch order
      const [orderAfter] = await sql`
        SELECT treatment_plan_id, procedure_id FROM dental_lab_orders WHERE id = ${order.id}
      `;

      // procedure_id must be null, but treatment_plan_id must stay intact on planAId!
      expect(orderAfter.procedure_id).toBeNull();
      expect(orderAfter.treatment_plan_id).toBe(planAId);
    });
  });
});
