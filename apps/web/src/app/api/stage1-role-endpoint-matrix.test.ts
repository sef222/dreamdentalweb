import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMockUser, setMockUser, getMockSqlHandler, setMockSqlHandler, mockSql } = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    const res = mockSqlHandler(stringsOrQuery, ...values);
    return Promise.resolve(res);
  });
  mockSql.transaction = vi.fn(async (cb: any) => {
    if (typeof cb === 'function') return cb(mockSql);
    return [];
  });
  return {
    getMockUser: () => mockUser,
    setMockUser: (u: any) => { mockUser = u; },
    getMockSqlHandler: () => mockSqlHandler,
    setMockSqlHandler: (h: any) => { mockSqlHandler = h; },
    mockSql,
  };
});

vi.mock('./utils/auth-helper.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
  };
});

vi.mock('./utils/sql.js', () => ({
  default: mockSql,
}));

// Import production code
import {
  canViewLabCost,
  canViewPatientFee,
  canViewPatientBalances,
  sanitizeLabOrder,
  sanitizePatient,
  sanitizeAppointment,
  sanitizeTreatmentPlan,
} from './utils/money-visibility.js';

import { GET as getAppointments } from './appointments/route.js';
import { GET as getPatientById } from './patients/[id]/route.js';
import { GET as getLabs } from './labs/route.js';
import { GET as getLabById, DELETE as deleteLabById } from './labs/[id]/route.js';
import { GET as getTreatmentPlanById } from './treatment-plans/[id]/route.js';
import { GET as getTreatmentPlans } from './treatment-plans/route.js';
import { GET as getInventory } from './inventory/route.js';
import { GET as getInventoryById } from './inventory/[id]/route.js';
import { GET as getPayroll } from './payroll/route.js';
import { GET as getReports } from './reports/route.js';
import { GET as getPatientXrays, POST as postPatientXrays } from './patients/[id]/xrays/route.js';
import { POST as postDentalChartDefinitions } from './dental-chart/definitions/route.js';
import { GET as getPatientUnbilled } from './patients/[id]/unbilled/route.js';
import { validateOrderUpdate } from './utils/lab-orders-data.js';

describe('Stage 1 - Permission & Privacy Hardening: Money Visibility & Invoiced Lab Orders', () => {
  beforeEach(() => {
    setMockUser(null);
    setMockSqlHandler(() => []);
    vi.restoreAllMocks();
  });

  // ─── 1. MONEY VISIBILITY HELPER UNIT TESTS ──────────────────────────────────
  describe('Money-Field Visibility Helper Unit Tests', () => {
    it('canViewLabCost: only true for Administrator or users with view_financial', () => {
      expect(canViewLabCost(null)).toBe(false);
      expect(canViewLabCost({ role_name: 'Receptionist', permissions: ['view_labs', 'view_appointments'] })).toBe(false);
      expect(canViewLabCost({ role_name: 'Dentist', permissions: ['view_labs', 'view_appointments'] })).toBe(false);
      expect(canViewLabCost({ role_name: 'Accountant', permissions: ['view_financial'] })).toBe(true);
      expect(canViewLabCost({ role_name: 'Administrator', permissions: [] })).toBe(true);
      expect(canViewLabCost({ role_name: 'Doctor', is_admin: true, permissions: [] })).toBe(true);
    });

    it('canViewPatientFee: true for Administrator, or users with view_labs, view_financial, or view_appointments', () => {
      expect(canViewPatientFee(null)).toBe(false);
      expect(canViewPatientFee({ role_name: 'Guest', permissions: [] })).toBe(false);
      expect(canViewPatientFee({ role_name: 'Assistant', permissions: ['view_appointments'] })).toBe(true);
      expect(canViewPatientFee({ role_name: 'Technician', permissions: ['view_labs'] })).toBe(true);
      expect(canViewPatientFee({ role_name: 'Accountant', permissions: ['view_financial'] })).toBe(true);
      expect(canViewPatientFee({ role_name: 'Administrator', permissions: [] })).toBe(true);
    });

    it('canViewPatientBalances: only true for Administrator or users with view_financial', () => {
      expect(canViewPatientBalances(null)).toBe(false);
      expect(canViewPatientBalances({ role_name: 'Dentist', permissions: ['view_patients', 'view_appointments'] })).toBe(false);
      expect(canViewPatientBalances({ role_name: 'Accountant', permissions: ['view_financial'] })).toBe(true);
      expect(canViewPatientBalances({ role_name: 'Administrator', permissions: [] })).toBe(true);
    });

    it('sanitizeLabOrder: omits cost when lacking view_financial, omits patient_fee when lacking all three', () => {
      const order = { id: 1, item_name: 'Zirconia Crown', cost: 120, patient_fee: 450 };

      // User with view_labs: sees patient_fee, cost is omitted
      const withLabs = sanitizeLabOrder(order, { role_name: 'Receptionist', permissions: ['view_labs'] });
      expect(withLabs.cost).toBeUndefined();
      expect(withLabs.patient_fee).toBe(450);

      // User with view_financial: sees both cost and patient_fee
      const withFinancial = sanitizeLabOrder(order, { role_name: 'Accountant', permissions: ['view_financial'] });
      expect(withFinancial.cost).toBe(120);
      expect(withFinancial.patient_fee).toBe(450);

      // User lacking all permissions: both are omitted
      const withNone = sanitizeLabOrder(order, { role_name: 'Guest', permissions: [] });
      expect(withNone.cost).toBeUndefined();
      expect(withNone.patient_fee).toBeUndefined();
    });

    it('sanitizePatient: omits total_billed, total_paid, total_outstanding when lacking view_financial', () => {
      const patient = { id: 10, first_name: 'Amina', total_billed: 1500, total_paid: 1000, total_outstanding: 500 };

      const nonFinancial = sanitizePatient(patient, { role_name: 'Dentist', permissions: ['view_patients'] });
      expect(nonFinancial.total_billed).toBeUndefined();
      expect(nonFinancial.total_paid).toBeUndefined();
      expect(nonFinancial.total_outstanding).toBeUndefined();
      expect(nonFinancial.first_name).toBe('Amina');

      const admin = sanitizePatient(patient, { role_name: 'Administrator', permissions: [] });
      expect(admin.total_billed).toBe(1500);
      expect(admin.total_paid).toBe(1000);
      expect(admin.total_outstanding).toBe(500);
    });
  });

  // ─── 2. ROLE x ENDPOINT PERMISSIONS MATRIX ──────────────────────────────────
  describe('Role x Endpoint Money Visibility Matrix', () => {
    const syntheticLabOrder = {
      id: 55,
      item_name: 'E-Max Inlay',
      lab_name: 'Apex Lab',
      cost: 95.0,
      patient_fee: 300.0,
      patient_id: 1,
      appointment_id: 101,
      treatment_plan_id: 202,
      status: 'received',
    };

    const syntheticPatient = {
      id: 1,
      first_name: 'Tariq',
      last_name: 'Mansoor',
      total_billed: 2500.0,
      total_paid: 1800.0,
      total_outstanding: 700.0,
    };

    const syntheticAppointment = {
      id: 101,
      patient_id: 1,
      patient_name: 'Tariq Mansoor',
      procedures: [
        { id: 1, name: 'Composite Filling', cost: 80.0, default_cost: 100.0 },
      ],
      lab_orders: [{ ...syntheticLabOrder }],
    };

    const syntheticPlan = {
      id: 202,
      patient_id: 1,
      title: 'Restorative Plan',
      items: [
        { id: 1, procedure_name: 'Filling', lab_order: { ...syntheticLabOrder }, lab_orders: [{ ...syntheticLabOrder }] },
      ],
      lab_orders: [{ ...syntheticLabOrder }],
    };

    const roles = [
      {
        name: 'Administrator',
        user: { id: 1, role_name: 'Administrator', permissions: [] },
        expectLabCost: true,
        expectPatientFee: true,
        expectBalances: true,
        canViewPlan: true,
      },
      {
        name: 'Dentist',
        user: {
          id: 2,
          role_name: 'Dentist',
          permissions: ['view_patients', 'view_appointments', 'view_labs', 'view_treatment_plans'],
        },
        expectLabCost: false,
        expectPatientFee: true,
        expectBalances: false,
        canViewPlan: true,
      },
      {
        name: 'Receptionist',
        user: {
          id: 3,
          role_name: 'Receptionist',
          permissions: ['view_patients', 'view_appointments', 'view_labs'],
        },
        expectLabCost: false,
        expectPatientFee: true,
        expectBalances: false,
        canViewPlan: false,
      },
      {
        name: 'Accountant',
        user: {
          id: 4,
          role_name: 'Accountant',
          permissions: ['view_financial', 'view_patients', 'view_appointments', 'view_labs', 'view_treatment_plans'],
        },
        expectLabCost: true,
        expectPatientFee: true,
        expectBalances: true,
        canViewPlan: true,
      },
      {
        name: 'Unauthenticated',
        user: null,
        expectLabCost: false,
        expectPatientFee: false,
        expectBalances: false,
        canViewPlan: false,
      },
    ];

    for (const r of roles) {
      describe(`Role: ${r.name}`, () => {
        beforeEach(() => {
          setMockUser(r.user);
          setMockSqlHandler((stringsOrQuery: any) => {
            const q = typeof stringsOrQuery === 'string' ? stringsOrQuery : stringsOrQuery.join('');
            if (q.includes('FROM dental_appointments')) return [{ ...syntheticAppointment }];
            if (q.includes('FROM dental_patients')) return [{ ...syntheticPatient }];
            if (q.includes('FROM dental_lab_orders')) return [{ ...syntheticLabOrder }];
            if (q.includes('FROM dental_treatment_plans')) return [{ ...syntheticPlan }];
            if (q.includes('FROM dental_treatment_plan_items')) return [...syntheticPlan.items];
            return [];
          });
        });

        it(`GET /api/appointments: enforces correct money visibility for ${r.name}`, async () => {
          const req = new Request('http://localhost/api/appointments');
          const res = await getAppointments(req);

          if (!r.user) {
            expect(res.status).toBe(401);
            return;
          }

          expect(res.status).toBe(200);
          const data = await res.json();
          const appt = data.appointments[0];

          if (r.expectLabCost) {
            expect(appt.lab_orders[0].cost).toBe(95.0);
          } else {
            expect(appt.lab_orders[0].cost).toBeUndefined();
          }

          if (r.expectPatientFee) {
            expect(appt.lab_orders[0].patient_fee).toBe(300.0);
          } else {
            expect(appt.lab_orders[0].patient_fee).toBeUndefined();
          }
        });

        it(`GET /api/patients/:id: enforces correct balance visibility for ${r.name}`, async () => {
          const req = new Request('http://localhost/api/patients/1');
          const res = await getPatientById(req, { params: { id: '1' } });

          if (!r.user) {
            expect(res.status).toBe(401);
            return;
          }

          expect(res.status).toBe(200);
          const data = await res.json();

          if (r.expectBalances) {
            expect(data.patient.total_billed).toBe(2500.0);
            expect(data.patient.total_paid).toBe(1800.0);
            expect(data.patient.total_outstanding).toBe(700.0);
          } else {
            expect(data.patient.total_billed).toBeUndefined();
            expect(data.patient.total_paid).toBeUndefined();
            expect(data.patient.total_outstanding).toBeUndefined();
          }
        });

        it(`GET /api/labs: enforces correct money visibility for ${r.name}`, async () => {
          const req = new Request('http://localhost/api/labs');
          const res = await getLabs(req);

          if (!r.user) {
            expect(res.status).toBe(401);
            return;
          }

          expect(res.status).toBe(200);
          const data = await res.json();
          const order = data.orders[0];

          if (r.expectLabCost) {
            expect(order.cost).toBe(95.0);
          } else {
            expect(order.cost).toBeUndefined();
          }

          if (r.expectPatientFee) {
            expect(order.patient_fee).toBe(300.0);
          } else {
            expect(order.patient_fee).toBeUndefined();
          }
        });

        it(`GET /api/labs/:id: enforces correct money visibility for ${r.name}`, async () => {
          const req = new Request('http://localhost/api/labs/55');
          const res = await getLabById(req, { params: { id: '55' } });

          if (!r.user) {
            expect(res.status).toBe(401);
            return;
          }

          expect(res.status).toBe(200);
          const data = await res.json();
          const order = data.order;

          if (r.expectLabCost) {
            expect(order.cost).toBe(95.0);
          } else {
            expect(order.cost).toBeUndefined();
          }

          if (r.expectPatientFee) {
            expect(order.patient_fee).toBe(300.0);
          } else {
            expect(order.patient_fee).toBeUndefined();
          }
        });

        it(`GET /api/treatment-plans/:id: enforces plan permission and money visibility for ${r.name}`, async () => {
          const req = new Request('http://localhost/api/treatment-plans/202');
          const res = await getTreatmentPlanById(req, { params: { id: '202' } });

          if (!r.user) {
            expect(res.status).toBe(401);
            return;
          }

          if (!r.canViewPlan) {
            expect(res.status).toBe(403);
            return;
          }

          expect(res.status).toBe(200);
          const data = await res.json();
          const planLab = data.lab_orders[0];

          if (r.expectLabCost) {
            expect(planLab.cost).toBe(95.0);
          } else {
            expect(planLab.cost).toBeUndefined();
          }

          if (r.expectPatientFee) {
            expect(planLab.patient_fee).toBe(300.0);
          } else {
            expect(planLab.patient_fee).toBeUndefined();
          }
        });
      });
    }
  });

  // ─── 3. INVOICED LAB ORDERS: HTTP 409 PROTECTION ────────────────────────────
  describe('Invoiced Lab Order Mutation & Deletion Protection (HTTP 409)', () => {
    const invoicedOrder = {
      id: 88,
      patient_id: 10,
      doctor_id: 5,
      lab_name: 'Crown Lab',
      item_name: 'Bridge',
      patient_fee: 500,
      cost: 150,
      invoice_id: 999,
      treatment_plan_id: 42,
      status: 'received',
    };

    beforeEach(() => {
      setMockSqlHandler((stringsOrQuery: any) => {
        const q = typeof stringsOrQuery === 'string' ? stringsOrQuery : stringsOrQuery.join('');
        if (q.includes('FROM dental_lab_orders')) return [{ ...invoicedOrder }];
        if (q.includes('FROM dental_invoices')) return [{ id: 999, status: 'issued' }];
        return [];
      });
    });

    it('rejects changes to patient_fee on invoiced order with HTTP 409', async () => {
      await expect(
        validateOrderUpdate(88, { patient_fee: 600 })
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('rejects changes to lab production cost on invoiced order with HTTP 409', async () => {
      await expect(
        validateOrderUpdate(88, { cost: 200 })
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('rejects changes to patient_id on invoiced order with HTTP 409', async () => {
      await expect(
        validateOrderUpdate(88, { patient_id: 11 })
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('rejects changes to assigned clinician (doctor_id) on invoiced order with HTTP 409', async () => {
      await expect(
        validateOrderUpdate(88, { doctor_id: 6 })
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('rejects cancellation or archiving of invoiced order with HTTP 409', async () => {
      await expect(
        validateOrderUpdate(88, { status: 'cancelled' })
      ).rejects.toMatchObject({ statusCode: 409 });

      await expect(
        validateOrderUpdate(88, { status: 'archived' })
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('DELETE /api/labs/:id rejects deletion of invoiced order with HTTP 409 Conflict', async () => {
      setMockUser({ id: 1, role_name: 'Administrator', permissions: [] });
      const req = new Request('http://localhost/api/labs/88', { method: 'DELETE' });
      const res = await deleteLabById(req, { params: { id: '88' } });

      expect(res.status).toBe(409);
      const data = await res.json();
      expect(data.error).toContain('Cannot delete an invoiced lab order');
    });

    it('allows plan link/unlink update on invoiced order (does NOT throw 409)', async () => {
      // Invoiced order linking to another procedure or updating notes does not trigger 409
      const validated = await validateOrderUpdate(88, { notes: 'Updated restoration note' });
      expect(validated.id).toBe(88);
    });
  });

  // ─── 4. UNDEFINED PERMISSIONS FIX IN UNBILLED ROUTE ─────────────────────────
  describe('Fix Undefined Permissions in patients/:id/unbilled', () => {
    it('requires view_financial and rejects user with undefined view_invoices with 403', async () => {
      // User with hypothetical undefined view_invoices but no view_financial is rejected with 403
      setMockUser({ id: 5, role_name: 'Staff', permissions: ['view_invoices'] });
      const req = new Request('http://localhost/api/patients/1/unbilled');
      const res = await getPatientUnbilled(req, { params: { id: '1' } });
      expect(res.status).toBe(403);
    });

    it('allows user with view_financial permission', async () => {
      setMockUser({ id: 5, role_name: 'Accountant', permissions: ['view_financial'] });
      setMockSqlHandler(() => []);
      const req = new Request('http://localhost/api/patients/1/unbilled');
      const res = await getPatientUnbilled(req, { params: { id: '1' } });
      expect(res.status).toBe(200);
    });
  });

  // ─── 5. TREATMENT PLAN LIST, INVENTORY COST, PAYROLL & X-RAY HARDENING ──────
  describe('Treatment Plan List, Inventory, Payroll & X-Ray Authorization Hardening', () => {
    it('redacts lab order cost in GET /api/treatment-plans list endpoint when caller lacks view_financial', async () => {
      setMockUser({ id: 2, role_name: 'Dentist', permissions: ['view_treatment_plans'] });
      setMockSqlHandler((stringsOrQuery: any) => {
        const q = typeof stringsOrQuery === 'string' ? stringsOrQuery : stringsOrQuery.join('');
        if (q.includes('FROM dental_treatment_plans tp')) {
          return [{ id: 202, patient_id: 1, title: 'Plan 202', status: 'approved' }];
        }
        if (q.includes('FROM dental_lab_orders lo')) {
          return [{ id: 55, patient_id: 1, treatment_plan_id: 202, item_name: 'Crown', cost: 95.0, patient_fee: 300.0 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/treatment-plans');
      const res = await getTreatmentPlans(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.plans).toHaveLength(1);
      expect(data.plans[0].lab_orders[0].cost).toBeUndefined();
    });

    it('redacts unit_cost and selling_price in GET /api/inventory and GET /api/inventory/:id for roles lacking financial/edit_inventory permissions', async () => {
      setMockUser({ id: 3, role_name: 'Dental Assistant', permissions: ['view_inventory'] });
      setMockSqlHandler((stringsOrQuery: any) => {
        const q = typeof stringsOrQuery === 'string' ? stringsOrQuery : stringsOrQuery.join('');
        if (q.includes('COUNT(*)')) return [{ count: '1' }];
        if (q.includes('FROM dental_inventory_items')) {
          return [{ id: 10, name: 'Composite Syringe', quantity: 12, unit_cost: 40.0, selling_price: 90.0 }];
        }
        return [];
      });

      const listRes = await getInventory(new Request('http://localhost/api/inventory'));
      expect(listRes.status).toBe(200);
      const listData = await listRes.json();
      expect(listData.items[0].unit_cost).toBeUndefined();
      expect(listData.items[0].selling_price).toBeUndefined();

      const detailRes = await getInventoryById(new Request('http://localhost/api/inventory/10'), { params: { id: '10' } });
      expect(detailRes.status).toBe(200);
      const detailData = await detailRes.json();
      expect(detailData.item.unit_cost).toBeUndefined();
      expect(detailData.item.selling_price).toBeUndefined();
    });

    it('denies Dentist with only view_reports from reading all employees salaries on GET /api/payroll', async () => {
      setMockUser({ id: 2, role_name: 'Dentist', permissions: ['view_reports', 'view_patients'] });
      const req = new Request('http://localhost/api/payroll?month=10&year=2026');
      const res = await getPayroll(req);
      expect(res.status).toBe(403);
    });

    it('denies Receptionist without xray_viewer/edit_xrays from reading or uploading patient X-rays', async () => {
      setMockUser({ id: 4, role_name: 'Receptionist', permissions: ['view_patients', 'edit_patients'] });
      const getRes = await getPatientXrays(new Request('http://localhost/api/patients/1/xrays'), { params: { id: '1' } });
      expect(getRes.status).toBe(403);

      const postRes = await postPatientXrays(new Request('http://localhost/api/patients/1/xrays', { method: 'POST' }), { params: { id: '1' } });
      expect(postRes.status).toBe(403);
    });

    it('allows custom role with settings_access to configure tooth state definitions via POST /api/dental-chart/definitions', async () => {
      setMockUser({ id: 9, role_name: 'Custom - Lead Manager (#9)', permissions: ['settings_access'] });
      setMockSqlHandler(() => [{ id: 1, key: 'implant', label: 'Implant', color: '#0ea5e9' }]);

      const req = new Request('http://localhost/api/dental-chart/definitions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'implant', label: 'Implant', color: '#0ea5e9' }),
      });
      const res = await postDentalChartDefinitions(req);
      expect(res.status).toBe(200);
    });

    it('loads GET /api/reports?type=dashboard for Administrator without distinct bind parameters across SELECT and GROUP BY/ORDER BY', async () => {
      setMockUser({ id: 1, role_name: 'Administrator', permissions: [] });
      setMockSqlHandler((stringsOrQuery: any, ...values: any[]) => {
        if (Array.isArray(stringsOrQuery)) {
          const parameterizedSql = stringsOrQuery.reduce(
            (acc: string, part: string, idx: number) =>
              idx < values.length ? `${acc}${part}$${idx + 1}` : `${acc}${part}`,
            '',
          );
          if (/GROUP BY/i.test(parameterizedSql) && /AT TIME ZONE \$\d+/i.test(parameterizedSql)) {
            const tzParams = [...parameterizedSql.matchAll(/AT TIME ZONE \$(\d+)/gi)].map((m) => m[1]);
            if (new Set(tzParams).size > 1) {
              throw new Error(
                'column "dental_payments.created_at" must appear in the GROUP BY clause or be used in an aggregate function',
              );
            }
          }
          if (parameterizedSql.includes("TO_CHAR(day, 'Dy')")) {
            return [{ name: 'Fri', revenue: '1250.00' }];
          }
          if (parameterizedSql.includes("DATE_TRUNC('month'")) {
            return [{ month: '2026-10-01T00:00:00.000Z', revenue: '5000.00' }];
          }
        }
        return [];
      });

      const res = await getReports(new Request('http://localhost/api/reports?type=dashboard'));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.can_view_financial).toBe(true);
      expect(body.revenueData).toEqual([{ name: 'Fri', revenue: 1250 }]);
      expect(body.monthly_revenue).toEqual([{ month: '2026-10-01T00:00:00.000Z', revenue: '5000.00' }]);
    });

    it('masks financial metrics on GET /api/reports?type=dashboard for roles without view_financial/edit_financial and rejects unauthenticated requests', async () => {
      const unauthRes = await getReports(new Request('http://localhost/api/reports?type=dashboard'));
      expect(unauthRes.status).toBe(401);

      setMockUser({ id: 5, role_name: 'Dental Assistant', permissions: ['view_patients', 'view_appointments'] });
      setMockSqlHandler(() => []);

      const res = await getReports(new Request('http://localhost/api/reports?type=dashboard'));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.can_view_financial).toBe(false);
      expect(body.stats.revenue).toEqual({ total: 0, today: 0 });
      expect(body.monthly_revenue).toEqual([]);
      expect(body.revenueData).toEqual([]);
    });
  });
});
