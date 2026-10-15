import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMockUser, setMockUser, getMockSqlHandler, setMockSqlHandler, mockSql } = vi.hoisted(() => {
  let mockUser: any = null;
  let mockSqlHandler: (...args: any[]) => any = () => [];
  const mockSql: any = vi.fn((stringsOrQuery: any, ...values: any[]) => {
    return mockSqlHandler(stringsOrQuery, ...values);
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
  isInventoryReconciliationEnabled: true,
  runInventoryReconciliationMigration: vi.fn(async () => true),
}));

import { PUT as updateAppointment } from './appointments/[id]/route';
import { GET as getAppointmentSuppliesRoute } from './appointments/[id]/supplies/route';
import { POST as reconcileInventoryRoute } from './appointments/[id]/reconcile-inventory/route';
import { POST as processOverdueRoute, GET as getOverdueRoute } from './financial/invoices/overdue/route';
import { GET as getInvoicesRoute, resetOverdueCheckThrottle } from './financial/invoices/route';
import { processOverdueInvoices } from './utils/overdue-invoices';

describe('Approved Owner Decisions Technical Hardening', () => {
  const authorizedUser = {
    id: 1,
    role_name: 'Administrator',
    permissions: ['edit_appointments', 'view_appointments', 'edit_financial', 'view_financial'],
  };

  beforeEach(() => {
    setMockUser(authorizedUser);
    setMockSqlHandler(() => []);
    vi.clearAllMocks();
  });

  describe('Decision 1: Inventory Reconciliation on Appointment Cancellation', () => {
    it('Strategy 1 (Default): Marks all supplies as clinical_waste, keeps inventory decremented, resets procedures and sets inventory_deducted=false', async () => {
      const insertedMovements: any[] = [];
      let stockUpdated = false;
      let procedureStatusReset: string | null = null;
      let apptInventoryDeductedReset: boolean | null = null;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 20, status: 'confirmed', inventory_deducted: true, patient_id: 1, dentist_id: 2 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          return [{ id: 20, status: 'cancelled', inventory_deducted: false }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 1, item_id: 101, quantity: '2.00', item_name: 'Anesthetic', unit: 'ampule', current_stock: '15.00' },
            { template_id: 1, item_id: 102, quantity: '1.00', item_name: 'Dental Needle', unit: 'piece', current_stock: '40.00' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return []; // Not yet reconciled
        }
        if (query.includes('INSERT INTO dental_inventory_movements')) {
          insertedMovements.push({
            appointment_id: values[0],
            item_id: values[1],
            movement_type: query.includes("'clinical_waste'") ? 'clinical_waste' : 'stock_return',
            quantity: values[2],
            reason: values[3],
            reconciliation_key: values[4],
          });
          return [{ id: insertedMovements.length }];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          stockUpdated = true;
          return [{ quantity: '10' }];
        }
        if (query.includes('UPDATE dental_appointment_procedures')) {
          procedureStatusReset = values[0];
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('inventory_deducted = false')) {
          apptInventoryDeductedReset = false;
          return [{ id: 20, inventory_deducted: false }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/20', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          inventory_triage: {
            strategy: 'waste',
            reason: 'Operatory tray prepped and exposed',
          },
        }),
      });

      const res = await updateAppointment(req, { params: { id: '20' } });
      expect(res.status).toBe(200);

      // Verify stock was NOT restored (kept decremented)
      expect(stockUpdated).toBe(false);

      // Verify movements recorded as clinical_waste with composite keys
      expect(insertedMovements.length).toBe(2);
      expect(insertedMovements[0].movement_type).toBe('clinical_waste');
      expect(insertedMovements[0].reconciliation_key).toBe('20:101:reconciliation');
      expect(insertedMovements[1].movement_type).toBe('clinical_waste');
      expect(insertedMovements[1].reconciliation_key).toBe('20:102:reconciliation');

      // Verify procedures reset to cancelled and appointment inventory_deducted reset
      expect(procedureStatusReset).toBe('cancelled');
      expect(apptInventoryDeductedReset).toBe(false);
    });

    it('Strategy 2: Returns all supplies to stock, logs stock_return movements and adjustment transactions', async () => {
      const insertedMovements: any[] = [];
      const stockIncrements: { item_id: any; qty: any }[] = [];
      let transactionLogged = false;

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 21, status: 'confirmed', inventory_deducted: true, patient_id: 1, dentist_id: 2 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          return [{ id: 21, status: 'cancelled', inventory_deducted: false }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 2, item_id: 201, quantity: '3.00', item_name: 'Composite Resin', unit: 'syringe', current_stock: '10.00' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return [];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          stockIncrements.push({ item_id: values[2], qty: values[0] });
          return [{ quantity: '13.00' }];
        }
        if (query.includes('INSERT INTO dental_inventory_movements')) {
          insertedMovements.push({
            appointment_id: values[0],
            item_id: values[1],
            movement_type: query.includes("'stock_return'") ? 'stock_return' : 'clinical_waste',
            quantity: values[2],
            reason: values[3],
            reconciliation_key: values[4],
          });
          return [{ id: 1 }];
        }
        if (query.includes('INSERT INTO dental_inventory_transactions')) {
          transactionLogged = true;
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointment_procedures')) {
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('inventory_deducted = false')) {
          return [{ id: 21, inventory_deducted: false }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/21', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          inventory_triage: {
            strategy: 'return_stock',
            reason: 'Clerical booking mistake: supplies untouched in sterile storage',
          },
        }),
      });

      const res = await updateAppointment(req, { params: { id: '21' } });
      expect(res.status).toBe(200);

      // Verify stock was re-incremented
      expect(stockIncrements.length).toBe(1);
      expect(insertedMovements.length).toBe(1);
      expect(insertedMovements[0].movement_type).toBe('stock_return');
      expect(insertedMovements[0].reconciliation_key).toBe('21:201:reconciliation');
      expect(transactionLogged).toBe(true);
    });

    it('Strategy 3: Supports custom item selection triage split between waste and return', async () => {
      const recordedMovements: any[] = [];
      const returnedItemIds: number[] = [];

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 22, status: 'confirmed', inventory_deducted: true }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 3, item_id: 301, quantity: '1.00', item_name: 'Anesthetic Carpule' },
            { template_id: 3, item_id: 302, quantity: '1.00', item_name: 'Unopened Dressing Pack' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return [];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          returnedItemIds.push(values[2]);
          return [{ quantity: '20.00' }];
        }
        if (query.includes('INSERT INTO dental_inventory_movements')) {
          recordedMovements.push({
            item_id: values[1],
            type: query.includes("'stock_return'") ? 'stock_return' : 'clinical_waste',
            quantity: values[2],
            reason: values[3],
            reconciliation_key: values[4],
          });
          return [{ id: recordedMovements.length }];
        }
        if (query.includes('INSERT INTO dental_inventory_transactions')) {
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointment_procedures')) {
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('inventory_deducted = false')) {
          return [{ id: 22 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/22/reconcile-inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategy: 'custom',
          items: [
            { item_id: 301, action: 'waste', reason: 'Anesthetic opened' },
            { item_id: 302, action: 'return', reason: 'Dressing pack untouched' },
          ],
        }),
      });

      const res = await reconcileInventoryRoute(req, { params: { id: '22' } });
      expect(res.status).toBe(200);

      // Verify item #301 was waste, item #302 was returned
      expect(recordedMovements.length).toBe(2);
      expect(recordedMovements[0].type).toBe('clinical_waste');
      expect(recordedMovements[0].reconciliation_key).toBe('22:301:reconciliation');
      expect(recordedMovements[1].type).toBe('stock_return');
      expect(recordedMovements[1].reconciliation_key).toBe('22:302:reconciliation');

      // Only item #302 had stock incremented
      expect(returnedItemIds).toEqual([302]);
    });

    it('Early cancellation (inventory_deducted=false) with waste triage decrements inventory stock and logs used transaction', async () => {
      let stockDecremented = false;
      let transactionLogged = false;
      const insertedMovements: any[] = [];

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 23, status: 'confirmed', inventory_deducted: false, patient_id: 1, dentist_id: 2 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          return [{ id: 23, status: 'cancelled', inventory_deducted: false }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 1, item_id: 501, quantity: '2.00', item_name: 'Impression Material' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return [];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          stockDecremented = true;
          return [{ quantity: '8.00', current_stock: '8.00' }];
        }
        if (query.includes('INSERT INTO dental_inventory_transactions')) {
          transactionLogged = true;
          return [{ id: 1 }];
        }
        if (query.includes('INSERT INTO dental_inventory_movements')) {
          insertedMovements.push({
            type: query.includes("'clinical_waste'") ? 'clinical_waste' : 'stock_return',
            quantity: values[2],
            reconciliation_key: values[4],
          });
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointment_procedures')) {
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('inventory_deducted = false')) {
          return [{ id: 23, inventory_deducted: false }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/23', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          inventory_triage: {
            strategy: 'waste',
            reason: 'Operatory tray prepped and exposed',
          },
        }),
      });

      const res = await updateAppointment(req, { params: { id: '23' } });
      expect(res.status).toBe(200);

      // Verify stock WAS decremented because it had not been deducted yet
      expect(stockDecremented).toBe(true);
      expect(transactionLogged).toBe(true);
      expect(insertedMovements.length).toBe(1);
      expect(insertedMovements[0].type).toBe('clinical_waste');
      expect(insertedMovements[0].reconciliation_key).toBe('23:501:reconciliation');
    });

    it('Early cancellation (inventory_deducted=false) with return_stock leaves stock untouched (no ghost additions)', async () => {
      let stockUpdated = false;
      const insertedMovements: any[] = [];

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 24, status: 'scheduled', inventory_deducted: false, patient_id: 1, dentist_id: 2 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('RETURNING *')) {
          return [{ id: 24, status: 'cancelled', inventory_deducted: false }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 1, item_id: 502, quantity: '1.00', item_name: 'Sterile Needle' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return [];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          stockUpdated = true;
          return [{ quantity: '15.00' }];
        }
        if (query.includes('INSERT INTO dental_inventory_movements')) {
          insertedMovements.push({
            type: query.includes("'stock_return'") ? 'stock_return' : 'clinical_waste',
            quantity: values[2],
            reconciliation_key: values[4],
          });
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointment_procedures')) {
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_appointments') && query.includes('inventory_deducted = false')) {
          return [{ id: 24, inventory_deducted: false }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/24', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'cancelled',
          inventory_triage: {
            strategy: 'return_stock',
            reason: 'Supplies never left sterile storage',
          },
        }),
      });

      const res = await updateAppointment(req, { params: { id: '24' } });
      expect(res.status).toBe(200);

      // Verify stock was NOT incremented (supplies were already in sterile storage)
      expect(stockUpdated).toBe(false);
      expect(insertedMovements.length).toBe(1);
      expect(insertedMovements[0].type).toBe('stock_return');
      expect(insertedMovements[0].reconciliation_key).toBe('24:502:reconciliation');
    });

    it('Idempotency: Prevents duplicate returns or duplicate movements on repeated reconciliation', async () => {
      let insertMovementCount = 0;
      let stockUpdateCount = 0;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 23, status: 'cancelled', inventory_deducted: false }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 4, item_id: 401, quantity: '2.00', item_name: 'Impression Putty' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          // Already reconciled previously
          return [{ item_id: 401, reconciliation_key: '23:401:reconciliation' }];
        }
        if (query.includes('INSERT INTO dental_inventory_movements')) {
          insertMovementCount++;
          return [{ id: 1 }];
        }
        if (query.includes('UPDATE dental_inventory_items')) {
          stockUpdateCount++;
          return [{ quantity: '10' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/23/reconcile-inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategy: 'return_stock',
        }),
      });

      const res = await reconcileInventoryRoute(req, { params: { id: '23' } });
      expect(res.status).toBe(200);

      // Zero duplicate movements or stock updates executed
      expect(insertMovementCount).toBe(0);
      expect(stockUpdateCount).toBe(0);
    });

    it('GET /api/appointments/[id]/supplies returns consolidated materials and reconciliation status', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 24, status: 'confirmed', inventory_deducted: true }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 5, item_id: 501, quantity: '1.50', item_name: 'Etching Gel', sku: 'SKU-ETCH', unit: 'ml', current_stock: '25.00' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return [];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/24/supplies');
      const res = await getAppointmentSuppliesRoute(req, { params: { id: '24' } });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.appointment_id).toBe(24);
      expect(data.inventory_deducted).toBe(true);
      expect(data.supplies.length).toBe(1);
      expect(data.supplies[0].item_name).toBe('Etching Gel');
      expect(data.supplies[0].quantity).toBe(1.5);
      expect(data.supplies[0].is_reconciled).toBe(false);
    });

    it('GET /api/appointments/[id]/supplies returns supplies for early scheduled appointment (inventory_deducted=false)', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_appointments') && query.includes('WHERE id =')) {
          return [{ id: 25, status: 'scheduled', inventory_deducted: false }];
        }
        if (query.includes('FROM dental_appointment_procedures ap') && query.includes('dental_procedure_template_materials')) {
          return [
            { template_id: 6, item_id: 601, quantity: '2.00', item_name: 'Sterile Glove Pack', sku: 'SKU-GLV', unit: 'pair', current_stock: '100.00' },
          ];
        }
        if (query.includes('FROM dental_inventory_movements') && query.includes('appointment_id =')) {
          return [];
        }
        return [];
      });

      const req = new Request('http://localhost/api/appointments/25/supplies');
      const res = await getAppointmentSuppliesRoute(req, { params: { id: '25' } });
      expect(res.status).toBe(200);

      const json = await res.json();
      expect(json.appointment_id).toBe(25);
      expect(json.status).toBe('scheduled');
      expect(json.inventory_deducted).toBe(false);
      expect(json.supplies.length).toBe(1);
      expect(json.supplies[0].item_name).toBe('Sterile Glove Pack');
    });
  });

  describe('Decision 2: Automated Overdue Invoice Processing', () => {
    it('Transitions past-due invoices with balance > 0 to status="overdue"', async () => {
      let updatedStatus: string | null = null;
      let updatedIds: number[] = [];

      setMockSqlHandler((strings: any, ...values: any[]) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices i') && query.includes('due_date::date <')) {
          return [
            { id: 101, invoice_number: 'INV-000101', patient_id: 10, total: '500.00', status: 'pending', due_date: '2026-10-01', paid_amount: '0.00', balance_due: '500.00' },
            { id: 102, invoice_number: 'INV-000102', patient_id: 11, total: '800.00', status: 'partial', due_date: '2026-10-05', paid_amount: '300.00', balance_due: '500.00' },
          ];
        }
        if (query.includes('UPDATE dental_invoices') && query.includes("status = 'overdue'")) {
          updatedStatus = 'overdue';
          updatedIds = values[0];
          return [
            { id: 101, invoice_number: 'INV-000101', total: '500.00', status: 'overdue' },
            { id: 102, invoice_number: 'INV-000102', total: '800.00', status: 'overdue' },
          ];
        }
        return [];
      });

      const result = await processOverdueInvoices({ asOfDate: '2026-10-14' });
      expect(result.success).toBe(true);
      expect(result.processed_count).toBe(2);
      expect(result.transition_count).toBe(2);
      expect(updatedStatus).toBe('overdue');
      expect(updatedIds).toEqual([101, 102]);
    });

    it('Integrity Rule: Doctor commissions ledger is untouched during overdue transitions', async () => {
      let commissionQueryExecuted = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices i') && query.includes('due_date::date <')) {
          return [
            { id: 103, invoice_number: 'INV-000103', patient_id: 12, total: '1000.00', status: 'pending', due_date: '2026-09-30', paid_amount: '0.00', balance_due: '1000.00' },
          ];
        }
        if (query.includes('UPDATE dental_invoices')) {
          return [{ id: 103, status: 'overdue' }];
        }
        if (query.includes('commissions') || query.includes('dental_doctor_commissions')) {
          commissionQueryExecuted = true;
          return [];
        }
        return [];
      });

      const result = await processOverdueInvoices({ asOfDate: '2026-10-14' });
      expect(result.transition_count).toBe(1);

      // Verify doctor commissions were never touched or mutated
      expect(commissionQueryExecuted).toBe(false);
    });

    it('Idempotency: Re-running overdue processing immediately finds 0 candidates to transition', async () => {
      let updateExecuted = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices i') && query.includes('due_date::date <')) {
          // All past-due invoices are already 'overdue'
          return [];
        }
        if (query.includes('UPDATE dental_invoices')) {
          updateExecuted = true;
          return [];
        }
        return [];
      });

      const result = await processOverdueInvoices({ asOfDate: '2026-10-14' });
      expect(result.success).toBe(true);
      expect(result.processed_count).toBe(0);
      expect(result.transition_count).toBe(0);
      expect(updateExecuted).toBe(false);
    });

    it('Dry Run Mode: Returns candidate invoices without modifying persisted records', async () => {
      let updateExecuted = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices i') && query.includes('due_date::date <')) {
          return [
            { id: 104, invoice_number: 'INV-000104', total: '250.00', status: 'pending', due_date: '2026-10-02', balance_due: '250.00' },
          ];
        }
        if (query.includes('UPDATE dental_invoices')) {
          updateExecuted = true;
          return [];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices/overdue?dry_run=true');
      const res = await getOverdueRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.dry_run).toBe(true);
      expect(data.transition_count).toBe(1);
      expect(data.invoices[0].id).toBe(104);

      // Verify no update query ran in dry-run mode
      expect(updateExecuted).toBe(false);
    });

    it('POST /api/financial/invoices/overdue executes with proper authorization', async () => {
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_invoices i')) {
          return [{ id: 105, total: '300.00', status: 'pending', due_date: '2026-10-01', balance_due: '300.00' }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          return [{ id: 105, status: 'overdue' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices/overdue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dry_run: false }),
      });

      const res = await processOverdueRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.transition_count).toBe(1);
    });

    it('Option 2: GET /api/financial/invoices evaluates overdue candidates in read-only mode without mutating DB state', async () => {
      resetOverdueCheckThrottle();
      let candidateCheckExecuted = false;
      let overdueUpdated = false;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('FROM dental_invoices i') && query.includes('due_date::date <')) {
          candidateCheckExecuted = true;
          return [
            { id: 106, invoice_number: 'INV-000106', total: '500.00', status: 'pending', due_date: '2026-10-01', balance_due: '500.00' },
          ];
        }
        if (query.includes('UPDATE dental_invoices') && query.includes("status = 'overdue'")) {
          overdueUpdated = true;
          return [{ id: 106, status: 'overdue' }];
        }
        if (query.includes('FROM dental_invoices i')) {
          // Regular GET invoices query returns stored status 'pending', overlaid in response to 'overdue'
          return [
            { id: 106, invoice_number: 'INV-000106', total: 500, status: 'pending', created_at: new Date() },
          ];
        }
        if (query.includes('SELECT') && query.includes('COUNT(*) as total_count')) {
          return [{ total_count: 1, total_amount: 500, total_paid: 0, total_outstanding: 500 }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices');
      const res = await getInvoicesRoute(req);

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.invoices).toHaveLength(1);
      expect(candidateCheckExecuted).toBe(true);
      expect(overdueUpdated).toBe(false); // Zero write side effects on GET!
      expect(data.invoices[0].status).toBe('overdue');
    });

    it('GET /api/financial/invoices/overdue forces dryRun=true even if ?dry_run=false is passed', async () => {
      let overdueUpdated = false;
      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);
        if (query.includes('FROM dental_invoices i') && query.includes('due_date::date <')) {
          return [{ id: 108, invoice_number: 'INV-000108', total: '300.00', status: 'pending', due_date: '2026-10-01', balance_due: '300.00' }];
        }
        if (query.includes('UPDATE dental_invoices')) {
          overdueUpdated = true;
          return [{ id: 108, status: 'overdue' }];
        }
        return [];
      });

      const req = new Request('http://localhost/api/financial/invoices/overdue?dry_run=false');
      const res = await getOverdueRoute(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.dry_run).toBe(true);
      expect(overdueUpdated).toBe(false);
    });

    it('Option 2: Opportunistic check is throttled within 10 minutes unless status=overdue is queried', async () => {
      resetOverdueCheckThrottle();
      let checkCount = 0;

      setMockSqlHandler((strings: any) => {
        const query = Array.isArray(strings) ? strings.join('') : String(strings);

        if (query.includes('due_date::date <')) {
          checkCount++;
          return [];
        }
        if (query.includes('FROM dental_invoices i')) {
          return [{ id: 107, invoice_number: 'INV-000107', total: 200, status: 'pending' }];
        }
        if (query.includes('COUNT(*) as total_count')) {
          return [{ total_count: 1, total_amount: 200, total_paid: 0, total_outstanding: 200 }];
        }
        return [];
      });

      // 1. First request triggers the check
      const req1 = new Request('http://localhost/api/financial/invoices');
      await getInvoicesRoute(req1);
      expect(checkCount).toBe(1);

      // 2. Immediate second request is throttled (no second candidate query)
      const req2 = new Request('http://localhost/api/financial/invoices?page=2');
      await getInvoicesRoute(req2);
      expect(checkCount).toBe(1);

      // 3. Request with status=overdue forces candidate evaluation even within throttle window
      const req3 = new Request('http://localhost/api/financial/invoices?status=overdue');
      await getInvoicesRoute(req3);
      expect(checkCount).toBe(2);
    });
  });
});
