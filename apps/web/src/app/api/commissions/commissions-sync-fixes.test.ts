import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMockUser, setMockUser, getMockSqlHandler, setMockSqlHandler, mockSql } = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    return mockSqlHandler(stringsOrQuery, ...values);
  });
  mockSql.transaction = vi.fn(async (cbOrOps: any) => {
    if (typeof cbOrOps === 'function') {
      const ops = cbOrOps(mockSql);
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

import { POST as syncCommissions, syncCommissionsForInvoices } from './sync/route';

describe('Commission Sync Fixes & Multi-Period Integrity', () => {
  const authorizedUser = {
    id: 1,
    role_name: 'Administrator',
    permissions: ['edit_financial'],
  };

  beforeEach(() => {
    setMockUser(authorizedUser);
    setMockSqlHandler(() => []);
    vi.clearAllMocks();
  });

  it('Targeted invoice sync processes invoice even if commissions_processed was true', async () => {
    let insertedDoctorId: number | null = null;
    let insertedAmount: number | null = null;

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_invoices')) {
        // Targeted invoice #77 was previously marked commissions_processed = true
        return [{ id: 77, status: 'paid', appointment_id: 101, created_by: 1, total: '1000.00', created_at: '2026-09-01T10:00:00Z' }];
      }
      if (query.includes('FROM dental_invoice_items')) {
        return [{ id: 501, invoice_id: 77, appointment_id: 101, total: '1000.00' }];
      }
      if (query.includes('FROM dental_appointments WHERE id = ANY')) {
        return [{ id: 101, dentist_id: 4 }];
      }
      if (query.includes('FROM dental_payments')) {
        return [{ paid_amount: '1000.00', latest_payment_at: '2026-09-02T10:00:00Z' }];
      }
      if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
        return []; // Missing commission row
      }
      if (query.includes('FROM dental_users WHERE id')) {
        return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
      }
      if (query.includes('INSERT INTO dental_doctor_commissions')) {
        insertedDoctorId = values[0];
        insertedAmount = values[2];
        return [{ id: 1 }];
      }
      if (query.includes('UPDATE dental_invoices SET commissions_processed')) {
        return [{ id: 77 }];
      }
      return [];
    });

    const count = await syncCommissionsForInvoices([77]);
    expect(count).toBe(1);
    expect(insertedDoctorId).toBe(4);
    expect(insertedAmount).toBe(200.0);
  });

  it('Resolves procedure template override when item has appointment_id', async () => {
    let appliedRate: number | null = null;
    let calculatedAmount: number | null = null;

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_invoices')) {
        return [{ id: 80, status: 'paid', appointment_id: 200, created_by: 1, total: '1000.00' }];
      }
      if (query.includes('FROM dental_invoice_items')) {
        // Line item has appointment_id AND source_type='procedure', but NO template_id on the invoice item record itself
        return [{
          id: 601,
          invoice_id: 80,
          appointment_id: 200,
          source_type: 'procedure',
          source_id: 301,
          template_id: null,
          total: '1000.00'
        }];
      }
      if (query.includes('FROM dental_appointments WHERE id = ANY')) {
        return [{ id: 200, dentist_id: 5 }];
      }
      if (query.includes('FROM dental_appointment_procedures ap')) {
        // Query to dental_appointment_procedures provides template_id = 45
        return [{ appointment_id: 200, template_id: 45, dentist_id: 5 }];
      }
      if (query.includes('FROM dental_payments')) {
        return [{ paid_amount: '1000.00', latest_payment_at: '2026-10-01T10:00:00Z' }];
      }
      if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
        return [];
      }
      if (query.includes('FROM dental_users WHERE id')) {
        return [{ commission_rate: '10.00', commission_mode: 'percentage' }]; // Base rate 10%
      }
      if (query.includes('FROM dental_procedure_commissions')) {
        return [{ commission_rate: '30.00' }]; // Procedure template #45 override rate 30%
      }
      if (query.includes('INSERT INTO dental_doctor_commissions')) {
        calculatedAmount = values[2];
        appliedRate = values[3];
        return [{ id: 1 }];
      }
      return [];
    });

    const count = await syncCommissionsForInvoices([80]);
    expect(count).toBe(1);
    expect(appliedRate).toBe(30.0); // Override rate 30% applied, not doctor's default 10%
    expect(calculatedAmount).toBe(300.0);
  });

  it('Resolves doctor from invoice-level treatment_plan_id when item.treatment_plan_id is null', async () => {
    let insertedDoctorId: number | null = null;
    let insertedAmount: number | null = null;

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_invoices')) {
        // Invoice is linked to treatment plan #88
        return [{ id: 85, status: 'paid', appointment_id: null, treatment_plan_id: 88, created_by: 99, total: '500.00' }];
      }
      if (query.includes('FROM dental_invoice_items')) {
        // Line item has no appointment_id or treatment_plan_id directly
        return [{ id: 602, invoice_id: 85, appointment_id: null, treatment_plan_id: null, total: '500.00' }];
      }
      if (query.includes('FROM dental_treatment_plans WHERE id')) {
        return [{ dentist_id: 9, approved_by: null }];
      }
      if (query.includes('FROM dental_payments')) {
        return [{ paid_amount: '500.00', latest_payment_at: '2026-10-05T10:00:00Z' }];
      }
      if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
        return [];
      }
      if (query.includes('FROM dental_users WHERE id')) {
        return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
      }
      if (query.includes('INSERT INTO dental_doctor_commissions')) {
        insertedDoctorId = values[0];
        insertedAmount = values[2];
        return [{ id: 1 }];
      }
      return [];
    });

    const count = await syncCommissionsForInvoices([85]);
    expect(count).toBe(1);
    expect(insertedDoctorId).toBe(9); // Resolved from invoice.treatment_plan_id
    expect(insertedAmount).toBe(100.0);
  });

  it('Multi-row commission idempotency accurately sums multiple historical rows without LIMIT 1', async () => {
    let updatedPendingAmount: number | null = null;
    let updateExecuted = false;

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_invoices')) {
        return [{ id: 90, status: 'paid', appointment_id: 105, created_by: 1, total: '1000.00' }];
      }
      if (query.includes('FROM dental_invoice_items')) {
        return [{ id: 701, invoice_id: 90, appointment_id: 105, total: '1000.00' }];
      }
      if (query.includes('FROM dental_appointments WHERE id = ANY')) {
        return [{ id: 105, dentist_id: 2 }];
      }
      if (query.includes('FROM dental_payments')) {
        return [{ paid_amount: '1000.00', latest_payment_at: '2026-10-10T10:00:00Z' }];
      }
      if (query.includes('FROM dental_doctor_commissions') && query.includes('invoice_item_id')) {
        // Item already has TWO rows: a historical finalized 'paid' row of $100 and a 'pending' row of $50 (Total recorded = $150)
        return [
          { id: 10, commission_amount: '100.00', status: 'paid' },
          { id: 11, commission_amount: '50.00', status: 'pending' },
        ];
      }
      if (query.includes('FROM dental_users WHERE id')) {
        return [{ commission_rate: '20.00', commission_mode: 'percentage' }]; // Total full commission = 200.00
      }
      if (query.includes('UPDATE dental_doctor_commissions') && query.includes('commission_amount')) {
        updateExecuted = true;
        updatedPendingAmount = values[0];
        return [{ id: 11 }];
      }
      return [];
    });

    const count = await syncCommissionsForInvoices([90]);
    expect(count).toBe(0); // 0 new inserts, 1 update
    expect(updateExecuted).toBe(true);
    // Total commission is 200. Total previously recorded was 150 (100 paid + 50 pending).
    // Delta is 50. Pending row updated from 50 to (50 + 50) = 100.
    expect(updatedPendingAmount).toBe(100.0);
  });

  it('Falls back to invoice created_at when dental_payments has no payment records', async () => {
    let insertedCreatedAt: string | null = null;

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_invoices')) {
        // Paid at creation in August 2026, no separate dental_payments rows
        return [{
          id: 95,
          status: 'paid',
          appointment_id: 106,
          created_by: 1,
          total: '500.00',
          created_at: '2026-08-15T12:00:00Z',
        }];
      }
      if (query.includes('FROM dental_invoice_items')) {
        return [{ id: 702, invoice_id: 95, appointment_id: 106, total: '500.00' }];
      }
      if (query.includes('FROM dental_appointments WHERE id = ANY')) {
        return [{ id: 106, dentist_id: 3 }];
      }
      if (query.includes('FROM dental_payments')) {
        return []; // No payment rows
      }
      if (query.includes('FROM dental_doctor_commissions') && query.includes('invoice_item_id')) {
        return [];
      }
      if (query.includes('FROM dental_users WHERE id')) {
        return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
      }
      if (query.includes('INSERT INTO dental_doctor_commissions')) {
        // values: [doctorId, itemId, commissionAmount, baseRate, status, createdAt]
        insertedCreatedAt = values[4];
        return [{ id: 1 }];
      }
      return [];
    });

    const count = await syncCommissionsForInvoices([95]);
    expect(count).toBe(1);
    expect(insertedCreatedAt).toBe('2026-08-15T12:00:00Z');
  });

  it('POST /api/commissions/sync parses request body and passes target options', async () => {
    let receivedQuery = '';
    let receivedValues: any[] = [];

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);
      receivedQuery = query;
      receivedValues = values;
      if (query.includes('FROM dental_invoices')) {
        return [];
      }
      return [];
    });

    const req = new Request('http://localhost/api/commissions/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month: 9, year: 2026 }),
    });

    const res = await syncCommissions(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.count).toBe(0);
    // Verify month and year query branch was executed with parameterized values
    expect(receivedQuery).toContain('EXTRACT(MONTH FROM created_at)');
    expect(receivedQuery).toContain('EXTRACT(YEAR FROM created_at)');
    expect(receivedValues).toContain(9);
    expect(receivedValues).toContain(2026);
  });
});
