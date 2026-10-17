import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";

const {
  getMockUser,
  setMockUser,
  getMockSqlHandler,
  setMockSqlHandler,
  mockSql,
  auditCalls,
} = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const auditCalls: any[] = [];

  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    return Promise.resolve(mockSqlHandler(stringsOrQuery, ...values));
  });

  mockSql.transaction = vi.fn(async (cbOrOps: any) => {
    if (typeof cbOrOps === "function") {
      const ops = await cbOrOps(mockSql);
      if (Array.isArray(ops)) {
        return Promise.all(ops);
      }
      return ops;
    }
    if (Array.isArray(cbOrOps)) {
      return Promise.all(cbOrOps);
    }
    return [];
  });

  return {
    getMockUser: () => mockUser,
    setMockUser: (u: any) => {
      mockUser = u;
    },
    getMockSqlHandler: () => mockSqlHandler,
    setMockSqlHandler: (h: any) => {
      mockSqlHandler = h;
    },
    mockSql,
    auditCalls,
  };
});

vi.mock("../utils/auth-helper.js", async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
    logAudit: vi.fn(async (...args: any[]) => {
      auditCalls.push(args);
    }),
  };
});

vi.mock("../utils/sql.js", () => ({
  default: mockSql,
}));

import { GET as getFinancialSummary } from "../financial/summary/route.js";
import { GET as getPayroll, POST as postPayroll } from "../payroll/route.js";
import { POST as postPayment } from "../financial/payments/route.js";
import { syncCommissionsForInvoices } from "./sync/route.js";
import {
  runCommissionsHardeningMigration,
  resetCommissionsMigrationState,
  commissionsMigrationError,
} from "../utils/migration.js";
import { runCommissionHealthCheck } from "../../../../../../scripts/commission-health-check.mjs";

describe("Stage 2b: Commission Integrity Fixes", () => {
  beforeEach(() => {
    resetCommissionsMigrationState();
    auditCalls.length = 0;
    setMockUser({
      id: 1,
      role_name: "Administrator",
      permissions: ["view_financial", "edit_financial", "view_reports"],
    });
    setMockSqlHandler(() => []);
    vi.clearAllMocks();
  });

  describe("C1: GET /api/financial/summary voided exclusion & role matrix", () => {
    function setupSummarySql() {
      let capturedCommissionQuery = "";
      setMockSqlHandler((strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_clinic_settings")) return [{ value: "Africa/Cairo" }];
        if (q.includes("FROM dental_payments")) return [{ total_revenue: "5000.00" }];
        if (q.includes("FROM dental_payroll_sheets")) {
          return [{ total_base_salary: "2000.00", total_overtime: "100.00", total_deductions: "50.00", total_payroll_sheets: "2500.00" }];
        }
        if (q.includes("FROM dental_doctor_commissions")) {
          capturedCommissionQuery = q;
          return [{ total_commissions: "400.00" }];
        }
        if (q.includes("FROM dental_expenses")) return [{ total_expenses: "300.00" }];
        if (q.includes("FROM dental_lab_orders")) return [{ lab_patient_fees: "1000.00", lab_costs: "250.00" }];
        return [];
      });
      return () => capturedCommissionQuery;
    }

    it("excludes voided and cancelled commissions while counting negative reversed rows", async () => {
      const getCapturedQuery = setupSummarySql();
      const res = await getFinancialSummary(
        new Request("http://localhost/api/financial/summary?month=10&year=2026")
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(getCapturedQuery()).toContain("status NOT IN ('voided', 'cancelled')");
      expect(data.summary.totalCommissions).toBe(400);
      expect(data.summary.totalPayroll).toBe(2000 + 400 + 100 - 50);
    });

    it("enforces role matrix: view_reports without view_financial receives ONLY totalRevenue and paymentRevenue", async () => {
      setupSummarySql();

      const roles = [
        {
          name: "Administrator",
          user: { id: 1, role_name: "Administrator", permissions: [] },
          expectedStatus: 200,
          fullAccess: true,
        },
        {
          name: "Office Manager",
          user: { id: 2, role_name: "Office Manager", permissions: ["view_financial", "edit_financial", "view_reports"] },
          expectedStatus: 200,
          fullAccess: true,
        },
        {
          name: "Receptionist",
          user: { id: 3, role_name: "Receptionist", permissions: ["view_financial", "edit_financial"] },
          expectedStatus: 200,
          fullAccess: true,
        },
        {
          name: "Dentist (view_reports only)",
          user: { id: 4, role_name: "Dentist", permissions: ["view_reports"] },
          expectedStatus: 200,
          fullAccess: false,
        },
        {
          name: "Dental Assistant (no financial or reports)",
          user: { id: 5, role_name: "Dental Assistant", permissions: ["view_patients"] },
          expectedStatus: 403,
          fullAccess: false,
        },
        {
          name: "Unauthenticated",
          user: null,
          expectedStatus: 401,
          fullAccess: false,
        },
      ];

      for (const r of roles) {
        setMockUser(r.user);
        const res = await getFinancialSummary(
          new Request("http://localhost/api/financial/summary?month=10&year=2026")
        );
        expect(res.status).toBe(r.expectedStatus);
        if (r.expectedStatus === 200) {
          const body = await res.json();
          expect(body.summary.totalRevenue).toBe(5000);
          expect(body.summary.paymentRevenue).toBe(5000);
          const restrictedKeys = [
            "totalPayroll",
            "totalBaseSalary",
            "totalCommissions",
            "totalOvertime",
            "totalDeductions",
            "totalExpenses",
            "totalCosts",
            "labCosts",
            "labNetMargin",
            "labPatientFees",
            "netProfit",
          ];
          for (const k of restrictedKeys) {
            if (r.fullAccess) {
              expect(body.summary[k]).toBeDefined();
            } else {
              expect(body.summary[k]).toBeUndefined();
            }
          }
        }
      }
    });
  });

  describe("C2: Runtime migration indexes, preflight check & SQL parity", () => {
    it("applies all 4 indexes in a single advisory-locked transaction when preflight passes, matching SQL file", async () => {
      let txSql = "";
      setMockSqlHandler((strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("DO $$")) {
          txSql = q;
        }
        return [];
      });

      const ok = await runCommissionsHardeningMigration();
      expect(ok).toBe(true);
      expect(mockSql.transaction).toHaveBeenCalledTimes(1);
      expect(txSql).toContain("pg_advisory_xact_lock(71429403)");
      expect(txSql).toContain("20261015_commission_integrity_and_reversals_v1");
      expect(txSql).toContain("idx_dental_doctor_commissions_doctor_created");
      expect(txSql).toContain("idx_dental_doctor_commissions_item_status");
      expect(txSql).toContain("uq_dental_doctor_commissions_reversal_of");
      expect(txSql).toContain("uq_dental_doctor_commissions_pending_item");

      const sqlFileContent = fs.readFileSync(
        path.resolve(process.cwd(), "db/migrations/20261015_commission_integrity_and_reversals.sql"),
        "utf8"
      );
      for (const token of [
        "pg_advisory_xact_lock(71429403)",
        "20261015_commission_integrity_and_reversals_v1",
        "idx_dental_doctor_commissions_doctor_created",
        "idx_dental_doctor_commissions_item_status",
        "uq_dental_doctor_commissions_reversal_of",
        "uq_dental_doctor_commissions_pending_item",
      ]) {
        expect(sqlFileContent).toContain(token);
      }
    });

    it("aborts preflight without running transaction when legacy duplicate pending rows exist, and app keeps working", async () => {
      setMockSqlHandler((strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("WHERE status = 'pending'") && q.includes("HAVING COUNT(*) > 1")) {
          return [
            { id: 101, invoice_item_id: 55 },
            { id: 102, invoice_item_id: 55 },
          ];
        }
        if (q.includes("FROM dental_clinic_settings")) return [{ value: "Africa/Cairo" }];
        return [];
      });

      const ok = await runCommissionsHardeningMigration();
      expect(ok).toBe(false);
      expect(mockSql.transaction).not.toHaveBeenCalled();
      expect(commissionsMigrationError).toBeTruthy();
      expect(commissionsMigrationError.pendingDuplicateIds).toEqual([101, 102]);

      const payrollRes = await getPayroll(
        new Request("http://localhost/api/payroll?month=10&year=2026")
      );
      expect(payrollRes.status).toBe(200);

  describe("C3: Payroll list includes inactive doctors with pending commissions or draft/approved sheet", () => {
    it("queries inactive doctors who have pending commissions or draft/approved sheets and labels them inactive", async () => {
      let capturedUsersQuery = "";
      setMockSqlHandler((strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_clinic_settings")) return [{ value: "Africa/Cairo" }];
        if (q.includes("FROM dental_users u")) {
          capturedUsersQuery = q;
          return [
            { id: 2, first_name: "Active", last_name: "Doc", is_active: true, role_name: "Dentist", employment_type: "FULL_TIME", base_salary: "8000.00", commission_mode: "flat_rate" },
            { id: 9, first_name: "Inactive", last_name: "Doc", is_active: false, role_name: "Dentist", employment_type: "FULL_TIME", base_salary: "0.00", commission_mode: "flat_rate" },
          ];
        }
        if (q.includes("FROM dental_payroll_sheets")) return [];
        if (q.includes("SUM(commission_amount) as total")) {
          return [{ doctor_id: 9, total: "350.00" }];
        }
        return [];
      });

      const res = await getPayroll(
        new Request("http://localhost/api/payroll?month=10&year=2026")
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(capturedUsersQuery).toContain("c.status = 'pending'");
      expect(capturedUsersQuery).toContain("ps.status IN ('draft', 'approved')");
      expect(data.payrolls).toHaveLength(2);
      const activeEmp = data.payrolls.find((p: any) => p.user_id === 2);
      const inactiveEmp = data.payrolls.find((p: any) => p.user_id === 9);
      expect(activeEmp.is_active).toBe(true);
      expect(activeEmp.is_inactive).toBe(false);
      expect(activeEmp.status_label).toBe("active");
      expect(inactiveEmp.is_active).toBe(false);
      expect(inactiveEmp.is_inactive).toBe(true);
      expect(inactiveEmp.status_label).toBe("inactive");
      expect(inactiveEmp.commissions).toBe(350);
    });
  });

  describe("C4: Freeze doctor and rate per invoice line on subsequent deltas", () => {
    it("uses original doctor_id and rate when dentist is changed after a partial payment", async () => {
      let updatedRowId: number | null = null;
      let updatedAmount: number | null = null;
      let insertCalled = false;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_invoices")) {
          return [{ id: 801, status: "paid", appointment_id: 201, total: "1000.00", created_at: "2026-10-10T10:00:00Z" }];
        }
        if (q.includes("FROM dental_invoice_items")) {
          return [{ id: 901, invoice_id: 801, source_type: "procedure", source_id: 401, appointment_id: 201, total: "1000.00" }];
        }
        if (q.includes("FROM dental_appointments WHERE id = ANY")) {
          return [{ id: 201, dentist_id: 3 }];
        }
        if (q.includes("FROM dental_appointment_procedures ap")) {
          return [{ appointment_id: 201, template_id: 10, dentist_id: 3 }];
        }
        if (q.includes("FROM dental_payments")) {
          return [{ paid_amount: "1000.00", latest_payment_at: "2026-10-15T10:00:00Z" }];
        }
        if (q.includes("FROM dental_doctor_commissions") && q.includes("WHERE invoice_item_id")) {
          return [{ id: 50, doctor_id: 2, commission_amount: "80.00", commission_rate: "20.00", status: "pending", created_at: "2026-10-10T10:00:00Z" }];
        }
        if (q.includes("FROM dental_users WHERE id")) {
          return [{ commission_rate: "30.00", commission_mode: "flat_rate" }];
        }
        if (q.includes("UPDATE dental_doctor_commissions") && q.includes("SET commission_amount")) {
          updatedAmount = values[0];
          updatedRowId = values[1];
          return [{ id: 50 }];
        }
        if (q.includes("INSERT INTO dental_doctor_commissions")) {
          insertCalled = true;
          return [{ id: 51 }];
        }
        return [];
      });

      await syncCommissionsForInvoices([801]);
      expect(insertCalled).toBe(false);
      expect(updatedRowId).toBe(50);
      expect(updatedAmount).toBe(200);
    });

    });
  });


    it("uses original rate when doctor rate or procedure override is changed after a partial payment", async () => {
      let updatedAmount: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_invoices")) {
          return [{ id: 802, status: "paid", appointment_id: 202, total: "1000.00", created_at: "2026-10-10T10:00:00Z" }];
        }
        if (q.includes("FROM dental_invoice_items")) {
          return [{ id: 902, invoice_id: 802, source_type: "procedure", source_id: 402, appointment_id: 202, total: "1000.00" }];
        }
        if (q.includes("FROM dental_appointments WHERE id = ANY")) {
          return [{ id: 202, dentist_id: 2 }];
        }
        if (q.includes("FROM dental_appointment_procedures ap")) {
          return [{ appointment_id: 202, template_id: 10, dentist_id: 2 }];
        }
        if (q.includes("FROM dental_payments")) {
          return [{ paid_amount: "1000.00", latest_payment_at: "2026-10-15T10:00:00Z" }];
        }
        if (q.includes("FROM dental_doctor_commissions") && q.includes("WHERE invoice_item_id")) {
          return [{ id: 51, doctor_id: 2, commission_amount: "80.00", commission_rate: "20.00", status: "pending", created_at: "2026-10-10T10:00:00Z" }];
        }
        if (q.includes("FROM dental_users WHERE id")) {
          return [{ commission_rate: "45.00", commission_mode: "flat_rate" }];
        }
        if (q.includes("FROM dental_procedure_commissions")) {
          return [{ commission_rate: "50.00" }];
        }
        if (q.includes("UPDATE dental_doctor_commissions") && q.includes("SET commission_amount")) {
          updatedAmount = values[0];
          return [{ id: 51 }];
        }
        return [];
      });

      await syncCommissionsForInvoices([802]);
      expect(updatedAmount).toBe(200);
    });

    it("inserts delta row with original doctor_id and rate when first row is already paid and dentist/rate changed", async () => {
      let insertedValues: any[] = [];

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_invoices")) {
          return [{ id: 803, status: "paid", appointment_id: 203, total: "1000.00", created_at: "2026-09-10T10:00:00Z" }];
        }
        if (q.includes("FROM dental_invoice_items")) {
          return [{ id: 903, invoice_id: 803, source_type: "procedure", source_id: 403, appointment_id: 203, total: "1000.00" }];
        }
        if (q.includes("FROM dental_appointments WHERE id = ANY")) {
          return [{ id: 203, dentist_id: 4 }];
        }
        if (q.includes("FROM dental_appointment_procedures ap")) {
          return [{ appointment_id: 203, template_id: 10, dentist_id: 4 }];
        }
        if (q.includes("FROM dental_payments")) {
          return [{ paid_amount: "1000.00", latest_payment_at: "2026-10-15T10:00:00Z" }];
        }
        if (q.includes("FROM dental_doctor_commissions") && q.includes("WHERE invoice_item_id")) {
          return [{ id: 52, doctor_id: 2, commission_amount: "80.00", commission_rate: "20.00", status: "paid", created_at: "2026-09-10T10:00:00Z" }];
        }
        if (q.includes("FROM dental_users WHERE id")) {
          return [{ commission_rate: "50.00", commission_mode: "flat_rate" }];
        }
        if (q.includes("INSERT INTO dental_doctor_commissions")) {
          insertedValues = values;
          return [{ id: 53 }];
        }
        return [];
      });

      const count = await syncCommissionsForInvoices([803]);
      expect(count).toBe(1);
      // [doctorId, itemId, commissionAmount, baseRate, createdAt]
      expect(insertedValues[0]).toBe(2);
      expect(insertedValues[1]).toBe(903);
      expect(insertedValues[2]).toBe(120);
      expect(insertedValues[3]).toBe(20);
    });
  });

  describe("C5: Reopening a paid payroll sheet writes an audit-log entry", () => {
    it("logs REOPEN_PAID_PAYROLL_SHEET with doctor_id, month, flipped count, and flipped sum", async () => {
      setMockSqlHandler((strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_clinic_settings")) return [{ value: "Africa/Cairo" }];
        if (q.includes("SELECT * FROM dental_payroll_sheets WHERE user_id")) {
          return [{ id: 4, user_id: 4, month: 10, year: 2026, status: "paid", net_payout: "12350.00" }];
        }
        if (q.includes("UPDATE dental_payroll_sheets")) {
          return [{ id: 4, user_id: 4, month: 10, year: 2026, status: "draft", net_payout: "12350.00" }];
        }
        if (q.includes("UPDATE dental_doctor_commissions") && q.includes("SET status = 'pending'")) {
          return [
            { id: 18, commission_amount: "200.00" },
            { id: 40, commission_amount: "150.50" },
          ];
        }
        return [];
      });

      const res = await postPayroll(
        new Request("http://localhost/api/payroll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: 4,
            month: 10,
            year: 2026,
            base_salary: 12000,
            late_deductions: 0,
            overtime_bonus: 0,
            net_payout: 12350.5,
            status: "draft",
          }),
        })
      );
      expect(res.status).toBe(200);

      const reopenCall = auditCalls.find((c) => c[1] === "REOPEN_PAID_PAYROLL_SHEET");
      expect(reopenCall).toBeDefined();
      expect(reopenCall[5]).toMatchObject({
        doctor_id: 4,
        month: 10,
        year: 2026,
        previous_status: "paid",
        new_status: "draft",
        commissions_flipped_count: 2,
        commissions_flipped_sum: 350.5,
      });
    });
  });

  describe("C7: Read-only Commission Health Check script", () => {
    it("executes SELECT queries only and returns counts and numeric IDs across all 7 categories", async () => {
      const executedQueries: string[] = [];
      const customSql = async (strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        executedQueries.push(q);
        if (q.includes("HAVING COUNT(*) > 1")) {
          return [{ invoice_item_id: 13, row_count: 2, commission_ids: [13, 40] }];
        }
        if (q.includes("inv.status != 'paid'")) {
          return [{ commission_id: 5, invoice_id: 5 }];
        }
        if (q.includes("IS DISTINCT FROM lo.doctor_id")) {
          return [{ commission_id: 36, credited_doctor_id: 1, lab_order_id: 230, lab_order_doctor_id: 2 }];
        }
        if (q.includes("ABS(")) {
          return [{ commission_id: 38 }];
        }
        if (q.includes("WHERE status = 'approved'")) {
          return [{ commission_id: 1 }];
        }
        if (q.includes("HAVING COUNT(dp.id) = 0")) {
          return [{ invoice_id: 77 }];
        }
        if (q.includes("WHERE u.is_active = false")) {
          return [{ doctor_id: 9, commission_ids: [88] }];
        }
        return [];
      };

      const report = await runCommissionHealthCheck(customSql);
      for (const q of executedQueries) {
        expect(q.trim().toUpperCase().startsWith("SELECT")).toBe(true);
      }
      expect(report).toEqual({
        duplicatesPerItem: { count: 1, invoice_item_ids: [13], commission_ids: [13, 40] },
        rowsOnUnpaidOrPartialInvoices: { count: 1, commission_ids: [5], invoice_ids: [5] },
        labLinesWrongDoctor: { count: 1, commission_ids: [36] },
        amountMismatches: { count: 1, commission_ids: [38] },
        approvedStatusRows: { count: 1, commission_ids: [1] },
        paidInvoicesWithoutPayments: { count: 1, invoice_ids: [77] },
        inactiveDoctorsWithPendingRows: { count: 1, doctor_ids: [9], commission_ids: [88] },
      });
    });
  });

  describe("C9: Payment response includes commission_sync_warning when auto-sync throws", () => {
    it("returns 201 with commission_sync_warning: true and logs error when syncCommissionsForInvoices throws", async () => {
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      setMockSqlHandler((strings: any) => {
        const q = Array.isArray(strings) ? strings.join("") : String(strings);
        if (q.includes("FROM dental_invoices i") && q.includes("WHERE i.id =")) {
          return [{ id: 601, patient_id: 10, total: "500.00", paid_amount: "0.00", status: "pending" }];
        }
        if (q.includes("INSERT INTO dental_payments")) {
          return [{ id: 901, invoice_id: 601, patient_id: 10, amount: "500.00" }];
        }
        if (q.includes("UPDATE dental_invoices")) {
          return [{ id: 601, status: "paid" }];
        }
        if (q.includes("SELECT id, status, appointment_id") && q.includes("FROM dental_invoices")) {
          throw new Error("Simulated commission sync DB failure");
        }
        return [];
      });

      const res = await postPayment(
        new Request("http://localhost/api/financial/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invoice_id: 601,
            patient_id: 10,
            amount: 500,
            method: "cash",
          }),
        })
      );

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.payment).toBeTruthy();
      expect(body.commission_sync_warning).toBe(true);
      expect(errSpy).toHaveBeenCalledWith(
        "Auto-sync commissions on payment error:",
        expect.any(Error)
      );
      errSpy.mockRestore();
    });
  });
});
