import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMockUser, setMockUser, getMockSqlHandler, setMockSqlHandler, mockSql } = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    return Promise.resolve(mockSqlHandler(stringsOrQuery, ...values));
  });
  mockSql.transaction = vi.fn(async (cbOrOps: any) => {
    if (typeof cbOrOps === 'function') {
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

vi.mock('../utils/sql.js', () => ({
  default: mockSql,
}));

import { GET as getPayroll } from './route';
import { runCommissionsHardeningMigration, resetCommissionsMigrationState } from '../utils/migration';

describe('Commission Breakdown Query and Persistence Hardening', () => {
  const authorizedUser = {
    id: 1,
    role_name: 'Administrator',
    permissions: ['view_financial', 'edit_financial'],
  };

  beforeEach(() => {
    resetCommissionsMigrationState();
    setMockUser(authorizedUser);
    setMockSqlHandler(() => []);
    vi.clearAllMocks();
  });

  it('ensures GET /api/payroll does NOT select non-existent ii.template_id', async () => {
    let capturedQuery = '';

    setMockSqlHandler((strings: any) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);
      if (query.includes('FROM dental_clinic_settings')) return [{ value: 'Asia/Riyadh' }];
      if (query.includes('FROM dental_users u')) {
        return [{ id: 4, first_name: 'Fatima', last_name: 'Nasser', role_name: 'Dentist', employment_type: 'FULL_TIME', base_salary: '6000.00', commission_mode: 'percentage' }];
      }
      if (query.includes('FROM dental_payroll_sheets')) return [];
      if (query.includes('SUM(commission_amount) as total')) return [{ doctor_id: 4, total: '750.00' }];
      if (query.includes('FROM dental_attendance_logs')) return [];
      if (query.includes('FROM dental_doctor_commissions c') && query.includes('LEFT JOIN dental_invoice_items')) {
        capturedQuery = query;
        return [
          {
            id: 55,
            doctor_id: 4,
            invoice_item_id: 42,
            commission_amount: '750.00',
            commission_rate: '50.00',
            status: 'pending',
            voided_at: null,
            void_reason: null,
            reversal_of_id: null,
            created_at: new Date('2026-10-16T10:00:00Z'),
            updated_at: new Date('2026-10-16T10:00:00Z'),
            item_description: 'Root Canal (Premolar)',
            source_type: 'procedure',
            source_id: 42,
            appointment_id: 15,
            treatment_plan_id: null,
            item_total: '1500.00',
            invoice_id: 42,
            invoice_number: 'INV-1042',
            invoice_status: 'paid',
            invoice_total: '1667.50',
            invoice_paid_amount: '1667.50',
            invoice_lab_costs: '0.00',
            lab_order_id: null,
            lab_item_name: null,
            lab_name: null,
            lab_patient_fee: null,
            lab_cost: null,
          },
        ];
      }
      return [];
    });

    const req = new Request('http://localhost/api/payroll?month=10&year=2026');
    const res = await getPayroll(req);
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(capturedQuery).not.toContain('ii.template_id');
    expect(data.payrolls).toHaveLength(1);
    const emp = data.payrolls[0];
    expect(emp.commission_breakdown).toHaveLength(1);
    expect(emp.commission_breakdown[0].description).toBe('Root Canal (Premolar)');
    expect(emp.commission_breakdown[0].payable_amount).toBe(750.0);
    expect(emp.commission_summary.entry_count).toBe(1);
  });

  it('runCommissionsHardeningMigration executes ALTER TABLE for voided_at, void_reason, and reversal_of_id', async () => {
    let executedSql = '';

    setMockSqlHandler((strings: any) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);
      if (query.includes('ALTER TABLE dental_doctor_commissions')) {
        executedSql = query;
      }
      return [];
    });

    const success = await runCommissionsHardeningMigration();
    expect(success).toBe(true);
    expect(executedSql).toContain('ADD COLUMN IF NOT EXISTS voided_at');
    expect(executedSql).toContain('ADD COLUMN IF NOT EXISTS void_reason');
    expect(executedSql).toContain('ADD COLUMN IF NOT EXISTS reversal_of_id');
  });
});
