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

vi.mock('../../utils/auth-helper.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, any>>();
  return {
    ...actual,
    getAuthUser: vi.fn(async () => getMockUser()),
    logAudit: vi.fn(async () => {}),
  };
});

vi.mock('../../utils/sql.js', () => ({
  default: mockSql,
}));

vi.mock('../../utils/procedure-pricing.js', () => ({
  calculateBundlePricing: vi.fn(async (items, discount, discountType, taxRate, pricingRuleId) => {
    const calculatedItems = items.map((it: any) => {
      const qty = Number(it.quantity || 1);
      const price = Number(it.unit_price || 0);
      return {
        ...it,
        quantity: qty,
        unit_price: price,
        discounted_unit_price: price,
        total: qty * price,
      };
    });
    const subtotal = calculatedItems.reduce((acc: number, it: any) => acc + it.total, 0);
    const total = Math.max(0, subtotal - Number(discount || 0));
    return {
      items: calculatedItems,
      bundleStatuses: [],
      totals: {
        subtotal,
        manualDiscount: Number(discount || 0),
        taxAmount: 0,
        bundleDiscount: 0,
        total,
      },
    };
  }),
}));

import { POST as createInvoice } from './route';

describe('Invoice Creation Hardening & Bug Fixes', () => {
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

  it('rejects unauthorized users lacking edit_financial permission with 403', async () => {
    setMockUser({ id: 9, role_name: 'Receptionist', permissions: ['view_financial'] });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 1,
        items: [{ description: 'Exam', quantity: 1, unit_price: 100 }],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(403);
  });

  it('queries lab orders using FOR UPDATE OF lo to prevent Postgres outer join lock failure', async () => {
    let labQueryLockedSpecifically = false;
    let labOrderUpdatedWithInvoice = false;

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_clinic_settings')) {
        return [{ value: '0' }];
      }
      if (query.includes('FROM dental_lab_orders lo')) {
        if (query.includes('FOR UPDATE OF lo')) {
          labQueryLockedSpecifically = true;
        }
        return [
          {
            id: 10,
            patient_id: 2,
            status: 'received',
            invoice_id: null,
            item_name: 'PFM Crown',
            linked_invoice_number: null,
            linked_invoice_status: null,
          },
        ];
      }
      if (query.includes('pg_get_serial_sequence')) {
        return [{ id: '101' }];
      }
      if (query.includes('SELECT COALESCE(MAX(id), 0) as max_id')) {
        return [{ max_id: 50 }];
      }
      if (query.includes('WHERE invoice_number =')) {
        return [];
      }
      if (query.includes('INSERT INTO dental_invoices')) {
        return [{
          id: 101,
          invoice_number: 'INV-000101',
          patient_id: 2,
          total: '500.00',
          status: 'pending',
          created_at: new Date().toISOString(),
        }];
      }
      if (query.includes('UPDATE dental_lab_orders')) {
        labOrderUpdatedWithInvoice = true;
        return [];
      }
      if (query.includes('FROM dental_patients WHERE id =')) {
        return [{ name: 'Aisha Al-Zahra' }];
      }
      if (query.includes('as old_outstanding')) {
        return [{ old_outstanding: '0.00' }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 2,
        items: [
          {
            source_type: 'lab_order',
            source_id: 10,
            description: 'PFM Crown',
            quantity: 1,
            unit_price: 500,
          },
        ],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.invoice).toBeDefined();
    expect(data.invoice.id).toBe(101);
    expect(data.invoice.invoice_number).toBe('INV-000101');
    expect(labQueryLockedSpecifically).toBe(true);
    expect(labOrderUpdatedWithInvoice).toBe(true);
  });

  it('marks appointment procedures as invoiced atomically', async () => {
    let procsMarkedInvoiced = false;

    setMockSqlHandler((strings: any) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_clinic_settings')) {
        return [{ value: '0' }];
      }
      if (query.includes('FROM dental_appointment_procedures ap')) {
        return [
          {
            id: 25,
            appointment_id: 8,
            template_id: 3,
            template_name: 'Composite Filling',
            default_cost: 300,
            original_unit_price: 300,
            discounted_unit_price: 300,
          },
        ];
      }
      if (query.includes('pg_get_serial_sequence')) {
        return [{ id: '102' }];
      }
      if (query.includes('SELECT COALESCE(MAX(id), 0) as max_id')) {
        return [{ max_id: 50 }];
      }
      if (query.includes('WHERE invoice_number =')) {
        return [];
      }
      if (query.includes('INSERT INTO dental_invoices')) {
        return [{
          id: 102,
          invoice_number: 'INV-000102',
          patient_id: 3,
          total: '300.00',
          status: 'pending',
          created_at: new Date().toISOString(),
        }];
      }
      if (query.includes('UPDATE dental_appointment_procedures') && query.includes('is_invoiced = true')) {
        procsMarkedInvoiced = true;
        return [];
      }
      if (query.includes('FROM dental_patients WHERE id =')) {
        return [{ name: 'Khalid Ibn-Saud' }];
      }
      if (query.includes('as old_outstanding')) {
        return [{ old_outstanding: '0.00' }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 3,
        items: [
          {
            source_type: 'procedure',
            source_id: 25,
            description: 'Composite Filling',
            quantity: 1,
            unit_price: 300,
          },
        ],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(201);
    expect(procsMarkedInvoiced).toBe(true);
  });

  it('safely bumps sequence and prevents duplicate invoice numbers when sequence is desynced', async () => {
    let setvalCalled = false;
    let insertedInvoiceNumber = '';

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_clinic_settings')) {
        return [{ value: '0' }];
      }
      if (query.includes('SELECT nextval(pg_get_serial_sequence')) {
        // Sequence returns 40, but MAX(id) in table is 60!
        return [{ id: '40' }];
      }
      if (query.includes('SELECT COALESCE(MAX(id), 0) as max_id')) {
        return [{ max_id: 60 }];
      }
      if (query.includes('SELECT setval(pg_get_serial_sequence')) {
        setvalCalled = true;
        return [{ setval: 61 }];
      }
      if (query.includes('WHERE invoice_number =')) {
        // INV-000061 does not conflict
        return [];
      }
      if (query.includes('INSERT INTO dental_invoices')) {
        insertedInvoiceNumber = values[1]; // second param is invNum
        return [{
          id: 61,
          invoice_number: insertedInvoiceNumber,
          patient_id: 4,
          total: '150.00',
          status: 'pending',
          created_at: new Date().toISOString(),
        }];
      }
      if (query.includes('FROM dental_patients WHERE id =')) {
        return [{ name: 'Fatima Al-Otaibi' }];
      }
      if (query.includes('as old_outstanding')) {
        return [{ old_outstanding: '0.00' }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 4,
        items: [
          {
            description: 'Consultation',
            quantity: 1,
            unit_price: 150,
          },
        ],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(201);
    expect(setvalCalled).toBe(true);
    expect(insertedInvoiceNumber).toBe('INV-000061');
  });

  it('falls back gracefully to a non-empty description when item.description is omitted', async () => {
    let insertedDescription = '';

    setMockSqlHandler((strings: any, ...values: any[]) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_clinic_settings')) {
        return [{ value: '0' }];
      }
      if (query.includes('pg_get_serial_sequence')) {
        return [{ id: '105' }];
      }
      if (query.includes('SELECT COALESCE(MAX(id), 0) as max_id')) {
        return [{ max_id: 50 }];
      }
      if (query.includes('WHERE invoice_number =')) {
        return [];
      }
      if (query.includes('INSERT INTO dental_invoices')) {
        return [{
          id: 105,
          invoice_number: 'INV-000105',
          patient_id: 5,
          total: '200.00',
          status: 'pending',
          created_at: new Date().toISOString(),
        }];
      }
      if (query.includes('INSERT INTO dental_invoice_items')) {
        const flat = Array.isArray(values[0]) ? values[0] : values;
        insertedDescription = flat[5];
        return [];
      }
      if (query.includes('FROM dental_patients WHERE id =')) {
        return [{ name: 'Abdullah Al-Ghamdi' }];
      }
      if (query.includes('as old_outstanding')) {
        return [{ old_outstanding: '0.00' }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 5,
        items: [
          {
            procedure_name: 'Fluoride Varnish',
            quantity: 1,
            unit_price: 200,
          },
        ],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(201);
    expect(insertedDescription).toBe('Fluoride Varnish');
  });

  it('rejects invoicing a treatment plan item if linked appointment is incomplete', async () => {
    setMockSqlHandler((strings: any) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_clinic_settings')) {
        return [{ value: '0' }];
      }
      if (query.includes('FROM dental_treatment_plan_items tpi') && query.includes('pt.name as template_name')) {
        return [{
          id: 50,
          plan_id: 12,
          procedure_name: 'Root Canal',
          unit_price: 1200,
          discounted_unit_price: 1200,
        }];
      }
      if (query.includes('incompleteTpItems') || (query.includes('FROM dental_treatment_plan_items tpi') && query.includes('a.status as appt_status'))) {
        return [{ id: 50, procedure_name: 'Root Canal', appt_status: 'scheduled' }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 6,
        treatment_plan_id: 12,
        items: [
          {
            source_type: 'treatment_plan_item',
            source_id: 50,
            description: 'Root Canal',
            quantity: 1,
            unit_price: 1200,
          },
        ],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('Only items with a completed appointment can be invoiced');
  });

  it('rejects invoice creation when a lab order is already invoiced under an active invoice', async () => {
    setMockSqlHandler((strings: any) => {
      const query = Array.isArray(strings) ? strings.join('') : String(strings);

      if (query.includes('FROM dental_clinic_settings')) {
        return [{ value: '0' }];
      }
      if (query.includes('FROM dental_lab_orders lo')) {
        return [{
          id: 88,
          patient_id: 7,
          status: 'received',
          invoice_id: 500,
          item_name: 'Custom Crown',
          linked_invoice_number: 'INV-000500',
          linked_invoice_status: 'pending',
        }];
      }
      return [];
    });

    const req = new Request('http://localhost/api/financial/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        patient_id: 7,
        items: [
          {
            source_type: 'lab_order',
            source_id: 88,
            description: 'Custom Crown',
            quantity: 1,
            unit_price: 900,
          },
        ],
      }),
    });

    const res = await createInvoice(req);
    expect(res.status).toBe(409);
    const data = await res.json();
    expect(data.error).toContain('already invoiced under Invoice #INV-000500');
  });
});
