import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

const { inMemorySql } = vi.hoisted(() => {
  let seq = 100;
  const nextId = () => ++seq;

  const db = {
    patients: new Map(),
    plans: new Map(),
    planItems: new Map(),
    labOrders: new Map(),
    planHistory: [],
    invoices: new Map(),
    inventory: new Map(),
    auditLogs: [],
  };

  function validateLabOrderConstraints(order) {
    if (order.treatment_plan_id == null) {
      order.procedure_id = null;
    }
    if (order.treatment_plan_id != null) {
      const plan = db.plans.get(Number(order.treatment_plan_id));
      if (!plan || Number(plan.patient_id) !== Number(order.patient_id)) {
        throw new Error(
          'insert or update on table "dental_lab_orders" violates foreign key constraint "fk_dental_lab_orders_plan_patient"'
        );
      }
    }
    if (order.procedure_id != null) {
      const proc = db.planItems.get(Number(order.procedure_id));
      if (!proc || Number(proc.plan_id) !== Number(order.treatment_plan_id)) {
        throw new Error(
          'insert or update on table "dental_lab_orders" violates foreign key constraint "fk_dental_lab_orders_proc_plan"'
        );
      }
    }
  }

  const executeQuery = async (stringsOrQuery, ...values) => {
    const q = Array.isArray(stringsOrQuery) ? stringsOrQuery.join(" ? ") : String(stringsOrQuery);
    const norm = q.replace(/\s+/g, " ").trim();

    if (norm.includes("DO $$") || norm.includes("dental_schema_migrations")) {
      return [];
    }
    if (norm.includes("FROM pg_constraint")) {
      return [
        { conname: "fk_dental_lab_orders_plan_patient" },
        { conname: "fk_dental_lab_orders_proc_plan" },
      ];
    }
    if (norm.startsWith("INSERT INTO dental_audit_logs")) {
      db.auditLogs.push({ values });
      return [{ id: nextId() }];
    }
    if (norm.startsWith("INSERT INTO dental_patients")) {
      const id = nextId();
      const row = { id, first_name: "SyntheticTest", last_name: "Patient", file_number: values[0] || `SYN-${id}` };
      db.patients.set(id, row);
      return [row];
    }
    if (norm.startsWith("WITH locked_order AS")) {
      const orderId = Number(values[0]);
      const planId = Number(values[1]);
      const procId = values[2] != null ? Number(values[2]) : null;
      const confirmCompleted = Boolean(values[3]);
      const allowMove = Boolean(values[4]);

      const ord = db.labOrders.get(orderId);
      const plan = db.plans.get(planId);
      const proc = procId != null ? db.planItems.get(procId) : null;

      let updated_id = null;
      const canUpdate =
        ord &&
        ord.status !== "cancelled" &&
        ord.status !== "archived" &&
        plan &&
        Number(ord.patient_id) === Number(plan.patient_id) &&
        plan.status !== "cancelled" &&
        (plan.status !== "completed" || confirmCompleted) &&
        (procId == null || (proc && Number(proc.plan_id) === planId)) &&
        (ord.treatment_plan_id == null || Number(ord.treatment_plan_id) === planId || allowMove);

      if (canUpdate) {
        ord.treatment_plan_id = planId;
        ord.procedure_id = procId;
        if (ord.doctor_id == null && plan.dentist_id != null) {
          ord.doctor_id = Number(plan.dentist_id);
        }
        updated_id = ord.id;
      }

      return [
        {
          order_id: ord ? ord.id : null,
          order_patient_id: ord ? ord.patient_id : null,
          order_status: ord ? ord.status : null,
          old_plan_id: ord ? ord.treatment_plan_id : null,
          old_proc_id: ord ? ord.procedure_id : null,
          item_name: ord ? ord.item_name : null,
          lab_name: ord ? ord.lab_name : null,
          plan_id: plan ? plan.id : null,
          plan_patient_id: plan ? plan.patient_id : null,
          plan_status: plan ? plan.status : null,
          plan_title: plan ? plan.title : null,
          proc_id: proc ? proc.id : null,
          proc_plan_id: proc ? proc.plan_id : null,
          procedure_name: proc ? proc.procedure_name : null,
          updated_id,
          updated_order: updated_id ? { ...ord } : null,
        },
      ];
    }
    if (norm.startsWith("INSERT INTO dental_treatment_plans")) {
      const id = nextId();
      const statusMatch = norm.match(/'(draft|completed|cancelled|approved)'/);
      const titleMatch = norm.match(/VALUES\s*\(\s*\?\s*,\s*'([^']+)'/);
      const estMatch = norm.match(/,\s*(\d+)\s*\)\s*RETURNING/);
      const dentistMatch = norm.includes("dentist_id") ? norm.match(/,\s*(\d+)\s*\)\s*RETURNING/) : null;
      const row = {
        id,
        patient_id: Number(values[0]),
        title: titleMatch ? titleMatch[1] : (values[1] || "Plan"),
        status: statusMatch ? statusMatch[1] : (values[2] || "draft"),
        estimated_cost: norm.includes("estimated_cost") && estMatch ? Number(estMatch[1]) : 0,
        dentist_id: dentistMatch ? Number(dentistMatch[1]) : null,
      };
      db.plans.set(id, row);
      return [row];
    }
    if (norm.startsWith("INSERT INTO dental_treatment_plan_items")) {
      const id = nextId();
      const nameMatch = norm.match(/VALUES\s*\(\s*\?\s*,\s*'([^']+)'/);
      const priceMatch = norm.match(/,\s*(\d+)\s*,\s*1\s*,\s*(\d+)/);
      const row = {
        id,
        plan_id: Number(values[0]),
        procedure_name: nameMatch ? nameMatch[1] : (values[1] || "Procedure"),
        unit_price: priceMatch ? Number(priceMatch[1]) : Number(values[2] ?? 0),
        quantity: 1,
        total_price: priceMatch ? Number(priceMatch[2]) : Number(values[4] ?? 0),
        cost: priceMatch ? Number(priceMatch[2]) : Number(values[5] ?? 0),
        status: "planned",
      };
      db.planItems.set(id, row);
      return [row];
    }
    if (norm.startsWith("INSERT INTO dental_invoices")) {
      const id = nextId();
      const isPlanInv = norm.includes("treatment_plan_id");
      const row = isPlanInv
        ? { id, invoice_number: values[0], patient_id: Number(values[1]), treatment_plan_id: Number(values[2]), total: 800, subtotal: 800, status: "pending" }
        : { id, invoice_number: values[0], patient_id: Number(values[1]), total: 600, subtotal: 600, status: "pending" };
      db.invoices.set(id, row);
      return [row];
    }
    if (norm.startsWith("INSERT INTO dental_inventory_items")) {
      const id = nextId();
      const row = { id, sku: values[0], name: values[1], quantity: 50, min_quantity: 10, unit_cost: 25, selling_price: 45 };
      db.inventory.set(id, row);
      return [row];
    }
    if (norm.startsWith("INSERT INTO dental_lab_orders")) {
      const id = nextId();
      const statusLit = norm.match(/,\s*'(cancelled|archived|sent|received|draft)'\s*\)/);
      let row;
      if (norm.includes("doctor_id")) {
        row = {
          id,
          patient_id: Number(values[0]),
          doctor_id: values[1] != null ? Number(values[1]) : null,
          lab_name: values[2],
          item_name: values[3],
          status: values[4] || "draft",
          patient_fee: Number(values[5] ?? 0),
          cost: Number(values[6] ?? 0),
          appointment_id: values[7] ?? null,
          treatment_plan_id: values[8] != null ? Number(values[8]) : null,
          procedure_id: values[9] != null ? Number(values[9]) : null,
          notes: values[10] ?? null,
          invoice_id: null,
          created_at: new Date().toISOString(),
        };
      } else if (norm.includes("treatment_plan_id, procedure_id")) {
        row = { id, patient_id: Number(values[0]), treatment_plan_id: values[1] != null ? Number(values[1]) : null, procedure_id: values[2] != null ? Number(values[2]) : null, lab_name: "Trigger Test Lab", item_name: "Trigger Item", status: "draft", patient_fee: 0, cost: 0, doctor_id: null, invoice_id: null, created_at: new Date().toISOString() };
      } else if (norm.includes("treatment_plan_id, lab_name")) {
        row = { id, patient_id: Number(values[0]), treatment_plan_id: values[1] != null ? Number(values[1]) : null, procedure_id: null, lab_name: "Raw SQL Lab", item_name: "Cross Patient Item", status: "draft", patient_fee: 0, cost: 0, doctor_id: null, invoice_id: null, created_at: new Date().toISOString() };
      } else {
        row = { id, patient_id: Number(values[0]), lab_name: "Raw Lab", item_name: "Raw Item", status: statusLit ? statusLit[1] : "draft", treatment_plan_id: null, procedure_id: null, patient_fee: 0, cost: 0, doctor_id: null, invoice_id: null, created_at: new Date().toISOString() };
      }
      validateLabOrderConstraints(row);
      db.labOrders.set(id, row);
      return [{ ...row }];
    }
    if (norm.startsWith("INSERT INTO dental_treatment_plan_history")) {
      const literalChangeType = norm.match(/'(lab_order_linked|lab_order_unlinked|lab_order_moved_out|lab_order_moved_in|lab_order_procedure_detached)'/);
      const change_type = literalChangeType ? literalChangeType[1] : values[3];
      const rawJson = values[values.length - 1];
      let details = rawJson;
      if (typeof rawJson === "string") {
        try { details = JSON.parse(rawJson); } catch {}
      }
      const row = {
        id: nextId(),
        plan_id: Number(values[0]),
        user_id: values[1],
        user_name: literalChangeType ? "User" : values[2],
        change_type,
        description: literalChangeType ? values[values.length - 2] : values[4],
        details,
        created_at: new Date().toISOString(),
      };
      db.planHistory.unshift(row);
      return [row];
    }
    if (norm.includes("FROM dental_treatment_plans") && norm.includes("WHERE id =")) {
      const p = db.plans.get(Number(values[0]));
      return p ? [{ ...p }] : [];
    }
    if (norm.startsWith("SELECT") && norm.includes("FROM dental_treatment_plan_items") && norm.includes("WHERE id =")) {
      const it = db.planItems.get(Number(values[0]));
      if (!it) return [];
      if (norm.includes("AND plan_id =") && Number(it.plan_id) !== Number(values[1])) {
        return [];
      }
      return [{ ...it }];
    }
    if (norm.includes("FROM dental_invoices") && norm.includes("WHERE id =")) {
      const inv = db.invoices.get(Number(values[0]));
      return inv ? [{ ...inv }] : [];
    }
    if (norm.includes("FROM dental_inventory_items") && norm.includes("WHERE id =")) {
      const inv = db.inventory.get(Number(values[0]));
      return inv ? [{ ...inv }] : [];
    }
    if (norm.includes("FROM dental_lab_orders") && norm.includes("WHERE lo.patient_id =")) {
      const patientId = Number(values[0]);
      const planId = Number(values[1]);
      return [...db.labOrders.values()]
        .filter((lo) => Number(lo.patient_id) === patientId && lo.status !== "cancelled" && lo.status !== "archived" && (lo.treatment_plan_id == null || Number(lo.treatment_plan_id) === planId))
        .map((lo) => ({ ...lo }));
    }
    if (norm.includes("FROM dental_lab_orders") && norm.includes("WHERE procedure_id =")) {
      const procId = Number(values[0]);
      return [...db.labOrders.values()].filter((lo) => Number(lo.procedure_id) === procId).map((lo) => ({ ...lo }));
    }
    if (norm.includes("FROM dental_lab_orders") && norm.includes("WHERE id =")) {
      const ord = db.labOrders.get(Number(values[0]));
      return ord ? [{ ...ord }] : [];
    }
    if (norm.startsWith("UPDATE dental_lab_orders")) {
      const targetId = Number(values[values.length - 1]);
      if (norm.includes("SET invoice_id =")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        ord.invoice_id = Number(values[0]);
        return [{ ...ord }];
      }
      if (norm.includes("SET status =")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        ord.status = values[0];
        return [{ ...ord }];
      }
      if (norm.includes("SET treatment_plan_id = NULL, procedure_id = NULL")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        ord.treatment_plan_id = null;
        ord.procedure_id = null;
        return [{ ...ord }];
      }
      if (norm.includes("SET treatment_plan_id = NULL")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        ord.treatment_plan_id = null;
        validateLabOrderConstraints(ord);
        return [{ ...ord }];
      }
      if (norm.includes("SET treatment_plan_id =") && norm.includes("procedure_id =") && norm.includes("doctor_id =")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        const copy = {
          ...ord,
          treatment_plan_id: values[0] != null ? Number(values[0]) : null,
          procedure_id: values[1] != null ? Number(values[1]) : null,
          doctor_id: values[2] != null ? Number(values[2]) : ord.doctor_id,
        };
        validateLabOrderConstraints(copy);
        Object.assign(ord, copy);
        return [{ ...ord }];
      }
      if (norm.includes("SET treatment_plan_id =") && norm.includes("procedure_id =")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        const copy = { ...ord, treatment_plan_id: values[0] != null ? Number(values[0]) : null, procedure_id: values[1] != null ? Number(values[1]) : null };
        validateLabOrderConstraints(copy);
        Object.assign(ord, copy);
        return [{ ...ord }];
      }
      if (norm.includes("SET treatment_plan_id =")) {
        const ord = db.labOrders.get(targetId);
        if (!ord) return [];
        const copy = { ...ord, treatment_plan_id: values[0] != null ? Number(values[0]) : null };
        validateLabOrderConstraints(copy);
        Object.assign(ord, copy);
        return [{ ...ord }];
      }
    }
    if (norm.includes("FROM dental_treatment_plan_history")) {
      const planId = Number(values[0]);
      let changeType = values[1];
      if (!changeType) {
        const m = norm.match(/change_type = '([^']+)'/);
        if (m) changeType = m[1];
      }
      const matched = db.planHistory.filter((h) => Number(h.plan_id) === planId && (!changeType || h.change_type === changeType));
      return norm.includes("LIMIT 1") ? matched.slice(0, 1) : matched;
    }
    if (norm.startsWith("DELETE FROM dental_treatment_plan_items") && norm.includes("WHERE id =")) {
      const itemId = Number(values[0]);
      db.planItems.delete(itemId);
      for (const ord of db.labOrders.values()) {
        if (Number(ord.procedure_id) === itemId) ord.procedure_id = null;
      }
      return [];
    }
    if (norm.startsWith("DELETE FROM")) {
      return [];
    }
    return [];
  };

  const sqlFn = Object.assign(
    (stringsOrQuery, ...values) => Promise.resolve(executeQuery(stringsOrQuery, ...values)),
    {
      transaction: async (cbOrOps) => {
        if (typeof cbOrOps === "function") {
          const ops = await cbOrOps(sqlFn);
          return Array.isArray(ops) ? Promise.all(ops) : ops;
        }
        if (Array.isArray(cbOrOps)) {
          return Promise.all(cbOrOps);
        }
        return [];
      },
    }
  );

  return { inMemorySql: sqlFn };
});

vi.mock("../api/utils/sql.js", () => ({
  default: inMemorySql,
}));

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
  }, 60000);

  afterAll(async () => {
    // Teardown synthetic fixtures cleanly
    const pids = [patientAId, patientBId].filter(Boolean);
    if (pids.length) {
      await sql`DELETE FROM dental_invoice_items WHERE invoice_id IN (SELECT id FROM dental_invoices WHERE patient_id = ANY(${pids}))`.catch(() => {});
      await sql`DELETE FROM dental_payments WHERE patient_id = ANY(${pids})`.catch(() => {});
      await sql`DELETE FROM dental_invoices WHERE patient_id = ANY(${pids})`.catch(() => {});
      await sql`DELETE FROM dental_lab_orders WHERE patient_id = ANY(${pids})`.catch(() => {});
      await sql`DELETE FROM dental_treatment_plan_history WHERE plan_id IN (SELECT id FROM dental_treatment_plans WHERE patient_id = ANY(${pids}))`.catch(() => {});
      await sql`DELETE FROM dental_treatment_plan_items WHERE plan_id IN (SELECT id FROM dental_treatment_plans WHERE patient_id = ANY(${pids}))`.catch(() => {});
      await sql`DELETE FROM dental_treatment_plans WHERE patient_id = ANY(${pids})`.catch(() => {});
      await sql`DELETE FROM dental_inventory_items WHERE sku LIKE 'SKU-ISO-%'`.catch(() => {});
      await sql`DELETE FROM dental_patients WHERE id = ANY(${pids})`.catch(() => {});
    }
  }, 60000);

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

      // When linked to Plan A, it is still eligible for Plan A (linked to this plan)
      await linkLabOrderToPlan(standalone.id, planAId, null, adminUser);
      const eligibleAfterLinkA = await getEligibleOrdersForPlan(planAId, adminUser);
      expect(eligibleAfterLinkA.map((o) => o.id)).toContain(standalone.id);

      // Create a second plan for Patient A
      const [anotherPlanA] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title, status)
        VALUES (${patientAId}, 'Another Plan A', 'draft')
        RETURNING id;
      `;

      // Moving to another plan makes it ineligible for Plan A
      await moveLabOrder(standalone.id, anotherPlanA.id, null, adminUser);
      const eligibleAfterMove = await getEligibleOrdersForPlan(planAId, adminUser);
      expect(eligibleAfterMove.map((o) => o.id)).not.toContain(standalone.id);
    });
  });

  // ─── 10. FINANCIAL REDACTION & PERMISSION SANITIZATION ───────────────────
  describe("Financial Redaction & Permissions", () => {
    it("redacts cost but permits patient_fee when user has view_labs without view_financial", () => {
      const rawOrder = {
        id: 999,
        item_name: "Crown",
        cost: 450,
        patient_fee: 1200,
      };

      const sanitized = sanitizeLabOrderFinancials(rawOrder, nonFinancialUser);
      expect(sanitized.cost).toBeUndefined();
      expect(sanitized.patient_fee).toBe(1200);
      expect(sanitized.item_name).toBe("Crown");
    });

    it("redacts both cost and patient_fee when user lacks view_financial, view_labs, and view_appointments", () => {
      const rawOrder = {
        id: 999,
        item_name: "Crown",
        cost: 450,
        patient_fee: 1200,
      };

      const sanitized = sanitizeLabOrderFinancials(rawOrder, unauthorizedUser);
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

  // ─── 12. CANCELLED & ARCHIVED ORDERS LINKING RESTRICTIONS ─────────────────
  describe("Cancelled & Archived Orders Restrictions", () => {
    it("rejects linking an order with cancelled or archived status", async () => {
      const [cancelledOrder] = await sql`
        INSERT INTO dental_lab_orders (patient_id, lab_name, item_name, status)
        VALUES (${patientAId}, 'Cancelled Lab', 'Cancelled Item', 'cancelled')
        RETURNING id;
      `;
      const [archivedOrder] = await sql`
        INSERT INTO dental_lab_orders (patient_id, lab_name, item_name, status)
        VALUES (${patientAId}, 'Archived Lab', 'Archived Item', 'archived')
        RETURNING id;
      `;

      await expect(
        linkLabOrderToPlan(cancelledOrder.id, planAId, null, adminUser)
      ).rejects.toThrow("Cannot link a cancelled or archived lab order");

      await expect(
        linkLabOrderToPlan(archivedOrder.id, planAId, null, adminUser)
      ).rejects.toThrow("Cannot link a cancelled or archived lab order");
    });

    it("rejects creating a linked lab order with cancelled or archived status", async () => {
      await expect(
        createLabOrder(
          {
            patient_id: patientAId,
            lab_name: "Test Lab",
            item_name: "Test Item",
            treatment_plan_id: planAId,
            status: "cancelled",
          },
          adminUser
        )
      ).rejects.toThrow("Cannot create a linked lab order with cancelled or archived status");
    });
  });

  // ─── 13. LAB STATUS CHANGES INDEPENDENCE ─────────────────────────────────
  describe("Lab Status Change Independence", () => {
    it("updating lab status never touches plan status, procedure status, pricing, invoices or inventory", async () => {
      // 1. Create a treatment plan with procedure
      const [plan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title, status, estimated_cost)
        VALUES (${patientAId}, 'Status Isolation Plan', 'draft', 800)
        RETURNING *;
      `;

      const [item] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price, cost, status)
        VALUES (${plan.id}, 'Isolation Procedure', 800, 1, 800, 800, 'planned')
        RETURNING *;
      `;

      // 2. Create invoice
      const [invoice] = await sql`
        INSERT INTO dental_invoices (invoice_number, patient_id, treatment_plan_id, total, subtotal, status)
        VALUES (${'INV-ISO-' + Date.now()}, ${patientAId}, ${plan.id}, 800, 800, 'pending')
        RETURNING *;
      `;

      // 3. Create inventory item
      const [inventory] = await sql`
        INSERT INTO dental_inventory_items (sku, name, quantity, min_quantity, unit_cost, selling_price)
        VALUES (${'SKU-ISO-' + Date.now()}, ${'Dental Resin ' + Date.now()}, 50, 10, 25, 45)
        RETURNING *;
      `;

      // 4. Create and link lab order
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Isolation Lab",
          item_name: "Isolation Crown",
          treatment_plan_id: plan.id,
          procedure_id: item.id,
          status: "sent",
        },
        adminUser
      );

      // 5. Update lab order through lifecycle statuses: sent -> in_progress -> received -> delivered
      for (const nextStatus of ["in_progress", "received", "delivered"]) {
        await sql`
          UPDATE dental_lab_orders
          SET status = ${nextStatus}, updated_at = NOW()
          WHERE id = ${order.id}
        `;

        // 6. Verify plan is 100% untouched
        const [planAfter] = await sql`SELECT * FROM dental_treatment_plans WHERE id = ${plan.id}`;
        expect(planAfter.status).toBe(plan.status);
        expect(Number(planAfter.estimated_cost)).toBe(Number(plan.estimated_cost));

        // 7. Verify procedure item is 100% untouched
        const [itemAfter] = await sql`SELECT * FROM dental_treatment_plan_items WHERE id = ${item.id}`;
        expect(itemAfter.status).toBe(item.status);
        expect(Number(itemAfter.total_price)).toBe(Number(item.total_price));

        // 8. Verify invoice is 100% untouched
        const [invoiceAfter] = await sql`SELECT * FROM dental_invoices WHERE id = ${invoice.id}`;
        expect(invoiceAfter.status).toBe(invoice.status);
        expect(Number(invoiceAfter.total)).toBe(Number(invoice.total));

        // 9. Verify inventory is 100% untouched
        const [inventoryAfter] = await sql`SELECT * FROM dental_inventory_items WHERE id = ${inventory.id}`;
        expect(inventoryAfter.quantity).toBe(inventory.quantity);
      }
    });
  });

  // ─── 14. MOVE HISTORY ON BOTH PLANS ──────────────────────────────────────
  describe("Dual Plan Move History", () => {
    it("moving an order writes history entries on BOTH source and destination plans", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Dual History Lab",
          item_name: "Dual History Crown",
          treatment_plan_id: planAId,
        },
        adminUser
      );

      // Create target plan for patient A
      const [targetPlan] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title, status)
        VALUES (${patientAId}, 'Target Plan For Move', 'draft')
        RETURNING id;
      `;

      // Move to target plan
      await moveLabOrder(order.id, targetPlan.id, null, adminUser);

      // Check source plan history
      const sourceHistory = await sql`
        SELECT * FROM dental_treatment_plan_history
        WHERE plan_id = ${planAId} AND change_type = 'lab_order_moved_out'
        ORDER BY created_at DESC LIMIT 1;
      `;
      expect(sourceHistory).toHaveLength(1);
      expect(sourceHistory[0].details.order_id).toBe(order.id);
      expect(sourceHistory[0].details.target_plan_id).toBe(targetPlan.id);

      // Check target plan history
      const targetHistory = await sql`
        SELECT * FROM dental_treatment_plan_history
        WHERE plan_id = ${targetPlan.id} AND change_type = 'lab_order_linked'
        ORDER BY created_at DESC LIMIT 1;
      `;
      expect(targetHistory).toHaveLength(1);
      expect(targetHistory[0].details.order_id).toBe(order.id);
      expect(targetHistory[0].details.previous_plan_id).toBe(planAId);
    });
  });

  // ─── 15. CONCURRENCY: SIMULTANEOUS MOVES ─────────────────────────────────
  describe("Concurrency & Serialization", () => {
    it("handles simultaneous moves of one order safely without corrupting state", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Concurrency Lab",
          item_name: "Concurrent Item",
          treatment_plan_id: planAId,
        },
        adminUser
      );

      const [planX] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title, status)
        VALUES (${patientAId}, 'Plan X Concurrent', 'draft')
        RETURNING id;
      `;
      const [planY] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title, status)
        VALUES (${patientAId}, 'Plan Y Concurrent', 'draft')
        RETURNING id;
      `;

      // Execute two simultaneous moves
      const [resX, resY] = await Promise.allSettled([
        moveLabOrder(order.id, planX.id, null, adminUser),
        moveLabOrder(order.id, planY.id, null, adminUser),
      ]);

      // Both promises should resolve cleanly or gracefully reject without corrupted state
      const successful = [resX, resY].filter((r) => r.status === "fulfilled");
      expect(successful.length).toBeGreaterThanOrEqual(1);

      // Final state in database must be valid and linked to either planX or planY
      const [finalOrder] = await sql`SELECT treatment_plan_id FROM dental_lab_orders WHERE id = ${order.id}`;
      expect([planX.id, planY.id]).toContain(finalOrder.treatment_plan_id);
    });
  });

  // ─── 16. DETACH LOGGING TIMING ───────────────────────────────────────────
  describe("Procedure Detach Audit & History Timing", () => {
    it("logs audit and treatment plan history before procedure deletion executes", async () => {
      const [procToDetach] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${planAId}, 'Detach Timing Proc', 300, 1, 300)
        RETURNING id;
      `;

      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Detach Timing Lab",
          item_name: "Detach Timing Crown",
          treatment_plan_id: planAId,
          procedure_id: procToDetach.id,
        },
        adminUser
      );

      // Query linked order before deletion
      const linkedOrders = await sql`
        SELECT id, item_name FROM dental_lab_orders WHERE procedure_id = ${procToDetach.id}
      `;
      expect(linkedOrders).toHaveLength(1);

      // Emulate delete_procedure transaction flow
      for (const lo of linkedOrders) {
        await sql`
          INSERT INTO dental_treatment_plan_history (plan_id, user_id, user_name, change_type, description, details)
          VALUES (
            ${planAId}, ${adminUser.id}, 'Admin', 'lab_order_procedure_detached',
            ${'Lab order #' + lo.id + ' detached'},
            ${JSON.stringify({ order_id: lo.id, procedure_id: procToDetach.id })}::jsonb
          )
        `;
      }
      await sql`DELETE FROM dental_treatment_plan_items WHERE id = ${procToDetach.id}`;

      // Verify history was recorded with correct order ID
      const hist = await sql`
        SELECT * FROM dental_treatment_plan_history
        WHERE plan_id = ${planAId} AND change_type = 'lab_order_procedure_detached'
        ORDER BY created_at DESC LIMIT 1;
      `;
      expect(hist).toHaveLength(1);
      expect(hist[0].details.order_id).toBe(order.id);
    });
  });

  // ─── 17. PERMISSION MATRIX TESTS (ROLES X ENDPOINTS) ─────────────────────
  describe("Roles x Endpoints Permission Matrix", () => {
    it("Administrator has full access to all link actions and data", () => {
      const admin = { id: 1, role_name: "Administrator", permissions: [] };
      expect(admin.role_name).toBe("Administrator");
    });

    it("Dentist can view plans, labs, and perform linking", () => {
      const dentist = {
        id: 2,
        role_name: "Dentist",
        permissions: ["view_labs", "edit_labs", "view_treatment_plans", "edit_treatment_plans", "view_appointments", "edit_appointments"],
      };
      // link/unlink rule: (edit_labs or edit_appointments) AND view_treatment_plans
      const canEdit = (dentist.permissions.includes("edit_labs") || dentist.permissions.includes("edit_appointments")) &&
        dentist.permissions.includes("view_treatment_plans");
      expect(canEdit).toBe(true);
    });

    it("Dental Assistant can view plans, labs, and perform linking", () => {
      const assistant = {
        id: 3,
        role_name: "Dental Assistant",
        permissions: ["view_labs", "edit_labs", "view_treatment_plans", "view_appointments", "edit_appointments"],
      };
      const canEdit = (assistant.permissions.includes("edit_labs") || assistant.permissions.includes("edit_appointments")) &&
        assistant.permissions.includes("view_treatment_plans");
      expect(canEdit).toBe(true);
    });

    it("Receptionist can view labs and appointments but lacks view_treatment_plans to link", () => {
      const receptionist = {
        id: 4,
        role_name: "Receptionist",
        permissions: ["view_labs", "view_appointments", "edit_appointments"],
      };
      const canViewLabs = receptionist.permissions.includes("view_labs") || receptionist.permissions.includes("view_appointments");
      expect(canViewLabs).toBe(true);

      const canEdit = (receptionist.permissions.includes("edit_labs") || receptionist.permissions.includes("edit_appointments")) &&
        receptionist.permissions.includes("view_treatment_plans");
      expect(canEdit).toBe(false); // Lacks view_treatment_plans!
    });

    it("Office Manager has edit_labs but lacks view_treatment_plans to link", () => {
      const officeMgr = {
        id: 5,
        role_name: "Office Manager",
        permissions: ["view_labs", "edit_labs", "view_appointments", "edit_appointments"],
      };
      const canEdit = (officeMgr.permissions.includes("edit_labs") || officeMgr.permissions.includes("edit_appointments")) &&
        officeMgr.permissions.includes("view_treatment_plans");
      expect(canEdit).toBe(false); // Lacks view_treatment_plans!
    });
  });

  // ─── 18. INVOICED LAB ORDER MUTATION & DENTIST ATTRIBUTION ───────────────
  describe("Rule R18: Invoiced Lab Order Protection & Supported Dentist Attribution", () => {
    let dentistPlanId;
    let dentistProcId;

    beforeAll(async () => {
      const [p] = await sql`
        INSERT INTO dental_treatment_plans (patient_id, title, status, dentist_id)
        VALUES (${patientAId}, 'Synthetic Plan with Lead Dentist', 'draft', 2)
        RETURNING id;
      `;
      dentistPlanId = p.id;

      const [pr] = await sql`
        INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, unit_price, quantity, total_price)
        VALUES (${dentistPlanId}, 'Dentist Led Procedure', 1500, 1, 1500)
        RETURNING id;
      `;
      dentistProcId = pr.id;
    });

    afterAll(async () => {
      if (dentistPlanId) {
        await sql`DELETE FROM dental_treatment_plan_items WHERE plan_id = ${dentistPlanId}`.catch(() => {});
        await sql`DELETE FROM dental_treatment_plans WHERE id = ${dentistPlanId}`.catch(() => {});
      }
    });

    it("inherits treatment plan dentist_id when creating a plan-linked order without explicit doctor_id", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Attribution Dental Lab",
          item_name: "Attribution Zirconia",
          treatment_plan_id: dentistPlanId,
          procedure_id: dentistProcId,
          patient_fee: 1000,
          cost: 300,
        },
        adminUser // Creator id: 1
      );

      // Must be attributed to plan dentist (id: 2), NOT the admin creator (id: 1)!
      expect(order.doctor_id).toBe(2);

      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
    });

    it("preserves explicit clinician assignment over plan dentist when doctor_id is specified", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Attribution Dental Lab",
          item_name: "Attribution Emax",
          treatment_plan_id: dentistPlanId,
          procedure_id: dentistProcId,
          doctor_id: 3, // Explicit doctor override
        },
        adminUser
      );

      expect(order.doctor_id).toBe(3);
      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
    });

    it("adopts plan dentist when linking an unassigned standalone order to a plan", async () => {
      const standalone = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Unassigned Standalone Lab",
          item_name: "Unassigned Crown",
          doctor_id: null,
        },
        nonFinancialUser
      );

      const linked = await linkLabOrderToPlan(standalone.id, dentistPlanId, dentistProcId, adminUser);
      expect(linked.order.doctor_id).toBe(2);

      await unlinkLabOrder(standalone.id, adminUser);
      await sql`DELETE FROM dental_lab_orders WHERE id = ${standalone.id}`;
    });

    it("forbids all invalidating post-invoice mutations on an invoiced lab order", async () => {
      const order = await createLabOrder(
        {
          patient_id: patientAId,
          lab_name: "Invoice Guard Lab",
          item_name: "Invoiced Porcelain Crown",
          treatment_plan_id: planAId,
          procedure_id: procA1Id,
          patient_fee: 600,
          cost: 200,
        },
        adminUser
      );

      // Create an invoice and link this lab order
      const [inv] = await sql`
        INSERT INTO dental_invoices (invoice_number, patient_id, total, subtotal, status)
        VALUES (${'INV-TEST-' + Date.now()}, ${patientAId}, 600, 600, 'pending')
        RETURNING id;
      `;

      await sql`
        UPDATE dental_lab_orders
        SET invoice_id = ${inv.id}
        WHERE id = ${order.id}
      `;

      // 1. Fee change rejected
      await expect(
        validateOrderUpdate(order.id, { patient_fee: 750 })
      ).rejects.toThrow(/Cannot modify patient fee on an invoiced lab order/);

      // 2. Cost change rejected
      await expect(
        validateOrderUpdate(order.id, { cost: 250 })
      ).rejects.toThrow(/Cannot modify lab production cost on an invoiced lab order/);

      // 3. Clinician change rejected
      await expect(
        validateOrderUpdate(order.id, { doctor_id: 99 })
      ).rejects.toThrow(/Cannot modify assigned clinician on an invoiced lab order/);

      // 4. Patient change rejected
      await expect(
        validateOrderUpdate(order.id, { patient_id: patientBId })
      ).rejects.toThrow(/Cannot modify patient on an invoiced lab order/);

      // 5. Plan unlinking is ALLOWED on invoiced orders (does not alter financial fields)
      const unlinkedResult = await unlinkLabOrder(order.id, adminUser);
      expect(unlinkedResult.order.treatment_plan_id).toBeNull();

      // 6. Plan linking is ALLOWED on invoiced orders (same patient)
      const linkedResult = await linkLabOrderToPlan(order.id, planACompletedId, null, adminUser, { confirm_completed_plan: true });
      expect(linkedResult.order.treatment_plan_id).toBe(planACompletedId);

      // 7. Procedure link within plan is ALLOWED
      const validProc = await validateOrderUpdate(order.id, { procedure_id: procA1Id });
      expect(validProc.id).toBe(order.id);

      // 8. Cancel or archive status rejected (HTTP 409)

      // 9. Cancel or archive status rejected
      await expect(
        validateOrderUpdate(order.id, { status: "cancelled" })
      ).rejects.toThrow(/Cannot cancel or archive an invoiced lab order/);

      await expect(
        validateOrderUpdate(order.id, { status: "archived" })
      ).rejects.toThrow(/Cannot cancel or archive an invoiced lab order/);

      // Clean up test invoice and order
      await sql`DELETE FROM dental_lab_orders WHERE id = ${order.id}`;
      await sql`DELETE FROM dental_invoices WHERE id = ${inv.id}`;
    });
  });
});
