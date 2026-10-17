import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  mockSql,
  setState,
  makeEmptyState,
} from "../../../../../../scripts/audit/commission-trace/mock-sql-harness.mjs";

const { getMockUser } = vi.hoisted(() => {
  return {
    getMockUser: () => ({
      id: 1,
      role_name: "Administrator",
      permissions: ["view_financial", "edit_financial"],
    }),
  };
});

vi.mock("../utils/sql.js", () => ({
  default: mockSql,
}));

vi.mock("../utils/auth-helper.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
    requireAuth: vi.fn(() => null),
    requirePermission: vi.fn(() => null),
    logAudit: vi.fn(async () => {}),
  };
});

import { syncCommissionsForInvoices } from "./sync/route.js";
import { PUT as putInvoice } from "../financial/invoices/route.js";
import { GET as getPayroll, POST as postPayroll } from "../payroll/route.js";

describe("Stage 2b Step 0: Locked Commission Behavior Traces (Scenarios a-k)", () => {
  beforeEach(() => {
    setState(makeEmptyState());
  });

  it("Scenario a: a paid appointment procedure, doctor at a flat rate", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", base_salary: "10000.00", is_active: true });
    s.appointments.push({ id: 101, dentist_id: 2 });
    s.appointment_procedures.push({ id: 301, appointment_id: 101, template_id: 10 });
    s.invoices.push({ id: 501, status: "paid", appointment_id: 101, treatment_plan_id: null, created_by: 1, total: "500.00", paid_amount: "500.00", commissions_processed: false, created_at: "2026-10-10T10:00:00.000Z" });
    s.invoice_items.push({ id: 701, invoice_id: 501, source_type: "procedure", source_id: 301, appointment_id: 101, total: "500.00", description: "Composite Filling" });
    s.payments.push({ id: 901, invoice_id: 501, amount: "500.00", created_at: "2026-10-10T10:05:00.000Z" });

    const inserted = await syncCommissionsForInvoices();
    expect(inserted).toBe(1);
    expect(s.doctor_commissions).toHaveLength(1);
    expect(s.doctor_commissions[0]).toMatchObject({
      doctor_id: 2,
      invoice_item_id: 701,
      commission_amount: "100.00",
      commission_rate: "20.00",
      status: "pending",
      created_at: "2026-10-10T10:05:00.000Z",
    });
    expect(s.invoices[0].commissions_processed).toBe(true);
  });

  it("Scenario b: same with a per-procedure override", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", base_salary: "10000.00", is_active: true });
    s.procedure_commissions.push({ id: 1, doctor_id: 2, template_id: 10, commission_rate: "35.00" });
    s.appointments.push({ id: 101, dentist_id: 2 });
    s.appointment_procedures.push({ id: 301, appointment_id: 101, template_id: 10 });
    s.invoices.push({ id: 501, status: "paid", appointment_id: 101, treatment_plan_id: null, created_by: 1, total: "500.00", paid_amount: "500.00", commissions_processed: false, created_at: "2026-10-10T10:00:00.000Z" });
    s.invoice_items.push({ id: 701, invoice_id: 501, source_type: "procedure", source_id: 301, appointment_id: 101, total: "500.00", description: "Composite Filling" });
    s.payments.push({ id: 901, invoice_id: 501, amount: "500.00", created_at: "2026-10-10T10:05:00.000Z" });

    const inserted = await syncCommissionsForInvoices();
    expect(inserted).toBe(1);
    expect(s.doctor_commissions[0]).toMatchObject({
      doctor_id: 2,
      invoice_item_id: 701,
      commission_amount: "175.00",
      commission_rate: "35.00",
      status: "pending",
    });
  });

  it("Scenario c: a treatment plan item (appointment dentist differs from plan dentist)", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push(
      { id: 2, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true },
      { id: 3, commission_mode: "flat_rate", commission_rate: "25.00", is_active: true }
    );
    s.appointments.push({ id: 102, dentist_id: 3 });
    s.treatment_plans.push({ id: 201, dentist_id: 2, approved_by: 2 });
    s.treatment_plan_items.push({ id: 401, plan_id: 201, template_id: 12, appointment_id: 102 });
    s.invoices.push({ id: 502, status: "paid", appointment_id: null, treatment_plan_id: 201, created_by: 1, total: "1000.00", paid_amount: "1000.00", commissions_processed: false, created_at: "2026-10-11T10:00:00.000Z" });
    s.invoice_items.push({ id: 702, invoice_id: 502, source_type: "treatment_plan_item", source_id: 401, appointment_id: null, treatment_plan_id: 201, total: "1000.00", description: "Root Canal (Plan)" });
    s.payments.push({ id: 902, invoice_id: 502, amount: "1000.00", created_at: "2026-10-11T10:05:00.000Z" });

    await syncCommissionsForInvoices();
    expect(s.doctor_commissions[0]).toMatchObject({
      doctor_id: 3,
      invoice_item_id: 702,
      commission_amount: "250.00",
      commission_rate: "25.00",
      status: "pending",
    });
  });

  it("Scenario d: a lab order whose doctor differs from the invoice creator", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push(
      { id: 1, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true },
      { id: 4, commission_mode: "flat_rate", commission_rate: "50.00", is_active: true }
    );
    s.lab_orders.push({ id: 601, doctor_id: 4, appointment_id: null, treatment_plan_id: null, invoice_id: 503, patient_fee: "1800.00", cost: "450.00", item_name: "Zirconia Crown", lab_name: "Alpha Lab" });
    s.invoices.push({ id: 503, status: "paid", appointment_id: null, treatment_plan_id: null, created_by: 1, total: "1800.00", paid_amount: "1800.00", commissions_processed: false, created_at: "2026-10-12T10:00:00.000Z" });
    s.invoice_items.push({ id: 703, invoice_id: 503, source_type: "lab_order", source_id: 601, appointment_id: null, treatment_plan_id: null, total: "1800.00", description: "Lab Work: Zirconia Crown" });
    s.payments.push({ id: 903, invoice_id: 503, amount: "1800.00", created_at: "2026-10-12T10:05:00.000Z" });

    await syncCommissionsForInvoices();
    expect(s.doctor_commissions[0]).toMatchObject({
      doctor_id: 4,
      invoice_item_id: 703,
      commission_amount: "675.00",
      commission_rate: "50.00",
      status: "pending",
    });
  });

  it("Scenario e: an invoice with a header discount and two lines", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true });
    s.appointments.push({ id: 105, dentist_id: 2 });
    s.appointment_procedures.push(
      { id: 305, appointment_id: 105, template_id: 10 },
      { id: 306, appointment_id: 105, template_id: 11 }
    );
    s.invoices.push({ id: 505, status: "paid", appointment_id: 105, treatment_plan_id: null, created_by: 1, subtotal: "1000.00", discount: "200.00", discount_type: "fixed", total: "800.00", paid_amount: "800.00", commissions_processed: false, created_at: "2026-10-12T11:00:00.000Z" });
    s.invoice_items.push(
      { id: 705, invoice_id: 505, source_type: "procedure", source_id: 305, appointment_id: 105, total: "600.00", description: "Line 1" },
      { id: 706, invoice_id: 505, source_type: "procedure", source_id: 306, appointment_id: 105, total: "400.00", description: "Line 2" }
    );
    s.payments.push({ id: 905, invoice_id: 505, amount: "800.00", created_at: "2026-10-12T11:05:00.000Z" });

    await syncCommissionsForInvoices();
    expect(s.doctor_commissions).toHaveLength(2);
    expect(s.doctor_commissions[0]).toMatchObject({ doctor_id: 2, invoice_item_id: 705, commission_amount: "120.00" });
    expect(s.doctor_commissions[1]).toMatchObject({ doctor_id: 2, invoice_item_id: 706, commission_amount: "80.00" });
  });

  it("Scenario f: a partially paid invoice, then fully paid", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true });
    s.appointments.push({ id: 106, dentist_id: 2 });
    s.appointment_procedures.push({ id: 307, appointment_id: 106, template_id: 10 });
    s.invoices.push({ id: 506, status: "partial", appointment_id: 106, treatment_plan_id: null, created_by: 1, total: "1000.00", paid_amount: "400.00", commissions_processed: false, created_at: "2026-10-13T09:00:00.000Z" });
    s.invoice_items.push({ id: 707, invoice_id: 506, source_type: "procedure", source_id: 307, appointment_id: 106, total: "1000.00", description: "Crown Prep" });
    s.payments.push({ id: 906, invoice_id: 506, amount: "400.00", created_at: "2026-10-13T09:10:00.000Z" });

    await syncCommissionsForInvoices([506]);
    expect(s.doctor_commissions).toHaveLength(1);
    expect(s.doctor_commissions[0].commission_amount).toBe("80.00");
    expect(s.invoices[0].commissions_processed).toBe(false);

    s.payments.push({ id: 907, invoice_id: 506, amount: "600.00", created_at: "2026-10-14T09:10:00.000Z" });
    s.invoices[0].paid_amount = "1000.00";
    s.invoices[0].status = "paid";
    s.invoices[0].commissions_processed = false;
    await syncCommissionsForInvoices([506]);
    expect(s.doctor_commissions).toHaveLength(1);
    expect(s.doctor_commissions[0].commission_amount).toBe("200.00");
    expect(s.invoices[0].commissions_processed).toBe(true);
  });

  it("Scenario g: the sync run twice in a row", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true });
    s.appointments.push({ id: 107, dentist_id: 2 });
    s.appointment_procedures.push({ id: 308, appointment_id: 107, template_id: 10 });
    s.invoices.push({ id: 507, status: "paid", appointment_id: 107, treatment_plan_id: null, created_by: 1, total: "500.00", paid_amount: "500.00", commissions_processed: false, created_at: "2026-10-14T10:00:00.000Z" });
    s.invoice_items.push({ id: 708, invoice_id: 507, source_type: "procedure", source_id: 308, appointment_id: 107, total: "500.00", description: "Scaling" });
    s.payments.push({ id: 908, invoice_id: 507, amount: "500.00", created_at: "2026-10-14T10:05:00.000Z" });

    const run1 = await syncCommissionsForInvoices();
    const run2 = await syncCommissionsForInvoices();
    const run2Targeted = await syncCommissionsForInvoices([507]);
    expect(run1).toBe(1);
    expect(run2).toBe(0);
    expect(run2Targeted).toBe(0);
    expect(s.doctor_commissions).toHaveLength(1);
    expect(s.doctor_commissions[0].commission_amount).toBe("100.00");
  });



  it("Scenario h: an invoice cancelled after commissions exist", async () => {
    const s1 = makeEmptyState();
    setState(s1);
    s1.invoices.push({ id: 508, status: "paid", appointment_id: 108, total: "500.00", paid_amount: "500.00" });
    s1.invoice_items.push({ id: 709, invoice_id: 508, source_type: "procedure", source_id: 309, appointment_id: 108, total: "500.00" });
    s1.doctor_commissions.push({
      id: 1,
      doctor_id: 2,
      invoice_item_id: 709,
      commission_amount: "100.00",
      commission_rate: "20.00",
      status: "pending",
      reversal_of_id: null,
      voided_at: null,
      void_reason: null,
      created_at: "2026-10-14T10:05:00.000Z",
      updated_at: "2026-10-14T10:05:00.000Z",
    });

    await putInvoice(
      new Request("http://localhost/api/financial/invoices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: 508, action: "cancel" }),
      })
    );
    expect(s1.doctor_commissions[0].status).toBe("voided");

    const s2 = makeEmptyState();
    setState(s2);
    s2.invoices.push({ id: 509, status: "paid", appointment_id: 109, total: "500.00", paid_amount: "500.00" });
    s2.invoice_items.push({ id: 710, invoice_id: 509, source_type: "procedure", source_id: 310, appointment_id: 109, total: "500.00" });
    s2.payroll_sheets.push({ id: 1, user_id: 2, month: 9, year: 2026, status: "paid" });
    s2.doctor_commissions.push({
      id: 10,
      doctor_id: 2,
      invoice_item_id: 710,
      commission_amount: "100.00",
      commission_rate: "20.00",
      status: "paid",
      reversal_of_id: null,
      voided_at: null,
      void_reason: null,
      created_at: "2026-09-15T10:05:00.000Z",
      updated_at: "2026-09-30T18:00:00.000Z",
    });

    await putInvoice(
      new Request("http://localhost/api/financial/invoices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: 509, action: "cancel" }),
      })
    );
    expect(s2.doctor_commissions).toHaveLength(2);
    expect(s2.doctor_commissions[1]).toMatchObject({
      doctor_id: 2,
      invoice_item_id: 710,
      commission_amount: "-100.00",
      status: "reversed",
      reversal_of_id: 10,
    });
  });

  it("Scenario i: a doctor with mode none", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 5, commission_mode: "none", commission_rate: "25.00", is_active: true });
    s.procedure_commissions.push({ id: 1, doctor_id: 5, template_id: 10, commission_rate: "40.00" });
    s.appointments.push({ id: 110, dentist_id: 5 });
    s.appointment_procedures.push({ id: 311, appointment_id: 110, template_id: 10 });
    s.invoices.push({ id: 510, status: "paid", appointment_id: 110, treatment_plan_id: null, created_by: 1, total: "500.00", paid_amount: "500.00", commissions_processed: false, created_at: "2026-10-14T10:00:00.000Z" });
    s.invoice_items.push({ id: 711, invoice_id: 510, source_type: "procedure", source_id: 311, appointment_id: 110, total: "500.00", description: "Extraction" });
    s.payments.push({ id: 910, invoice_id: 510, amount: "500.00", created_at: "2026-10-14T10:05:00.000Z" });

    const inserted = await syncCommissionsForInvoices();
    expect(inserted).toBe(0);
    expect(s.doctor_commissions).toHaveLength(0);
    expect(s.invoices[0].commissions_processed).toBe(true);
  });


  it("Scenario j: a lab order linked to a plan with a different dentist", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push(
      { id: 2, commission_mode: "flat_rate", commission_rate: "25.00", is_active: true },
      { id: 4, commission_mode: "flat_rate", commission_rate: "50.00", is_active: true }
    );
    s.treatment_plans.push({ id: 205, dentist_id: 4, approved_by: 4 });
    s.lab_orders.push({ id: 605, doctor_id: 2, appointment_id: null, treatment_plan_id: 205, invoice_id: 511, patient_fee: "2000.00", cost: "500.00", item_name: "E-Max Veneer", lab_name: "Beta Lab" });
    s.invoices.push({ id: 511, status: "paid", appointment_id: null, treatment_plan_id: 205, created_by: 1, total: "2000.00", paid_amount: "2000.00", commissions_processed: false, created_at: "2026-10-15T10:00:00.000Z" });
    s.invoice_items.push({ id: 712, invoice_id: 511, source_type: "lab_order", source_id: 605, appointment_id: null, treatment_plan_id: 205, total: "2000.00", description: "Lab Work: E-Max Veneer" });
    s.payments.push({ id: 911, invoice_id: 511, amount: "2000.00", created_at: "2026-10-15T10:05:00.000Z" });

    await syncCommissionsForInvoices();
    expect(s.doctor_commissions).toHaveLength(1);
    expect(s.doctor_commissions[0]).toMatchObject({
      doctor_id: 2,
      invoice_item_id: 712,
      commission_amount: "375.00",
      commission_rate: "25.00",
    });

    s.doctor_commissions = [];
    s.invoices[0].commissions_processed = false;
    s.lab_orders[0].doctor_id = null;
    await syncCommissionsForInvoices();
    expect(s.doctor_commissions).toHaveLength(0);
  });

  it("Scenario k: payroll run twice for the same period", async () => {
    const s = makeEmptyState();
    setState(s);
    s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", base_salary: "10000.00", employment_type: "FULL_TIME", is_active: true });
    s.invoices.push({ id: 512, invoice_number: "INV-000512", status: "paid", total: "1000.00", paid_amount: "1000.00" });
    s.invoice_items.push({ id: 713, invoice_id: 512, source_type: "procedure", source_id: 312, total: "1000.00", description: "Implant" });
    s.payments.push({ id: 912, invoice_id: 512, amount: "1000.00", created_at: "2026-10-10T10:00:00.000Z" });
    s.doctor_commissions.push({
      id: 1,
      doctor_id: 2,
      invoice_item_id: 713,
      commission_amount: "200.00",
      commission_rate: "20.00",
      status: "pending",
      reversal_of_id: null,
      voided_at: null,
      void_reason: null,
      created_at: "2026-10-10T10:00:00.000Z",
      updated_at: "2026-10-10T10:00:00.000Z",
    });

    const payload = {
      user_id: 2,
      month: 10,
      year: 2026,
      base_salary: 10000,
      late_deductions: 0,
      overtime_bonus: 0,
      net_payout: 10200,
      status: "paid",
    };

    await postPayroll(
      new Request("http://localhost/api/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    expect(s.payroll_sheets).toHaveLength(1);
    expect(s.doctor_commissions[0].status).toBe("paid");

    const getRes = await getPayroll(new Request("http://localhost/api/payroll?month=10&year=2026"));
    const getJson = await getRes.json();
    expect(getJson.payrolls[0].commissions).toBe(200);
    expect(getJson.payrolls[0].net_payout).toBe(10200);

    await postPayroll(
      new Request("http://localhost/api/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    expect(s.payroll_sheets).toHaveLength(1);
    expect(s.payroll_sheets[0].net_payout).toBe("10200.00");
    expect(s.doctor_commissions).toHaveLength(1);
    expect(s.doctor_commissions[0].commission_amount).toBe("200.00");
  });
});
