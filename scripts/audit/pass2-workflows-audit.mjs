import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

// Keep projectRoot as cwd if data/database.json exists there
if (fs.existsSync(path.join(projectRoot, 'data', 'database.json'))) {
  process.chdir(projectRoot);
} else {
  process.chdir(webRoot);
}

// Safely import sql
const sqlModule = await import(pathToFileURL(path.resolve(webRoot, 'src/app/api/utils/sql.js')).href);
const sql = sqlModule.default;

const results = {
  dbChecks: {},
  workflowAnalysis: {},
  findings: [],
};

console.log('Running workflow consistency & orphan SELECT queries against demo database...');

try {
  // 1. Invoices & Payments Checks
  // Check negative payments
  const negPayments = await sql`
    SELECT id, amount, invoice_id, patient_id FROM dental_payments WHERE amount < 0
  `;
  results.dbChecks.negativePayments = {
    count: negPayments.length,
    ids: negPayments.map(p => p.id),
  };

  // Check payments exceeding invoice total
  const overPayments = await sql`
    SELECT p.id as payment_id, p.amount as payment_amount, i.id as invoice_id, i.total as invoice_total
    FROM dental_payments p
    JOIN dental_invoices i ON p.invoice_id = i.id
    WHERE p.amount > i.total
  `;
  results.dbChecks.paymentsExceedingInvoiceTotal = {
    count: overPayments.length,
    records: overPayments.map(r => ({ payment_id: r.payment_id, invoice_id: r.invoice_id })),
  };

  // Check paid invoices where total != sum of payments
  const paidInvoiceMismatch = await sql`
    SELECT i.id, i.total, i.status, COALESCE(SUM(p.amount), 0) as paid_sum
    FROM dental_invoices i
    LEFT JOIN dental_payments p ON p.invoice_id = i.id
    WHERE i.status = 'paid'
    GROUP BY i.id, i.total, i.status
    HAVING i.total > COALESCE(SUM(p.amount), 0) + 0.01
  `;
  results.dbChecks.paidInvoiceUnderpaid = {
    count: paidInvoiceMismatch.length,
    ids: paidInvoiceMismatch.map(r => r.id),
  };

  // Check invoice total vs line items sum
  const invoiceLineItemMismatch = await sql`
    SELECT i.id, i.total, i.subtotal, COALESCE(SUM(item.total), 0) as items_sum
    FROM dental_invoices i
    LEFT JOIN dental_invoice_items item ON item.invoice_id = i.id
    GROUP BY i.id, i.total, i.subtotal
    HAVING ABS(COALESCE(i.subtotal, i.total) - COALESCE(SUM(item.total), 0)) > 0.01
  `;
  results.dbChecks.invoiceLineItemMismatch = {
    count: invoiceLineItemMismatch.length,
    ids: invoiceLineItemMismatch.map(r => r.id),
  };

  // 2. Double invoicing / is_invoiced checks
  // Appointments marked is_invoiced = true but with no invoice items
  const orphanInvoicedAppts = await sql`
    SELECT a.id FROM dental_appointments a
    WHERE a.is_invoiced = true
      AND NOT EXISTS (
        SELECT 1 FROM dental_invoice_items ii WHERE ii.appointment_id = a.id
      )
  `;
  results.dbChecks.orphanInvoicedAppointments = {
    count: orphanInvoicedAppts.length,
    ids: orphanInvoicedAppts.map(r => r.id),
  };

  // Items invoiced multiple times in distinct invoices
  const multiInvoicedItems = await sql`
    SELECT source_type, source_id, COUNT(DISTINCT invoice_id) as invoice_count
    FROM dental_invoice_items
    WHERE source_id IS NOT NULL AND source_type IS NOT NULL
    GROUP BY source_type, source_id
    HAVING COUNT(DISTINCT invoice_id) > 1
  `;
  results.dbChecks.itemsInvoicedMultipleTimes = {
    count: multiInvoicedItems.length,
    records: multiInvoicedItems,
  };

  // 3. Cancelled Appointments with active/completed procedures or lab orders
  const cancelledWithProcedures = await sql`
    SELECT a.id as appointment_id, ap.id as procedure_id, ap.status as procedure_status
    FROM dental_appointments a
    JOIN dental_appointment_procedures ap ON ap.appointment_id = a.id
    WHERE a.status = 'cancelled' AND ap.status = 'completed'
  `;
  results.dbChecks.cancelledAppointmentsWithCompletedProcedures = {
    count: cancelledWithProcedures.length,
    records: cancelledWithProcedures.map(r => ({ appointment_id: r.appointment_id, procedure_id: r.procedure_id })),
  };

  // 4. Lab Orders checks
  // Lab order linked to a treatment plan belonging to a DIFFERENT patient!
  const crossPatientLabOrders = await sql`
    SELECT l.id as lab_order_id, l.patient_id as order_patient_id, tp.patient_id as plan_patient_id
    FROM dental_lab_orders l
    JOIN dental_treatment_plans tp ON l.treatment_plan_id = tp.id
    WHERE l.patient_id != tp.patient_id
  `;
  results.dbChecks.crossPatientLabOrders = {
    count: crossPatientLabOrders.length,
    records: crossPatientLabOrders.map(r => ({ lab_order_id: r.lab_order_id })),
  };

  // Lab orders pointing to non-existent treatment plans (orphans)
  const orphanPlanLabOrders = await sql`
    SELECT l.id FROM dental_lab_orders l
    WHERE l.treatment_plan_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dental_treatment_plans tp WHERE tp.id = l.treatment_plan_id)
  `;
  results.dbChecks.orphanPlanLabOrders = {
    count: orphanPlanLabOrders.length,
    ids: orphanPlanLabOrders.map(r => r.id),
  };

  // Lab orders pointing to non-existent invoices
  const orphanInvoiceLabOrders = await sql`
    SELECT l.id FROM dental_lab_orders l
    WHERE l.invoice_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM dental_invoices i WHERE i.id = l.invoice_id)
  `;
  results.dbChecks.orphanInvoiceLabOrders = {
    count: orphanInvoiceLabOrders.length,
    ids: orphanInvoiceLabOrders.map(r => r.id),
  };

  // 5. Inventory: Negative stock
  const negativeStockItems = await sql`
    SELECT id, quantity FROM dental_inventory_items WHERE quantity < 0
  `;
  results.dbChecks.negativeStockItems = {
    count: negativeStockItems.length,
    ids: negativeStockItems.map(r => r.id),
  };

  // 6. Attendance: Stale unclosed sessions > 24h
  const staleActiveAttendance = await sql`
    SELECT id, user_id, clock_in_time FROM dental_attendance_logs
    WHERE status = 'ACTIVE' AND clock_in_time < NOW() - INTERVAL '24 hours'
  `;
  results.dbChecks.staleActiveAttendance = {
    count: staleActiveAttendance.length,
    ids: staleActiveAttendance.map(r => r.id),
  };

  // 7. Clinical: Tooth state history orphans
  const orphanToothStateHistory = await sql`
    SELECT h.id FROM dental_tooth_state_history h
    WHERE NOT EXISTS (SELECT 1 FROM dental_patients p WHERE p.id = h.patient_id)
  `;
  results.dbChecks.orphanToothStateHistory = {
    count: orphanToothStateHistory.length,
    ids: orphanToothStateHistory.map(r => r.id),
  };

  // 8. Invoices with invalid status
  const invalidStatusInvoices = await sql`
    SELECT id, status FROM dental_invoices
    WHERE status NOT IN ('draft', 'pending', 'paid', 'partially_paid', 'cancelled', 'refunded', 'void')
  `;
  results.dbChecks.invalidStatusInvoices = {
    count: invalidStatusInvoices.length,
    ids: invalidStatusInvoices.map(r => r.id),
  };

  console.log('Database consistency queries executed successfully.');
} catch (err) {
  console.error('Error during DB SELECT queries:', err.message);
  results.dbChecks.error = err.message;
}

// Write results
fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/pass2-workflows-results.json'),
  JSON.stringify(results, null, 2)
);

console.log('Pass 2 Workflows DB results summary:');
console.log(JSON.stringify(results.dbChecks, null, 2));
