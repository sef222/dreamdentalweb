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

vi.mock('./utils/migration.js', () => ({
  checkLabOrderPlanLinkEnabled: vi.fn(() => true),
  runLabOrderPlanLinkMigration: vi.fn(async () => true),
}));

import { PUT as updateInvoice, POST as createInvoice } from './financial/invoices/route';
import { POST as createPayment } from './financial/payments/route';
import { PUT as updateAppointment } from './appointments/[id]/route';
import { validateOrderUpdate, linkLabOrderToPlan, unlinkLabOrder, createLabOrder } from './utils/lab-orders-data';
import { DELETE as deleteLabOrder } from './labs/[id]/route';
import { PUT as updateTreatmentPlan, DELETE as deleteTreatmentPlan } from './treatment-plans/[id]/route';

describe('Business & Data Integrity Hardening (Phases 3, 4, 5)', () => {
  const authorizedUser = {
    id: 1,
    role_name: 'Administrator',
    permissions: ['edit_financial', 'edit_appointments', 'edit_labs', 'view_treatment_plans', 'view_financial'],
  };

  beforeEach(() => {
    setMockUser(authorizedUser);
    setMockSqlHandler(() => []);
    vi.clearAllMocks();
  });

  describe('Policy 4: Commission Reversal on Invoice Cancellation', () => {
    it('marks unpaid commissions as voided with timestamp and reason, never hard-deleting them', async () => {
      let voidedId: number | null = null;
      let voidReason: string | null = null;
      let deleteCalled = false;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices WHERE id =')) {
          return [{ id: 40, status: 'pending', appointment_id: 100 }];
        }
        if (query.includes('FROM dental_payments')) {
          return [{ paid_amount: '0.00', payment_count: 0 }];
        }
        if (query.includes('FROM dental_doctor_commissions c')) {
          // One unpaid commission
          return [
            {
              id: 901,
              doctor_id: 5,
              invoice_item_id: 120,
              commission_amount: '150.00',
              commission_rate: '20.00',
              status: 'pending',
              created_at: new Date('2026-10-01T10:00:00Z'),
            },
          ];
        }
        if (query.includes('FROM dental_payroll_sheets')) {
          // No approved or paid payroll sheet for Dr. #5 in October 2026
          return [];
        }
        if (query.includes('DELETE FROM dental_doctor_commissions')) {
          deleteCalled = true;
          return [];
        }
        if (query.includes('UPDATE dental_doctor_commissions')) {
          voidedId = values[0];
          return [{ id: 901 }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          return [{ id: 40, status: 'cancelled' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 40, action: 'cancel' }),
      });

      const res = await updateInvoice(req);
      expect(res.status).toBe(200);

      // Verify commission was marked voided, NOT deleted
      expect(deleteCalled).toBe(false);
      expect(voidedId).toBe(901);
    });

    it('creates linked negative reversal row in open payroll when commission was already disbursed', async () => {
      let insertedReversalDoctorId: number | null = null;
      let insertedReversalAmount: number | null = null;
      let insertedReversalOfId: number | null = null;
      let insertedStatus: string | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices WHERE id =')) {
          return [{ id: 41, status: 'paid', appointment_id: null }];
        }
        if (query.includes('FROM dental_payments')) {
          return [{ paid_amount: '0.00', payment_count: 0 }]; // Refunded payments
        }
        if (query.includes('FROM dental_doctor_commissions c')) {
          return [
            {
              id: 902,
              doctor_id: 6,
              invoice_item_id: 121,
              commission_amount: '200.00',
              commission_rate: '25.00',
              status: 'paid',
              created_at: new Date('2026-09-15T10:00:00Z'),
            },
          ];
        }
        if (query.includes('FROM dental_payroll_sheets')) {
          // Payroll for September 2026 was already APPROVED and PAID
          return [{ user_id: 6, month: 9, year: 2026, status: 'paid' }];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertedReversalDoctorId = values[0];
          insertedReversalAmount = values[2];
          insertedReversalOfId = values[4];
          if (query.includes("'reversed'")) {
            insertedStatus = 'reversed';
          }
          return [{ id: 999 }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          return [{ id: 41, status: 'cancelled' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 41, action: 'cancel' }),
      });

      const res = await updateInvoice(req);
      expect(res.status).toBe(200);

      // Verify linked negative reversal row was inserted
      expect(insertedReversalDoctorId).toBe(6);
      expect(insertedReversalAmount).toBe(-200.0); // Exact negative reversal of 200.00
      expect(insertedStatus).toBe('reversed');
      expect(insertedReversalOfId).toBe(902); // References original commission #902
    });

    it('handles repeat invoice cancellation idempotently without creating duplicate reversals', async () => {
      let insertCount = 0;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices WHERE id =')) {
          return [{ id: 42, status: 'cancelled', appointment_id: null }];
        }
        if (query.includes('FROM dental_payments')) {
          return [{ paid_amount: '0.00', payment_count: 0 }];
        }
        if (query.includes('FROM dental_doctor_commissions c')) {
          // Already voided/reversed previously, so query returns empty
          return [];
        }
        if (query.includes('INSERT INTO dental_doctor_commissions')) {
          insertCount++;
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          return [{ id: 42, status: 'cancelled' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: 42, action: 'cancel' }),
      });

      const res = await updateInvoice(req);
      expect(res.status).toBe(200);
      expect(insertCount).toBe(0); // Zero duplicate commissions or reversals created
    });
  });

  describe('Phase 4: Invoice Zero Line Items Validation', () => {
    it('rejects invoice creation with total > 0 when no line items are provided', async () => {
      const req = new Request('http://localhost/api/financial/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: 1,
          items: [],
          total: 500.00,
        }),
      });

      const res = await createInvoice(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toBeDefined();
    });
  });

  describe('Phase 4: Appointment Inventory Restoration & Double Deduction Guards', () => {
    it('restores deducted inventory stock and logs transaction when appointment status reverts from completed', async () => {
      let restoredItemId: number | null = null;
      let loggedTxType: string | null = null;
      let loggedTxQty: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments WHERE id =')) {
          // Appointment was previously 'completed'
          return [{ id: 10, patient_id: 1, dentist_id: 2, status: 'completed' }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          // Updated to 'scheduled' (reversal)
          return [{ id: 10, patient_id: 1, dentist_id: 2, status: 'scheduled' }];
        }
        if (query.includes('SELECT template_id FROM dental_appointment_procedures')) {
          return [{ template_id: 15 }];
        }
        if (query.includes('FROM dental_inventory_transactions')) {
          // Prior state: 1 used deduction, 0 restorations
          return [{ used_count: 1, restored_count: 0 }];
        }
        if (query.includes('FROM dental_procedure_template_materials')) {
          // Procedure template #15 used 2 units of inventory item #50
          return [{ inventory_item_id: 50, quantity_used: '2.00' }];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          // Stock restoration: quantity = quantity + 2
          restoredItemId = values[values.length - 1];
          return [{ quantity: '12.00' }];
        }
        if (query.includes('INSERT INTO dental_inventory_transactions')) {
          if (query.includes("'adjustment'")) {
            loggedTxType = 'adjustment';
          }
          loggedTxQty = values[1];
          return [{ id: 1 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/10', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'scheduled', force_override: true }), // Reversing status from completed -> scheduled
      });

      const res = await updateAppointment(req, { params: { id: '10' } });
      expect(res.status).toBe(200);

      // Stock was restored by 2 units
      expect(restoredItemId).toBe(50);
      expect(loggedTxType).toBe('adjustment');
      expect(loggedTxQty).toBe(2.0);
    });

    it('prevents duplicate inventory restoration when appointment reversal is repeated', async () => {
      let updateStockCalled = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments WHERE id =')) {
          return [{ id: 11, patient_id: 1, dentist_id: 2, status: 'completed' }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          return [{ id: 11, patient_id: 1, dentist_id: 2, status: 'scheduled' }];
        }
        if (query.includes('SELECT template_id FROM dental_appointment_procedures')) {
          return [{ template_id: 15 }];
        }
        if (query.includes('FROM dental_inventory_transactions')) {
          // Already restored: used_count = 1, restored_count = 1
          return [{ used_count: 1, restored_count: 1 }];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          updateStockCalled = true;
          return [{ quantity: '12.00' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/11', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'scheduled', force_override: true }),
      });

      const res = await updateAppointment(req, { params: { id: '11' } });
      expect(res.status).toBe(200);
      expect(updateStockCalled).toBe(false);
    });

    it('prevents double deduction when appointment is completed multiple times', async () => {
      let deductStockCalled = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments WHERE id =')) {
          return [{ id: 12, patient_id: 1, dentist_id: 2, status: 'scheduled' }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          return [{ id: 12, patient_id: 1, dentist_id: 2, status: 'completed' }];
        }
        if (query.includes('SELECT template_id FROM dental_appointment_procedures')) {
          return [{ template_id: 15 }];
        }
        if (query.includes('FROM dental_inventory_transactions')) {
          // Already deducted: used_count = 1, restored_count = 0
          return [{ used_count: 1, restored_count: 0 }];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          deductStockCalled = true;
          return [{ quantity: '10.00' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/12', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed', force_override: true }),
      });

      const res = await updateAppointment(req, { params: { id: '12' } });
      expect(res.status).toBe(200);
      expect(deductStockCalled).toBe(false);
    });
  });

  describe('Phase 4: Payment Workflow & Status Synchronization', () => {
    it('rejects processing payment on a cancelled invoice', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_invoices') && query.includes('i.id =')) {
          return [{ id: 50, patient_id: 1, total: '200.00', status: 'cancelled' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice_id: 50, amount: 100 }),
      });

      const res = await createPayment(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/cancelled/i);
    });

    it('sets invoice status to "partial" on partial payment', async () => {
      let updatedStatus: string | null = null;
      let updatedPaidAmount: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_invoices') && query.includes('i.id =')) {
          return [{ id: 51, patient_id: 1, total: '500.00', paid_amount: '0.00', status: 'pending' }];
        }
        if (query.includes('INSERT INTO dental_payments')) {
          return [{ id: 101, amount: '200.00' }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          updatedPaidAmount = values[0];
          updatedStatus = values[1];
          return [{ id: 51, status: updatedStatus }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice_id: 51, amount: 200 }),
      });

      const res = await createPayment(req);
      expect(res.status).toBe(201);
      expect(updatedStatus).toBe('partial');
      expect(updatedPaidAmount).toBe(200);
    });

    it('sets invoice status to "paid" when payment completes total due', async () => {
      let updatedStatus: string | null = null;
      let updatedPaidAmount: number | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_invoices') && query.includes('i.id =')) {
          return [{ id: 52, patient_id: 1, total: '500.00', paid_amount: '200.00', status: 'partial' }];
        }
        if (query.includes('INSERT INTO dental_payments')) {
          return [{ id: 102, amount: '300.00' }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          updatedPaidAmount = values[0];
          updatedStatus = values[1];
          return [{ id: 52, status: updatedStatus }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice_id: 52, amount: 300 }),
      });

      const res = await createPayment(req);
      expect(res.status).toBe(201);
      expect(updatedStatus).toBe('paid');
      expect(updatedPaidAmount).toBe(500);
    });
  });

  describe('Phase 5: Invoiced Lab Order Post-Billing Mutation Guards', () => {
    it('blocks mutating patient_fee or cost on an invoiced lab order', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('SELECT * FROM dental_lab_orders WHERE id =')) {
          return [{ id: 70, invoice_id: 888, patient_fee: '300.00', cost: '100.00', doctor_id: 2, patient_id: 5 }];
        }
        if (query.includes('SELECT id, status FROM dental_invoices WHERE id =')) {
          return [{ id: 888, status: 'paid' }]; // Active invoice
        }
        return [];
      });

      // Attempting to change patient_fee from 300 to 450
      await expect(
        validateOrderUpdate(70, { patient_fee: 450.0 })
      ).rejects.toThrow('Cannot modify patient fee on an invoiced lab order');

      // Attempting to change cost from 100 to 150
      await expect(
        validateOrderUpdate(70, { cost: 150.0 })
      ).rejects.toThrow('Cannot modify lab production cost on an invoiced lab order');

      // Attempting to change assigned clinician
      await expect(
        validateOrderUpdate(70, { doctor_id: 9 })
      ).rejects.toThrow('Cannot modify assigned clinician on an invoiced lab order');

      // Attempting to change patient
      await expect(
        validateOrderUpdate(70, { patient_id: 99 })
      ).rejects.toThrow('Cannot modify patient on an invoiced lab order');
    });

    it('allows linking or unlinking an invoiced lab order (does not alter financial fields)', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('SELECT * FROM dental_lab_orders WHERE id =')) {
          return [{ id: 71, invoice_id: 889, status: 'delivered', patient_id: 5, treatment_plan_id: 10 }];
        }
        if (query.includes('SELECT id, status FROM dental_invoices WHERE id =')) {
          return [{ id: 889, status: 'paid' }];
        }
        if (query.includes('FROM dental_treatment_plans WHERE id =')) {
          return [{ id: 15, patient_id: 5, status: 'approved', dentist_id: 2 }];
        }
        return [];
      });

      // Plan unlinking is ALLOWED on invoiced orders (does not alter financial fields)
      const unlinkRes = await unlinkLabOrder(71, authorizedUser);
      expect(unlinkRes.unchanged).toBe(false);

      // Plan linking / moving is ALLOWED on invoiced orders
      const linkRes = await linkLabOrderToPlan(71, 15, null, authorizedUser, { allow_move: true });
      expect(linkRes.unchanged).toBe(false);
    });

    it('blocks modifying patient, patient_fee, cost, or cancelling/archiving an invoiced lab order with HTTP 409', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('SELECT * FROM dental_lab_orders WHERE id =')) {
          return [{
            id: 72,
            invoice_id: 890,
            status: 'delivered',
            patient_id: 5,
            doctor_id: 2,
            patient_fee: '400.00',
            cost: '150.00',
            treatment_plan_id: 10,
            procedure_id: 25,
            appointment_id: 7,
          }];
        }
        if (query.includes('SELECT id, status FROM dental_invoices WHERE id =')) {
          return [{ id: 890, status: 'pending' }];
        }
        return [];
      });

      // Attempting to change patient_fee
      await expect(
        validateOrderUpdate(72, { patient_fee: 500 })
      ).rejects.toMatchObject({ statusCode: 409 });

      // Attempting to change cost
      await expect(
        validateOrderUpdate(72, { cost: 200 })
      ).rejects.toMatchObject({ statusCode: 409 });

      // Attempting to change patient_id
      await expect(
        validateOrderUpdate(72, { patient_id: 99 })
      ).rejects.toMatchObject({ statusCode: 409 });

      // Attempting to change doctor_id
      await expect(
        validateOrderUpdate(72, { doctor_id: 99 })
      ).rejects.toMatchObject({ statusCode: 409 });

      // Attempting to cancel or archive invoiced order
      await expect(
        validateOrderUpdate(72, { status: 'cancelled' })
      ).rejects.toMatchObject({ statusCode: 409 });

      await expect(
        validateOrderUpdate(72, { status: 'archived' })
      ).rejects.toMatchObject({ statusCode: 409 });
    });

    it('allows valid delivery lifecycle status transitions (in_progress, received, delivered) on an invoiced lab order', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('SELECT * FROM dental_lab_orders WHERE id =')) {
          return [{
            id: 73,
            invoice_id: 891,
            status: 'received',
            patient_id: 5,
            doctor_id: 2,
            treatment_plan_id: 10,
            procedure_id: 25,
          }];
        }
        if (query.includes('SELECT id, status FROM dental_invoices WHERE id =')) {
          return [{ id: 891, status: 'pending' }];
        }
        return [];
      });

      // Status change to delivered is allowed and preserves existing order
      const validUpdate = await validateOrderUpdate(73, { status: 'delivered' });
      expect(validUpdate.id).toBe(73);
    });

    it('blocks deleting an invoiced lab order via DELETE /api/labs/:id', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('SELECT * FROM dental_lab_orders WHERE id =')) {
          return [{ id: 74, invoice_id: 892, item_name: 'Crown #14', status: 'delivered' }];
        }
        if (query.includes('SELECT id, status FROM dental_invoices WHERE id =')) {
          return [{ id: 892, status: 'paid' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/labs/74', { method: 'DELETE' });
      const res = await deleteLabOrder(req, { params: { id: '74' } });
      const data = await res.json();

      expect(res.status).toBe(409);
      expect(data.error).toContain('Cannot delete an invoiced lab order');
    });

    it('assigns treatment plan dentist when doctor_id is unassigned and never falls back to receptionist/admin creator', async () => {
      let insertedRow: any = null;
      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_treatment_plans')) {
          return [{ id: 10, patient_id: 5, status: 'draft', title: 'Plan 10', dentist_id: 42 }];
        }
        if (query.includes('INSERT INTO dental_lab_orders')) {
          insertedRow = {
            id: 101,
            patient_id: values[0],
            doctor_id: values[1],
            lab_name: values[2],
            item_name: values[3],
            status: values[4],
            patient_fee: values[5],
            cost: values[6],
            appointment_id: values[7],
            treatment_plan_id: values[8],
            procedure_id: values[9],
          };
          return [insertedRow];
        }
        return [];
      });

      // Call createLabOrder as an Administrator without explicit doctor_id
      const order = await createLabOrder(
        {
          patient_id: 5,
          lab_name: 'Attribution Lab',
          item_name: 'Zirconia Crown',
          treatment_plan_id: 10,
        },
        authorizedUser // Administrator id: 1
      );

      expect(order.doctor_id).toBe(42); // Adopted treatment plan dentist_id 42, NOT creator id 1!

      // If doctor_id is explicitly specified, explicit clinician is preserved
      const explicitOrder = await createLabOrder(
        {
          patient_id: 5,
          lab_name: 'Attribution Lab 2',
          item_name: 'Gold Crown',
          treatment_plan_id: 10,
          doctor_id: 99,
        },
        authorizedUser
      );
      expect(explicitOrder.doctor_id).toBe(99);
    });

    it('blocks duplicate invoice creation for an already invoiced lab order (HTTP 409 Conflict)', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('SELECT value FROM dental_clinic_settings')) {
          return [{ value: '0.0' }];
        }
        if (query.includes('FROM dental_lab_orders lo')) {
          return [{
            id: 75,
            patient_id: 5,
            status: 'delivered',
            invoice_id: 800,
            item_name: 'Duplicate Invoiced Crown',
            linked_invoice_number: 'INV-000800',
            linked_invoice_status: 'paid',
          }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patient_id: 5,
          items: [{
            source_type: 'lab_order',
            source_id: 75,
            description: 'Lab Work',
            unit_price: 350,
            quantity: 1,
          }],
        }),
      });

      const res = await createInvoice(req);
      const data = await res.json();

      expect(res.status).toBe(409);
      expect(data.error).toContain('already invoiced under Invoice #INV-000800');
    });

    it('blocks deleting a procedure linked to an invoiced lab order', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_treatment_plan_items WHERE id =')) {
          return [{ id: 25, plan_id: 10, procedure_name: 'Crown Prep', is_invoiced: false }];
        }
        if (query.includes('FROM dental_lab_orders lo') || (query.includes('lo.id') && query.includes('lo.invoice_id'))) {
          return [{ id: 76, item_name: 'Crown Restoration', invoice_id: 801, invoice_number: 'INV-000801' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/treatment-plans/10', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_procedure', item_id: 25 }),
      });

      const res = await updateTreatmentPlan(req, { params: { id: '10' } });
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toContain('Cannot delete procedure linked to invoiced lab order #76');
    });

    it('blocks deleting a treatment plan with invoiced lab orders', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_treatment_plans WHERE id =')) {
          return [{ id: 10, patient_id: 5, title: 'Invoiced Lab Plan' }];
        }
        if (query.includes('FROM dental_treatment_plan_items WHERE plan_id =')) {
          return [];
        }
        if (query.includes('FROM dental_lab_orders lo') || (query.includes('lo.id') && query.includes('lo.invoice_id'))) {
          return [{ id: 77, item_name: 'Plan Invoiced Bridge', invoice_id: 802, invoice_number: 'INV-000802' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/treatment-plans/10', { method: 'DELETE' });
      const res = await deleteTreatmentPlan(req, { params: { id: '10' } });
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toContain('Cannot delete treatment plan with invoiced lab order #77');
    });

    it('blocks reassigning an invoiced lab order to a different appointment', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments WHERE id =')) {
          return [{ id: 5, patient_id: 10 }];
        }
        if (query.includes('UPDATE dental_appointments SET')) {
          return [{ id: 5, patient_id: 10 }];
        }
        if (query.includes('FROM dental_lab_orders WHERE id =')) {
          return [{ id: 78, patient_id: 10, appointment_id: 99, invoice_id: 803 }];
        }
        if (query.includes('FROM dental_invoices WHERE id =')) {
          return [{ id: 803, status: 'paid' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/5', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lab_order_id: 78 }),
      });

      const res = await updateAppointment(req, { params: { id: '5' } });
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toContain('Cannot reassign invoiced lab order #78');
    });
  });
});
