/**
 * Read-only behavior trace runner for DreamDental commission workflow.
 * Runs the REAL production functions:
 *   - syncCommissionsForInvoices (apps/web/src/app/api/commissions/sync/route.js)
 *   - PUT /api/financial/invoices (apps/web/src/app/api/financial/invoices/route.js)
 *   - GET & POST /api/payroll (apps/web/src/app/api/payroll/route.js)
 * against the in-memory mocked SQL layer in mock-sql-harness.mjs.
 *
 * Execute with: bun scripts/audit/commission-trace/run-behavior-traces.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { mock } from "bun:test";
import { mockSql, setState, makeEmptyState } from "./mock-sql-harness.mjs";

const sqlModulePath = path.resolve("apps/web/src/app/api/utils/sql.js");
const authHelperPath = path.resolve("apps/web/src/app/api/utils/auth-helper.js");

mock.module(sqlModulePath, () => ({
  default: mockSql,
}));

mock.module(authHelperPath, () => ({
  getAuthUser: async () => ({
    id: 1,
    role_name: "Administrator",
    permissions: ["view_financial", "edit_financial"],
  }),
  requireAuth: () => null,
  requirePermission: () => null,
  logAudit: async () => {},
}));

const { syncCommissionsForInvoices } = await import(
  "../../../apps/web/src/app/api/commissions/sync/route.js"
);
const { PUT: putInvoice } = await import(
  "../../../apps/web/src/app/api/financial/invoices/route.js"
);
const { GET: getPayroll, POST: postPayroll } = await import(
  "../../../apps/web/src/app/api/payroll/route.js"
);

const results = {};

// Scenario a: Paid appointment procedure, doctor at a flat rate
{
  const s = makeEmptyState();
  setState(s);
  s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", base_salary: "10000.00", is_active: true });
  s.appointments.push({ id: 101, dentist_id: 2 });
  s.appointment_procedures.push({ id: 301, appointment_id: 101, template_id: 10 });
  s.invoices.push({ id: 501, status: "paid", appointment_id: 101, treatment_plan_id: null, created_by: 1, total: "500.00", paid_amount: "500.00", commissions_processed: false, created_at: "2026-10-10T10:00:00.000Z" });
  s.invoice_items.push({ id: 701, invoice_id: 501, source_type: "procedure", source_id: 301, appointment_id: 101, total: "500.00", description: "Composite Filling" });
  s.payments.push({ id: 901, invoice_id: 501, amount: "500.00", created_at: "2026-10-10T10:05:00.000Z" });

  const inserted = await syncCommissionsForInvoices();
  results.a = {
    insertedCount: inserted,
    commissions: structuredClone(s.doctor_commissions),
    invoiceCommissionsProcessed: s.invoices[0].commissions_processed,
  };
}

// Scenario b: Same with a per-procedure override
{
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
  results.b = {
    insertedCount: inserted,
    commissions: structuredClone(s.doctor_commissions),
  };
}

// Scenario c: Treatment plan item (appointment dentist differs from plan dentist)
{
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
  const c1 = structuredClone(s.doctor_commissions);

  s.doctor_commissions = [];
  s.invoices[0].commissions_processed = false;
  s.invoice_items[0].appointment_id = 102;
  await syncCommissionsForInvoices();
  const c2 = structuredClone(s.doctor_commissions);

  results.c = {
    whenItemAppointmentIdIsNull: c1,
    whenItemAppointmentIdIsSet: c2,
  };
}

// Scenario d: A lab order whose doctor differs from the invoice creator
{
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
  results.d = {
    commissions: structuredClone(s.doctor_commissions),
  };
}

// Scenario e: An invoice with a header discount and two lines
{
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
  results.e = {
    commissions: structuredClone(s.doctor_commissions),
  };
}

// Scenario f: A partially paid invoice, then fully paid
{
  const s = makeEmptyState();
  setState(s);
  s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true });
  s.appointments.push({ id: 106, dentist_id: 2 });
  s.appointment_procedures.push({ id: 307, appointment_id: 106, template_id: 10 });
  s.invoices.push({ id: 506, status: "partial", appointment_id: 106, treatment_plan_id: null, created_by: 1, total: "1000.00", paid_amount: "400.00", commissions_processed: false, created_at: "2026-10-13T09:00:00.000Z" });
  s.invoice_items.push({ id: 707, invoice_id: 506, source_type: "procedure", source_id: 307, appointment_id: 106, total: "1000.00", description: "Crown Prep" });
  s.payments.push({ id: 906, invoice_id: 506, amount: "400.00", created_at: "2026-10-13T09:10:00.000Z" });

  await syncCommissionsForInvoices([506]);
  const afterPartial = structuredClone(s.doctor_commissions);
  const processedAfterPartial = s.invoices[0].commissions_processed;

  s.payments.push({ id: 907, invoice_id: 506, amount: "600.00", created_at: "2026-10-14T09:10:00.000Z" });
  s.invoices[0].paid_amount = "1000.00";
  s.invoices[0].status = "paid";
  s.invoices[0].commissions_processed = false;
  await syncCommissionsForInvoices([506]);
  const afterFullSamePeriod = structuredClone(s.doctor_commissions);
  const processedAfterFull = s.invoices[0].commissions_processed;

  s.doctor_commissions = [
    {
      id: 1,
      doctor_id: 2,
      invoice_item_id: 707,
      commission_amount: "80.00",
      commission_rate: "20.00",
      status: "paid",
      reversal_of_id: null,
      voided_at: null,
      void_reason: null,
      created_at: "2026-09-13T09:10:00.000Z",
      updated_at: "2026-09-30T18:00:00.000Z",
    },
  ];
  s.invoices[0].commissions_processed = false;
  await syncCommissionsForInvoices([506]);
  const afterFullCrossPeriod = structuredClone(s.doctor_commissions);

  results.f = {
    afterPartialPayment40Percent: afterPartial,
    processedFlagAfterPartial: processedAfterPartial,
    afterFullPaymentWhenPending: afterFullSamePeriod,
    processedFlagAfterFull: processedAfterFull,
    afterFullPaymentWhenFirstRowPaid: afterFullCrossPeriod,
  };
}

// Scenario g: The sync run twice in a row
{
  const s = makeEmptyState();
  setState(s);
  s.users.push({ id: 2, commission_mode: "flat_rate", commission_rate: "20.00", is_active: true });
  s.appointments.push({ id: 107, dentist_id: 2 });
  s.appointment_procedures.push({ id: 308, appointment_id: 107, template_id: 10 });
  s.invoices.push({ id: 507, status: "paid", appointment_id: 107, treatment_plan_id: null, created_by: 1, total: "500.00", paid_amount: "500.00", commissions_processed: false, created_at: "2026-10-14T10:00:00.000Z" });
  s.invoice_items.push({ id: 708, invoice_id: 507, source_type: "procedure", source_id: 308, appointment_id: 107, total: "500.00", description: "Scaling" });
  s.payments.push({ id: 908, invoice_id: 507, amount: "500.00", created_at: "2026-10-14T10:05:00.000Z" });

  const run1Count = await syncCommissionsForInvoices();
  const afterRun1 = structuredClone(s.doctor_commissions);
  const run2Count = await syncCommissionsForInvoices();
  const run2TargetedCount = await syncCommissionsForInvoices([507]);
  const afterRun2 = structuredClone(s.doctor_commissions);

  results.g = {
    run1InsertedCount: run1Count,
    run2GlobalInsertedCount: run2Count,
    run2TargetedInsertedCount: run2TargetedCount,
    rowsAfterRun1: afterRun1,
    rowsAfterRun2: afterRun2,
  };
}

// Scenario h: An invoice cancelled after commissions exist
{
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
  const h1Rows = structuredClone(s1.doctor_commissions);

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
  const h2Rows = structuredClone(s2.doctor_commissions);

  results.h = {
    whenPendingOpenPeriod: h1Rows,
    whenAlreadyPaidInPayroll: h2Rows,
  };
}

// Scenario i: A doctor with mode none
{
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
  results.i = {
    insertedCount: inserted,
    commissions: structuredClone(s.doctor_commissions),
    invoiceCommissionsProcessed: s.invoices[0].commissions_processed,
  };
}

// Scenario j: A lab order linked to a plan with a different dentist
{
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
  const j1 = structuredClone(s.doctor_commissions);

  s.doctor_commissions = [];
  s.invoices[0].commissions_processed = false;
  s.lab_orders[0].doctor_id = null;
  await syncCommissionsForInvoices();
  const j2 = structuredClone(s.doctor_commissions);

  results.j = {
    whenLabOrderDoctorIdIsSet: j1,
    whenLabOrderDoctorIdIsNullFallbackToPlanDentist: j2,
  };
}

// Scenario k: Payroll run twice for the same period
{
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

  await postPayroll(
    new Request("http://localhost/api/payroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: 2,
        month: 10,
        year: 2026,
        base_salary: 10000,
        late_deductions: 0,
        overtime_bonus: 0,
        net_payout: 10200,
        status: "paid",
      }),
    })
  );
  const afterRun1Sheets = structuredClone(s.payroll_sheets);
  const afterRun1Comms = structuredClone(s.doctor_commissions);

  const getRes1 = await getPayroll(new Request("http://localhost/api/payroll?month=10&year=2026"));
  const getJson1 = await getRes1.json();

  await postPayroll(
    new Request("http://localhost/api/payroll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: 2,
        month: 10,
        year: 2026,
        base_salary: 10000,
        late_deductions: 0,
        overtime_bonus: 0,
        net_payout: 10200,
        status: "paid",
      }),
    })
  );
  const afterRun2Sheets = structuredClone(s.payroll_sheets);
  const afterRun2Comms = structuredClone(s.doctor_commissions);

  results.k = {
    afterFirstSave: { sheets: afterRun1Sheets, commissions: afterRun1Comms },
    getPayrollBetweenSaves: getJson1.payrolls[0],
    afterSecondSave: { sheets: afterRun2Sheets, commissions: afterRun2Comms },
  };
}

const outPath = path.resolve("scripts/audit/commission-trace/behavior-traces-output.json");
fs.writeFileSync(outPath, JSON.stringify(results, null, 2), "utf8");
console.log("Wrote all 11 behavior traces (a-k) to", outPath);
