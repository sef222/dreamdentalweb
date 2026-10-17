import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMockUser, setMockUser, getMockSqlHandler, setMockSqlHandler, mockSql } = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    return Promise.resolve(mockSqlHandler(stringsOrQuery, ...values));
  });
  mockSql.transaction = vi.fn(async (cbOrOps: any) => {
    if (typeof cbOrOps === 'function') {
      return cbOrOps(mockSql);
    }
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

vi.mock('../utils/auth-helper.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
    logAudit: vi.fn(async () => {}),
  };
});

vi.mock('../../utils/auth-helper.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
    logAudit: vi.fn(async () => {}),
  };
});

vi.mock('../utils/sql.js', () => ({
  default: mockSql,
}));

vi.mock('../../utils/sql.js', () => ({
  default: mockSql,
}));

vi.mock('../utils/time-service.js', () => ({
  getClinicTimezone: vi.fn(async () => 'UTC'),
  getDayRange: vi.fn(() => ({ start: '2026-10-16T00:00:00Z', end: '2026-10-16T23:59:59Z' })),
  localDatetimeToUtcIso: vi.fn((dt: string) => dt),
}));

vi.mock('../../utils/time-service.js', () => ({
  getClinicTimezone: vi.fn(async () => 'UTC'),
  localDatetimeToUtcIso: vi.fn((dt: string) => dt),
}));

vi.mock('../utils/procedure-pricing.js', () => ({
  ensureBundleWorkflowSchema: vi.fn(async () => {}),
}));

vi.mock('../../utils/procedure-pricing.js', () => ({
  ensureBundleWorkflowSchema: vi.fn(async () => {}),
}));

vi.mock('../utils/treatment-plan-schema.js', () => ({
  syncAppointmentProceduresToTreatmentPlan: vi.fn(async () => {}),
  updatePlanEstimatedCost: vi.fn(async () => {}),
}));

vi.mock('../../utils/treatment-plan-schema.js', () => ({
  syncAppointmentProceduresToTreatmentPlan: vi.fn(async () => {}),
  updatePlanEstimatedCost: vi.fn(async () => {}),
}));

vi.mock('../../utils/inventory-reconciliation.js', () => ({
  reconcileAppointmentInventory: vi.fn(async () => {}),
}));

vi.mock('../../utils/migration.js', () => ({
  runInventoryReconciliationMigration: vi.fn(async () => {}),
}));

import { GET as getAppointments, POST as createAppointment } from './route.js';
import { GET as getAppointmentById, PUT as updateAppointment } from './[id]/route.js';

describe('Appointment Procedures API & Persistence', () => {
  const adminUser = {
    id: 1,
    role_name: 'Administrator',
    permissions: ['view_appointments', 'edit_appointments', 'view_financial', 'edit_financial'],
  };

  beforeEach(() => {
    setMockUser(adminUser);
  });

  it('GET /api/appointments/[id] returns procedures with procedure_name and unit_price', async () => {
    setMockSqlHandler((stringsOrQuery: any) => {
      const q = Array.isArray(stringsOrQuery) ? stringsOrQuery.join(' ') : String(stringsOrQuery);
      if (q.includes('FROM dental_appointments a')) {
        return [{ id: 42, patient_id: 10, scheduled_at: '2026-10-16T10:00:00Z' }];
      }
      if (q.includes('FROM dental_appointment_procedures ap')) {
        return [
          {
            id: 101,
            appointment_id: 42,
            template_id: 5,
            template_name: 'Composite Filling',
            procedure_name: 'Composite Filling',
            default_cost: 150,
            unit_price: 150,
            cost: 150,
            status: 'pending',
          },
        ];
      }
      if (q.includes('FROM dental_lab_orders lo')) {
        return [];
      }
      return [];
    });

    const res = await getAppointmentById(new Request('http://localhost/api/appointments/42'), { params: { id: '42' } });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.procedures).toHaveLength(1);
    expect(body.procedures[0].procedure_name).toBe('Composite Filling');
    expect(body.procedures[0].template_name).toBe('Composite Filling');
  });

  it('PUT /api/appointments/[id] with items: [] deletes existing procedures to clear them', async () => {
    let deleted = false;
    setMockSqlHandler((stringsOrQuery: any) => {
      const q = Array.isArray(stringsOrQuery) ? stringsOrQuery.join(' ') : String(stringsOrQuery);
      if (q.includes('SELECT * FROM dental_appointments WHERE id =')) {
        return [{ id: 42, patient_id: 10, scheduled_at: '2026-10-16T10:00:00Z' }];
      }
      if (q.includes('UPDATE dental_appointments SET')) {
        return [{ id: 42, patient_id: 10, scheduled_at: '2026-10-16T10:00:00Z' }];
      }
      if (q.includes('DELETE FROM dental_appointment_procedures WHERE appointment_id =')) {
        deleted = true;
        return [];
      }
      if (q.includes('SELECT a.*,')) {
        return [{ id: 42, patient_id: 10, procedures: [] }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/appointments/42', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    });

    const res = await updateAppointment(req, { params: { id: '42' } });
    expect(res.status).toBe(200);
    expect(deleted).toBe(true);
  });

  it('PUT /api/appointments/[id] with unrelated updates (e.g. notes only) does not delete existing procedures', async () => {
    let deleteCalled = false;
    setMockSqlHandler((stringsOrQuery: any) => {
      const q = Array.isArray(stringsOrQuery) ? stringsOrQuery.join(' ') : String(stringsOrQuery);
      if (q.includes('SELECT * FROM dental_appointments WHERE id =')) {
        return [{ id: 42, patient_id: 10, scheduled_at: '2026-10-16T10:00:00Z' }];
      }
      if (q.includes('UPDATE dental_appointments SET')) {
        return [{ id: 42, patient_id: 10, notes: 'Patient requested reminder' }];
      }
      if (q.includes('DELETE FROM dental_appointment_procedures')) {
        deleteCalled = true;
        return [];
      }
      if (q.includes('SELECT a.*,')) {
        return [{ id: 42, patient_id: 10, procedures: [{ id: 1, template_id: 5 }] }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/appointments/42', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Patient requested reminder' }),
    });

    const res = await updateAppointment(req, { params: { id: '42' } });
    expect(res.status).toBe(200);
    expect(deleteCalled).toBe(false);
  });
});
