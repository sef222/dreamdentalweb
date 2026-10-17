import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

if (fs.existsSync(path.join(projectRoot, 'data', 'database.json'))) {
  process.chdir(projectRoot);
} else {
  process.chdir(webRoot);
}

const sqlModule = await import(pathToFileURL(path.resolve(webRoot, 'src/app/api/utils/sql.js')).href);
const sql = sqlModule.default;

console.log('Running Pass 5 Commissions and Money checks against demo database...');

// 1. Doctors with commissions enabled
const commissionDoctors = await sql`
  SELECT id, first_name, last_name, commission_rate, commission_mode
  FROM dental_users
  WHERE commission_mode != 'none' AND commission_rate > 0
`;
console.log('Doctors with commissions enabled:');
console.log(commissionDoctors.map(d => ({ id: d.id, rate: d.commission_rate, mode: d.commission_mode })));

// 2. Paid or invoiced lab orders with a doctor who has commissions enabled
const invoicedLabOrders = await sql`
  SELECT lo.id as lab_order_id, lo.doctor_id, lo.patient_fee, lo.cost, lo.invoice_id,
         i.status as invoice_status, u.commission_rate, u.commission_mode
  FROM dental_lab_orders lo
  JOIN dental_invoices i ON lo.invoice_id = i.id
  JOIN dental_users u ON lo.doctor_id = u.id
  WHERE u.commission_mode != 'none' AND u.commission_rate > 0
`;
console.log(`Invoiced lab orders with commission-enabled doctor: count = ${invoicedLabOrders.length}`);
console.log(invoicedLabOrders.map(lo => ({
  id: lo.lab_order_id,
  doctor_id: lo.doctor_id,
  patient_fee: lo.patient_fee,
  cost: lo.cost,
  invoice_id: lo.invoice_id,
  invoice_status: lo.invoice_status
})));

// 3. Check if any of these lab orders have matching commission records in dental_doctor_commissions
const labOrderCommissions = await sql`
  SELECT c.id as commission_id, c.doctor_id, c.invoice_item_id, c.commission_amount,
         ii.source_type, ii.source_id, ii.description
  FROM dental_doctor_commissions c
  JOIN dental_invoice_items ii ON c.invoice_item_id = ii.id
  WHERE ii.source_type = 'lab_order' OR ii.description ILIKE '%lab%'
`;
console.log(`Commissions generated for lab orders: count = ${labOrderCommissions.length}`);
console.log(labOrderCommissions);

// 4. Lab orders with NO commission record
const labOrdersWithoutCommission = invoicedLabOrders.filter(lo => {
  return !labOrderCommissions.some(c => c.source_id === lo.lab_order_id);
});

// 5. Money integrity checks:
// Invoice total vs sum(payments) vs balance
const invoiceMoneySummary = await sql`
  SELECT 
    COUNT(*) as total_invoices,
    SUM(total) as sum_totals,
    SUM(paid_amount) as sum_paid_column,
    (SELECT SUM(amount) FROM dental_payments) as sum_actual_payments
  FROM dental_invoices
`;
console.log('Invoice money summary:', invoiceMoneySummary);

const results = {
  commissionDoctors: commissionDoctors.map(d => ({ id: d.id, rate: d.commission_rate, mode: d.commission_mode })),
  invoicedLabOrdersWithCommissionDoctor: invoicedLabOrders.map(lo => ({
    lab_order_id: lo.lab_order_id,
    doctor_id: lo.doctor_id,
    patient_fee: lo.patient_fee,
    cost: lo.cost,
    invoice_id: lo.invoice_id,
    invoice_status: lo.invoice_status,
  })),
  labOrdersWithoutCommissionCount: labOrdersWithoutCommission.length,
  labOrdersWithoutCommissionIds: labOrdersWithoutCommission.map(lo => lo.lab_order_id),
  labOrderCommissionsCount: labOrderCommissions.length,
  invoiceMoneySummary: invoiceMoneySummary[0],
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/pass5-commissions-results.json'),
  JSON.stringify(results, null, 2)
);

console.log('Pass 5 Commissions results saved to docs/audit/pass5-commissions-results.json');
