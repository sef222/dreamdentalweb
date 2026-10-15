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

vi.mock('./utils/auth-helper.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
    logAudit: vi.fn(async () => {}),
  };
});

vi.mock('./utils/sql.js', () => ({
  default: mockSql,
}));

import { POST as syncCommissions } from './commissions/sync/route';
import { GET as getPayroll, POST as savePayroll } from './payroll/route';
import { POST as createPayment } from './financial/payments/route';

describe('Commission Attribution & Sync Hardening (Phase 2)', () => {
  beforeEach(() => {
    setMockUser(null);
    setMockSqlHandler(() => []);
    vi.clearAllMocks();
  });

  describe('Authorization boundaries', () => {
    it('returns 401 when caller is unauthenticated', async () => {
      setMockUser(null);
      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(401);
    });

    it('returns 403 when caller lacks edit_financial', async () => {
      setMockUser({ id: 10, role_name: 'Doctor', permissions: ['view_financial'] });
      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(403);
    });
  });

  describe('Doctor attribution rules & creator fallback elimination', () => {
    const authorizedUser = {
      id: 1,
      role_name: 'Office Manager',
      permissions: ['edit_financial'],
    };

    it('MECHANICAL BUG FIX: Never falls back to invoice creator (inv.created_by) when doctor is unassigned', async () => {
      setMockUser(authorizedUser);

      const insertedCommissions: any[] = [];
      const updatedInvoices: any[] = [];

      // Invoice created by User #1 (who happens to have a commission rate), but line item has no linked doctor
      const mockInvoice = {
        id: 55,
        status: 'paid',
        appointment_id: null,
        created_by: 1, // Invoice creator (admin / office manager)
      };

      const mockItems = [
        {
          id: 101,
          invoice_id: 55,
          source_type: 'lab_order',
          source_id: 230,
          appointment_id: null,
          treatment_plan_id: null,
          template_id: null,
          total: '10000.00',
        },
      ];

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [mockInvoice];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return mockItems;
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return []; // No previous commission
        }
        if (query.includes('FROM dental_users WHERE id')) {
          // If User #1 were queried:
          return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedCommissions.push(query);
          return [{ id: 999 }];
        }
        if (query.includes('UPDATE dental_invoices SET commissions_processed')) {
          updatedInvoices.push(55);
          return [{ id: 55 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      // Zero commissions attributed because line item had no assigned clinical provider
      expect(data.count).toBe(0);
      expect(insertedCommissions).toHaveLength(0);
      // Invoice is still cleanly marked processed inside transaction
      expect(updatedInvoices).toContain(55);
    });

    it('correctly attributes commission to performing dentist from linked appointment', async () => {
      setMockUser(authorizedUser);

      let insertedDoctorId: number | null = null;
      let insertedAmount: number | null = null;
      let insertedRate: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 10, status: 'paid', appointment_id: 100, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 501,
              invoice_id: 10,
              appointment_id: 100,
              source_type: 'procedure',
              source_id: 200,
              template_id: 15,
              total: '1000.00',
            },
          ];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 100, dentist_id: 4 }]; // Dentist #4 performed the procedure
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '25.00', commission_mode: 'percentage' }];
        }
        if (query.includes('FROM dental_procedure_commissions')) {
          return []; // No template override
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedDoctorId = values[0];
          insertedAmount = values[2];
          insertedRate = values[3];
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_invoices SET commissions_processed')) {
          return [{ id: 10 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(1);
      expect(insertedDoctorId).toBe(4); // Credited to Dentist #4, NOT creator #1
      expect(insertedRate).toBe(25.0);
      expect(insertedAmount).toBe(250.0);
    });

    it('resolves doctor from procedure source_id when item appointment_id is absent', async () => {
      setMockUser(authorizedUser);

      let insertedDoctorId: number | null = null;
      let insertedAmount: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 11, status: 'paid', appointment_id: null, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 502,
              invoice_id: 11,
              appointment_id: null,
              source_type: 'procedure',
              source_id: 300,
              template_id: null,
              total: '500.00',
            },
          ];
        }
        if (query.includes('FROM dental_appointment_procedures ap')) {
          return [{ appointment_id: 105, template_id: 8, dentist_id: 3 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '15.00', commission_mode: 'percentage' }];
        }
        if (query.includes('FROM dental_procedure_commissions')) {
          return [];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedDoctorId = values[0];
          insertedAmount = values[2];
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(1);
      expect(insertedDoctorId).toBe(3); // Credited to Dentist #3
      expect(insertedAmount).toBe(75.0); // 15% of 500
    });

    it('resolves doctor from treatment plan item link', async () => {
      setMockUser(authorizedUser);

      let insertedDoctorId: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 12, status: 'paid', appointment_id: null, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 503,
              invoice_id: 12,
              appointment_id: null,
              source_type: 'treatment_plan_item',
              source_id: 400,
              template_id: null,
              total: '800.00',
            },
          ];
        }
        if (query.includes('FROM dental_treatment_plan_items tpi')) {
          return [{ template_id: 9, appointment_id: null, plan_dentist_id: 2, approved_by: null, appt_dentist_id: null }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
        }
        if (query.includes('FROM dental_procedure_commissions')) {
          return [];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedDoctorId = values[0];
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(1);
      expect(insertedDoctorId).toBe(2);
    });

    it('applies procedure-specific commission rate override from dental_procedure_commissions', async () => {
      setMockUser(authorizedUser);

      let appliedRate: number | null = null;
      let calculatedAmount: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 13, status: 'paid', appointment_id: 101, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 504,
              invoice_id: 13,
              appointment_id: 101,
              template_id: 50,
              total: '1000.00',
            },
          ];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 101, dentist_id: 5 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '15.00', commission_mode: 'percentage' }]; // Base rate 15%
        }
        if (query.includes('FROM dental_procedure_commissions')) {
          return [{ commission_rate: '35.00' }]; // Special procedure override 35%
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          calculatedAmount = values[2];
          appliedRate = values[3];
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);

      expect(appliedRate).toBe(35.0); // 35% override used instead of base 15%
      expect(calculatedAmount).toBe(350.0);
    });

    it('skips commission when doctor commission_mode is "none" or rate is zero', async () => {
      setMockUser(authorizedUser);

      let insertCount = 0;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 14, status: 'paid', appointment_id: 102, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 505,
              invoice_id: 14,
              appointment_id: 102,
              total: '1000.00',
            },
          ];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 102, dentist_id: 6 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '20.00', commission_mode: 'none' }]; // Salary only, no commission
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertCount++;
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(0);
      expect(insertCount).toBe(0);
    });
  });

  describe('Idempotency, Concurrency & Two-Decimal Rounding', () => {
    const authorizedUser = {
      id: 1,
      role_name: 'Administrator',
      permissions: [],
    };

    it('ensures repeated sync calls are idempotent and create zero duplicate commissions', async () => {
      setMockUser(authorizedUser);

      let syncCall = 1;
      let insertedCount = 0;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          // On 1st run: invoice is unprocessed
          // On 2nd run: invoice is already marked commissions_processed = true, so query returns empty
          if (syncCall === 1) {
            return [{ id: 20, status: 'paid', appointment_id: 103, created_by: 1 }];
          }
          return [];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [{ id: 506, invoice_id: 20, appointment_id: 103, total: '500.00' }];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 103, dentist_id: 2 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          if (syncCall === 1) return [];
          return [{ id: 1 }]; // Already exists
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedCount++;
          return [{ id: 1 }];
        }
        return [];
      });

      // First sync call
      const req1 = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res1 = await syncCommissions(req1);
      const data1 = await res1.json();
      expect(data1.count).toBe(1);
      expect(insertedCount).toBe(1);

      // Second sync call immediately after
      syncCall = 2;
      const req2 = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res2 = await syncCommissions(req2);
      const data2 = await res2.json();
      expect(data2.count).toBe(0);
      expect(insertedCount).toBe(1); // Still exactly 1, no duplicate credit
    });

    it('rounds commission amounts strictly to 2 decimal places to prevent penny drift', async () => {
      setMockUser(authorizedUser);

      let insertedAmount: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 21, status: 'paid', appointment_id: 104, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          // Total $33.33 at 15% rate: (33.33 * 0.15) = 4.9995 -> should round cleanly to 5.00
          return [{ id: 507, invoice_id: 21, appointment_id: 104, total: '33.33' }];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 104, dentist_id: 2 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '15.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedAmount = values[2];
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);

      expect(insertedAmount).toBe(5.0);
    });

    it('executes commission inserts and invoice status update atomically in sql.transaction', async () => {
      setMockUser(authorizedUser);

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 22, status: 'paid', appointment_id: 105, created_by: 1 }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [{ id: 508, invoice_id: 22, appointment_id: 105, total: '100.00' }];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 105, dentist_id: 2 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '10.00', commission_mode: 'percentage' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);

      // Verify that mockSql.transaction was invoked to guard the invoice's writes
      expect(mockSql.transaction).toHaveBeenCalled();
    });
  });

  describe('Approved Policy 1: Lab Order Commission Net Base & Clinician Attribution', () => {
    const authorizedUser = {
      id: 1,
      role_name: 'Administrator',
      permissions: ['edit_financial'],
    };

    it('calculates commission on net base (patient_fee - lab_cost) and credits only lo.doctor_id', async () => {
      setMockUser(authorizedUser);

      let insertedDoctorId: number | null = null;
      let insertedAmount: number | null = null;
      let insertedRate: number | null = null;

      // Invoice with lab order: patient_fee = 500.00, lab cost = 200.00 -> net base = 300.00
      // lo.doctor_id = 7 (Clinician). Treatment plan lead dentist is Dr. #2.
      // Clinician #7 has 20% commission rate. Expected commission = 300.00 * 20% = 60.00
      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 30, status: 'paid', appointment_id: null, created_by: 99, total: '500.00' }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 601,
              invoice_id: 30,
              source_type: 'lab_order',
              source_id: 88,
              appointment_id: null,
              treatment_plan_id: 12, // Treatment plan lead is Dr. #2
              total: '500.00',
            },
          ];
        }
        if (query.includes('FROM dental_lab_orders')) {
          return [{ id: 88, doctor_id: 7, patient_fee: '500.00', cost: '200.00' }];
        }
        if (query.includes('FROM dental_doctor_commissions')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          // Dr. #7
          return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedDoctorId = values[0];
          insertedAmount = values[2];
          insertedRate = values[3];
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_invoices SET commissions_processed')) {
          return [{ id: 30 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(1);
      // Credited to lo.doctor_id (#7), NOT treatment plan lead (#2) and NOT creator (#99)
      expect(insertedDoctorId).toBe(7);
      expect(insertedRate).toBe(20.0);
      // Base was (500 - 200) = 300; 20% of 300 = 60.00
      expect(insertedAmount).toBe(60.0);
    });

    it('generates zero commission if patient_fee <= lab_cost (net base <= 0)', async () => {
      setMockUser(authorizedUser);

      let insertCalled = false;

      // Lab order with patient_fee = 300, cost = 350 (clinic lost money or at-cost)
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 31, status: 'paid', appointment_id: null, created_by: 99, total: '300.00' }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [{ id: 602, invoice_id: 31, source_type: 'lab_order', source_id: 89, total: '300.00' }];
        }
        if (query.includes('FROM dental_lab_orders')) {
          return [{ id: 89, doctor_id: 7, patient_fee: '300.00', cost: '350.00' }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertCalled = true;
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(0);
      expect(insertCalled).toBe(false);
    });
  });

  describe('Approved Policy 2: Invoice Header Discount Absorption', () => {
    const authorizedUser = {
      id: 1,
      role_name: 'Administrator',
      permissions: ['edit_financial'],
    };

    it('calculates doctor commission from line-item amount, ignoring invoice header discount', async () => {
      setMockUser(authorizedUser);

      let insertedAmount: number | null = null;

      // Invoice total = 400.00 (has $100 header discount absorbed by clinic)
      // Line item amount = 500.00
      // Doctor #3 rate = 20%
      // Doctor receives commission on full line item 500.00 = 100.00 (not discounted 400.00 * 20% = 80.00)
      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 32, status: 'paid', appointment_id: 110, created_by: 99, total: '400.00' }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            {
              id: 603,
              invoice_id: 32,
              appointment_id: 110,
              source_type: 'procedure',
              source_id: 777,
              total: '500.00',
            },
          ];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 110, dentist_id: 3 }];
        }
        if (query.includes('FROM dental_doctor_commissions WHERE invoice_item_id')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedAmount = values[2];
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);

      // Full 100.00 commission calculated from 500.00 line item (clinic absorbed the header discount)
      expect(insertedAmount).toBe(100.0);
    });
  });

  describe('Approved Policy 3: Partial-Payment Waterfall & Lab Cost Recovery', () => {
    const authorizedUser = {
      id: 1,
      role_name: 'Administrator',
      permissions: ['edit_financial'],
    };

    it('withholds commissions until collections recover lab costs in full', async () => {
      setMockUser(authorizedUser);

      let insertCalled = false;

      // Invoice total: 800.00. Lab cost: 100.00.
      // Payment recorded: only 80.00 cash collected so far (less than lab cost of 100.00)
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 33, status: 'partial', appointment_id: 120, created_by: 99, total: '800.00' }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            { id: 604, invoice_id: 33, appointment_id: 120, total: '500.00' },
            { id: 605, invoice_id: 33, source_type: 'lab_order', source_id: 95, total: '300.00' },
          ];
        }
        if (query.includes('FROM dental_payments')) {
          return [{ paid_amount: '80.00' }]; // $80 paid < $100 lab cost
        }
        if (query.includes('FROM dental_lab_orders')) {
          return [{ id: 95, doctor_id: 8, patient_fee: '300.00', cost: '100.00' }];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 120, dentist_id: 4 }];
        }
        if (query.includes('FROM dental_doctor_commissions')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertCalled = true;
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      // Zero commissions accrued because $80 cash collected has not yet recovered $100 lab cost
      expect(data.count).toBe(0);
      expect(insertCalled).toBe(false);
    });

    it('accrues commissions proportionally once lab costs are recovered', async () => {
      setMockUser(authorizedUser);

      const insertedAmounts: Record<number, number> = {};

      // Invoice total: 800.00. Lab cost: 100.00.
      // Payment recorded: 450.00 cash collected.
      // Waterfall:
      // 1. Lab cost recovered in full = 100.00.
      // 2. Remaining cash for commission pool = 450.00 - 100.00 = 350.00.
      // 3. Total non-lab pool = 800.00 - 100.00 = 700.00.
      // 4. Fraction collected = 350.00 / 700.00 = 50% (0.50).
      //
      // Item 1: Procedure $500.00, Dr. #4 (rate 20%). Full = 100.00 -> Accrued at 50% = 50.00.
      // Item 2: Lab order Net Base $200.00 ($300 - $100), Dr. #8 (rate 10%). Full = 20.00 -> Accrued at 50% = 10.00.
      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices')) {
          return [{ id: 34, status: 'partial', appointment_id: 121, created_by: 99, total: '800.00' }];
        }
        if (query.includes('FROM dental_invoice_items')) {
          return [
            { id: 606, invoice_id: 34, appointment_id: 121, total: '500.00' },
            { id: 607, invoice_id: 34, source_type: 'lab_order', source_id: 96, total: '300.00' },
          ];
        }
        if (query.includes('FROM dental_payments')) {
          return [{ paid_amount: '450.00' }];
        }
        if (query.includes('FROM dental_lab_orders')) {
          return [{ id: 96, doctor_id: 8, patient_fee: '300.00', cost: '100.00' }];
        }
        if (query.includes('FROM dental_appointments WHERE id = ANY')) {
          return [{ id: 121, dentist_id: 4 }];
        }
        if (query.includes('FROM dental_doctor_commissions')) {
          return [];
        }
        if (query.includes('FROM dental_users WHERE id')) {
          const docId = values[0];
          if (docId === 4) return [{ commission_rate: '20.00', commission_mode: 'percentage' }];
          if (docId === 8) return [{ commission_rate: '10.00', commission_mode: 'percentage' }];
          return [{ commission_rate: '10.00', commission_mode: 'percentage' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          const docId = values[0];
          const amt = values[2];
          insertedAmounts[docId] = amt;
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/commissions/sync', { method: 'POST' });
      const res = await syncCommissions(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.count).toBe(2);
      // Dr. #4 receives 50% of 100.00 = 50.00
      expect(insertedAmounts[4]).toBe(50.0);
      // Dr. #8 receives 50% of 20.00 = 10.00
      expect(insertedAmounts[8]).toBe(10.0);
    });
  });

  describe('Phase 4: Employee Commission Breakdown & Payroll Finalization', () => {
    const authorizedUser = {
      id: 1,
      role_name: 'Administrator',
      permissions: ['view_financial', 'edit_financial'],
    };

    it('GET /api/payroll returns traceable commission_breakdown and commission_summary reconciling payable totals and excluding voided rows', async () => {
      setMockUser(authorizedUser);

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_clinic_settings')) return [{ value: 'Asia/Riyadh' }];
        if (query.includes('FROM dental_users u')) {
          return [{ id: 2, first_name: 'Sara', last_name: 'Al-Mansoor', role_name: 'Dentist', employment_type: 'FULL_TIME', base_salary: '5000.00', commission_mode: 'flat_rate' }];
        }
        if (query.includes('FROM dental_payroll_sheets')) return [];
        if (query.includes('SUM(commission_amount) as total')) return [{ doctor_id: 2, total: '225.00' }];
        if (query.includes('FROM dental_attendance_logs')) return [];
        if (query.includes('FROM dental_doctor_commissions c') && query.includes('LEFT JOIN dental_invoice_items')) {
          return [
            {
              id: 1001, doctor_id: 2, invoice_item_id: 501, commission_amount: '250.00', commission_rate: '25.00',
              status: 'pending', source_type: 'procedure', source_id: 88, item_description: 'Root Canal #16',
              item_total: '1000.00', invoice_id: 70, invoice_number: 'INV-000070', invoice_status: 'paid',
              invoice_total: '1000.00', invoice_paid_amount: '1000.00', invoice_lab_costs: '0.00', created_at: '2026-10-10T10:00:00Z',
            },
            {
              id: 1002, doctor_id: 2, invoice_item_id: 502, commission_amount: '50.00', commission_rate: '25.00',
              status: 'voided', void_reason: 'Invoice cancelled', source_type: 'procedure', source_id: 89,
              item_description: 'Scaling', item_total: '200.00', invoice_id: 71, invoice_number: 'INV-000071',
              invoice_status: 'cancelled', invoice_total: '200.00', invoice_paid_amount: '0.00', invoice_lab_costs: '0.00', created_at: '2026-10-11T10:00:00Z',
            },
            {
              id: 1003, doctor_id: 2, invoice_item_id: 503, commission_amount: '-25.00', commission_rate: '25.00',
              status: 'reversed', reversal_of_id: 950, void_reason: 'Reversal: invoice cancelled after payroll payout',
              source_type: 'lab_order', source_id: 12, lab_order_id: 12, lab_item_name: 'Zirconia Crown',
              lab_patient_fee: '300.00', lab_cost: '200.00', item_total: '300.00', invoice_id: 65, invoice_number: 'INV-000065',
              invoice_status: 'cancelled', invoice_total: '300.00', invoice_paid_amount: '300.00', invoice_lab_costs: '200.00', created_at: '2026-10-12T10:00:00Z',
            },
          ];
        }
        return [];
      });

      const req = new Request('http://localhost/api/payroll?month=10&year=2026');
      const res = await getPayroll(req);
      expect(res.status).toBe(200);
      const data = await res.json();

      expect(data.payrolls).toHaveLength(1);
      const emp = data.payrolls[0];
      expect(emp.commissions).toBe(225.0);
      expect(emp.commission_summary).toEqual({
        payable_total: 225.0,
        accrued_gross: 250.0,
        reversals_total: -25.0,
        voided_total: 50.0,
        entry_count: 3,
      });
      expect(emp.commission_breakdown).toHaveLength(3);
      expect(emp.commission_breakdown[2].commissionable_base).toBe(100.0);
      expect(emp.commission_breakdown[2].lab_cost_deduction).toBe(200.0);
    });

    it('POST /api/payroll atomically updates pending commissions to "paid" when payroll sheet is finalized', async () => {
      setMockUser(authorizedUser);
      let updatedCommissionsStatus = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_clinic_settings')) return [{ value: 'Asia/Riyadh' }];
        if (query.includes('FROM dental_payroll_sheets')) return [];
        if (query.includes('INSERT INTO dental_payroll_sheets')) {
          return [{ id: 10, user_id: 2, month: 10, year: 2026, status: 'paid' }];
        }
        if (query.includes("UPDATE dental_doctor_commissions") && query.includes("SET status = 'paid'")) {
          updatedCommissionsStatus = true;
          return [];
        }
        return [];
      });

      const req = new Request('http://localhost/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: 2, month: 10, year: 2026, base_salary: 5000, late_deductions: 0, overtime_bonus: 0, net_payout: 5225, status: 'paid',
        }),
      });
      const res = await savePayroll(req);
      expect(res.status).toBe(200);
      expect(updatedCommissionsStatus).toBe(true);
    });
  });
});
