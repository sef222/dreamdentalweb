import { describe, it, expect, beforeAll, afterAll } from "vitest";

const testDbUrl = process.env.TEST_DATABASE_URL;
const isDbTestEnabled = Boolean(testDbUrl && testDbUrl.trim());

if (!isDbTestEnabled) {
  describe("Real Database Integration Tests (TEST_DATABASE_URL)", () => {
    it("is skipped when TEST_DATABASE_URL is not set", () => {
      console.log(
        "\n[NOTICE] lab-order-plan-link.db.test.js skipped: TEST_DATABASE_URL environment variable is not set.\n" +
        "To run real-database tests on an isolated Neon branch:\n" +
        "  1. In Neon Console or CLI: neon branches create --name test-lab-link\n" +
        "  2. In your terminal (do not edit .env):\n" +
        "     $env:TEST_DATABASE_URL=\"postgresql://...\"\n" +
        "  3. Run: bun x vitest run src/app/labs/lab-order-plan-link.db.test.js\n"
      );
      expect(true).toBe(true);
    });
  });
} else {
  describe("Real Database Integration Tests (Isolated Neon Branch)", () => {
    let neon;
    let sql;
    const testPrefix = "DBTEST_" + Date.now();

    beforeAll(async () => {
      const serverless = await import("@neondatabase/serverless");
      neon = serverless.neon;
      sql = neon(testDbUrl);
    });

    it("Case 1: migration applies twice idempotently on real database", async () => {
      // Import migration logic using target database URL
      const { runLabOrderPlanLinkMigration } = await import("../api/utils/migration.js");
      const firstRun = await runLabOrderPlanLinkMigration();
      expect(firstRun).toBe(true);

      const secondRun = await runLabOrderPlanLinkMigration();
      expect(secondRun).toBe(true);

      const migrations = await sql`
        SELECT version FROM dental_schema_migrations
        WHERE version = '20261013_lab_order_plan_link_v3'
      `;
      expect(migrations).toHaveLength(1);
    });

    it("Case 2: composite FK rejection via raw SQL - cross-patient link", async () => {
      const [pat1] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('DbTest', 'Pat1', 'female', '1988-01-01', ${testPrefix + '_P1'})
        RETURNING id;
      `;
      const [pat2] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('DbTest', 'Pat2', 'male', '1989-02-02', ${testPrefix + '_P2'})
        RETURNING id;
      `;

      const [plan2] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat2.id}, 'Plan for Pat 2')
        RETURNING id;
      `;

      // Attempt raw SQL insert linking patient 1's order to patient 2's plan
      await expect(
        sql`
          INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, lab_name, item_name)
          VALUES (${pat1.id}, ${plan2.id}, 'Raw SQL Lab', 'Cross Patient Item')
        `
      ).rejects.toThrow();

      // Clean up
      await sql`DELETE FROM dental_treatment_plans WHERE id = ${plan2.id}`;
      await sql`DELETE FROM dental_patients WHERE id IN (${pat1.id}, ${pat2.id})`;
    });

    it("Case 3: composite FK rejection via raw SQL - procedure from another plan", async () => {
      const [pat] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('DbTest', 'ProcFkPat', 'female', '1991-03-03', ${testPrefix + '_P3'})
        RETURNING id;
      `;
      const [planA] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat.id}, 'Plan A')
        RETURNING id;
      `;
      const [planB] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat.id}, 'Plan B')
        RETURNING id;
      `;

      const [itemA] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${planA.id}, 'Procedure On Plan A', 200, 1, 200)
        RETURNING id;
      `;

      // Attempt to link order to Plan B but referencing procedure from Plan A
      await expect(
        sql`
          INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, procedure_id, lab_name, item_name)
          VALUES (${pat.id}, ${planB.id}, ${itemA.id}, 'Proc Fk Lab', 'Mismatched Item')
        `
      ).rejects.toThrow();

      // Clean up
      await sql`DELETE FROM dental_treatment_plan_items WHERE id = ${itemA.id}`;
      await sql`DELETE FROM dental_treatment_plans WHERE id IN (${planA.id}, ${planB.id})`;
      await sql`DELETE FROM dental_patients WHERE id = ${pat.id}`;
    });

    it("Case 4: patient delete cascade deletes linked plans, items, and orders", async () => {
      const [pat] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('Cascade', 'Patient', 'male', '1985-04-04', ${testPrefix + '_P4'})
        RETURNING id;
      `;
      const [plan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat.id}, 'Cascade Plan')
        RETURNING id;
      `;
      const [item] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${plan.id}, 'Cascade Item', 150, 1, 150)
        RETURNING id;
      `;
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, procedure_id, lab_name, item_name)
        VALUES (${pat.id}, ${plan.id}, ${item.id}, 'Cascade Lab', 'Cascade Crown')
        RETURNING id;
      `;

      // Delete patient
      await sql`DELETE FROM dental_patients WHERE id = ${pat.id}`;

      // Verify cascading
      const plansAfter = await sql`SELECT id FROM dental_treatment_plans WHERE id = ${plan.id}`;
      const itemsAfter = await sql`SELECT id FROM dental_treatment_plan_items WHERE id = ${item.id}`;
      const ordersAfter = await sql`SELECT id FROM dental_lab_orders WHERE id = ${order.id}`;

      expect(plansAfter).toHaveLength(0);
      expect(itemsAfter).toHaveLength(0);
      expect(ordersAfter).toHaveLength(0);
    });

    it("Case 5: plan hard delete with linked orders sets treatment_plan_id to NULL", async () => {
      const [pat] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('PlanDelete', 'Patient', 'female', '1987-05-05', ${testPrefix + '_P5'})
        RETURNING id;
      `;
      const [plan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat.id}, 'Plan To Hard Delete')
        RETURNING id;
      `;
      const [item] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${plan.id}, 'Plan Item', 100, 1, 100)
        RETURNING id;
      `;
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, procedure_id, lab_name, item_name)
        VALUES (${pat.id}, ${plan.id}, ${item.id}, 'Plan Delete Lab', 'Order To Retain')
        RETURNING id;
      `;

      // Hard delete treatment plan
      await sql`DELETE FROM dental_treatment_plans WHERE id = ${plan.id}`;

      // Lab order should survive with treatment_plan_id = NULL and procedure_id = NULL
      const [orderAfter] = await sql`SELECT * FROM dental_lab_orders WHERE id = ${order.id}`;
      expect(orderAfter).toBeDefined();
      expect(orderAfter.treatment_plan_id).toBeNull();
      expect(orderAfter.procedure_id).toBeNull();

      // Clean up
      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
      await sql`DELETE FROM dental_patients WHERE id = ${pat.id}`;
    });

    it("Case 6: item delete detaches procedure_id while leaving treatment_plan_id intact", async () => {
      const [pat] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('ItemDelete', 'Patient', 'male', '1993-06-06', ${testPrefix + '_P6'})
        RETURNING id;
      `;
      const [plan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat.id}, 'Plan Retaining Order')
        RETURNING id;
      `;
      const [item] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${plan.id}, 'Item To Delete', 350, 1, 350)
        RETURNING id;
      `;
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, procedure_id, lab_name, item_name)
        VALUES (${pat.id}, ${plan.id}, ${item.id}, 'Item Delete Lab', 'Retained Order')
        RETURNING id;
      `;

      // Delete procedure item
      await sql`DELETE FROM dental_treatment_plan_items WHERE id = ${item.id}`;

      const [orderAfter] = await sql`SELECT * FROM dental_lab_orders WHERE id = ${order.id}`;
      expect(orderAfter.procedure_id).toBeNull();
      expect(orderAfter.treatment_plan_id).toBe(plan.id);

      // Clean up
      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
      await sql`DELETE FROM dental_treatment_plans WHERE id = ${plan.id}`;
      await sql`DELETE FROM dental_patients WHERE id = ${pat.id}`;
    });

    it("Case 7: updating treatment_plans.patient_id is blocked by foreign key when linked orders exist", async () => {
      const [patA] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('PatUpdate', 'A', 'female', '1994-07-07', ${testPrefix + '_P7A'})
        RETURNING id;
      `;
      const [patB] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('PatUpdate', 'B', 'male', '1995-08-08', ${testPrefix + '_P7B'})
        RETURNING id;
      `;
      const [plan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${patA.id}, 'Plan for Update Test')
        RETURNING id;
      `;
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, lab_name, item_name)
        VALUES (${patA.id}, ${plan.id}, 'Lock Lab', 'Locked Order')
        RETURNING id;
      `;

      // Attempting to update patient_id on treatment plan while linked orders exist is blocked by FK
      await expect(
        sql`UPDATE dental_treatment_plans SET patient_id = ${patB.id} WHERE id = ${plan.id}`
      ).rejects.toThrow();

      // Clean up
      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
      await sql`DELETE FROM dental_treatment_plans WHERE id = ${plan.id}`;
      await sql`DELETE FROM dental_patients WHERE id IN (${patA.id}, ${patB.id})`;
    });

    it("Case 8: trigger trg_dental_lab_order_sync auto-nulls procedure_id when treatment_plan_id is null", async () => {
      const [pat] = await sql`
        INSERT INTO dental_patients (first_name, last_name, gender, date_of_birth, file_number)
        VALUES ('Trigger', 'Patient', 'female', '1996-09-09', ${testPrefix + '_P8'})
        RETURNING id;
      `;
      const [plan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title)
        VALUES (${pat.id}, 'Trigger Plan')
        RETURNING id;
      `;
      const [item] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${plan.id}, 'Trigger Item', 250, 1, 250)
        RETURNING id;
      `;
      const [order] = await sql`
        INSERT INTO dental_lab_orders (patient_id, treatment_plan_id, procedure_id, lab_name, item_name)
        VALUES (${pat.id}, ${plan.id}, ${item.id}, 'Trigger Sync Lab', 'Trigger Sync Order')
        RETURNING id;
      `;

      // Update treatment_plan_id to NULL
      const [updated] = await sql`
        UPDATE dental_lab_orders SET treatment_plan_id = NULL WHERE id = ${order.id} RETURNING *
      `;
      expect(updated.treatment_plan_id).toBeNull();
      expect(updated.procedure_id).toBeNull();

      // Clean up
      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
      await sql`DELETE FROM dental_treatment_plan_items WHERE id = ${item.id}`;
      await sql`DELETE FROM dental_treatment_plans WHERE id = ${plan.id}`;
      await sql`DELETE FROM dental_patients WHERE id = ${pat.id}`;
    });
  });
}
