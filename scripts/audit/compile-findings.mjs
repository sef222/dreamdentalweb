import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

const pass1 = JSON.parse(fs.readFileSync(path.join(projectRoot, 'docs/audit/pass1-permissions-results.json'), 'utf8'));
const pass2 = JSON.parse(fs.readFileSync(path.join(projectRoot, 'docs/audit/pass2-workflows-results.json'), 'utf8'));
const pass3 = JSON.parse(fs.readFileSync(path.join(projectRoot, 'docs/audit/pass3-buttons-results.json'), 'utf8'));
const pass4 = JSON.parse(fs.readFileSync(path.join(projectRoot, 'docs/audit/pass4-strings-results.json'), 'utf8'));
const pass5 = JSON.parse(fs.readFileSync(path.join(projectRoot, 'docs/audit/pass5-commissions-results.json'), 'utf8'));
const pass6 = JSON.parse(fs.readFileSync(path.join(projectRoot, 'docs/audit/pass6-sweep-results.json'), 'utf8'));

// Curate and prioritize findings with clean unified schema
const allFindings = [];

// Specific High Priority Findings:
allFindings.push({
  id: 'FINDING-01-COMM-WRONG-DOCTOR-CREDIT',
  category: 'FINANCIAL',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/commissions/sync/route.js:100',
  description: 'Invoiced lab orders credit invoice creator instead of assigned doctor; verified on demo DB orders #1 and #230 paying Doctor #1 instead of Doctor #2 ($2,360 mismatch).',
  evidence: 'commissions/sync/route.js:100 falls back to inv.created_by. Demo DB commission records #36 and #38 credit doctor_id=1 for lab orders assigned to doctor_id=2.',
  fixSize: 'M',
});

allFindings.push({
  id: 'FINDING-02-COMM-CANCEL-NO-REVERSAL',
  category: 'FINANCIAL',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/financial/invoices/route.js:513',
  description: 'Invoice cancellation resets procedure flags and unlinks lab orders but never deletes or reverses generated doctor commissions.',
  evidence: 'invoices/route.js:513-556 transaction updates dental_invoices, procedures, appointments, and lab orders, but contains no query for dental_doctor_commissions.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-03-COMM-UNDEFINED-PERM-LOCKOUT',
  category: 'PERMISSIONS',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/commissions/[id]/route.js:6',
  description: 'DELETE /api/commissions/:id requires permission "financial_management", which is not defined in dental_permissions, locking out all non-Administrators.',
  evidence: 'requirePermission(user, "financial_management") in commissions/[id]/route.js:6. "financial_management" does not exist in schema.sql dental_permissions.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-04-SEC-UPDATES-UNAUTHENTICATED',
  category: 'SECURITY',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/updates/install/route.ts:3',
  description: 'All software update endpoints (/api/updates/*) lack authentication and permission checks; unauthenticated LAN callers can trigger installs and channel switches.',
  evidence: 'Neither getAuthUser nor requireAuth is called in updates/channel, check, download, install, skip, or status routes.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-05-PRIV-PATIENT-FINANCIAL-LEAK',
  category: 'PERMISSIONS',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/patients/[id]/route.js:21',
  description: 'GET /api/patients/:id returns total_outstanding, total_billed, and total_paid to roles lacking view_financial (e.g. Dental Assistant).',
  evidence: 'patients/[id]/route.js:21-32 selects financial aggregates without checking view_financial or sanitizing the response object.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-06-PRIV-APPT-LAB-COST-LEAK',
  category: 'PERMISSIONS',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/appointments/route.js:109',
  description: 'GET /api/appointments leaks internal lab cost (cost) and patient fee to any role with view_appointments without checking view_financial.',
  evidence: 'appointments/route.js:109-110 serializes lo.cost and lo.patient_fee in JSON aggregation for all appointments without role check.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-07-FLOW-INVOICE-ZERO-ITEMS',
  category: 'DATA_INTEGRITY',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/financial/invoices/route.js:99',
  description: 'System permits creation of orphan invoices with total/subtotal amount but zero line items; verified on demo DB invoice #48 ($800.00 total, 0 items).',
  evidence: 'Demo DB query on invoice #48: total="800.00", items=[] (0 rows in dental_invoice_items).',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-08-FLOW-LAB-INVOICED-MUTATION',
  category: 'WORKFLOWS',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/utils/lab-orders-data.js:208',
  description: 'Invoiced lab orders can be unlinked or moved to different treatment plans, or have fees modified post-invoicing without checks against invoice_id.',
  evidence: 'linkLabOrderToPlan (line 208), unlinkLabOrder (line 384), and validateOrderUpdate (line 526) do not verify whether order.invoice_id is null.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-09-FLOW-INVENTORY-DOUBLE-DEDUCT',
  category: 'WORKFLOWS',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/appointments/[id]/route.js:211',
  description: 'Appointment completion deducts inventory materials, but status reversion from completed to cancelled/scheduled does not restore stock, causing double deduction on re-completion.',
  evidence: 'appointments/[id]/route.js:211 checks old !== "completed" && status === "completed", with no inverse branch when transitioning away from completed.',
  fixSize: 'M',
});

allFindings.push({
  id: 'FINDING-10-FLOW-STATUS-MISMATCH-PARTIAL',
  category: 'FINANCIAL',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/financial/payments/route.js:179',
  description: 'payments/route.js sets invoice status to "partial" instead of schema standard "partially_paid", breaking filter queries and database status checks.',
  evidence: 'payments/route.js:179: newStatus = newPaid >= alloc.total ? "paid" : newPaid > 0 ? "partial" : "pending".',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-11-DATA-MULTI-WRITE-NO-TX',
  category: 'DATA_INTEGRITY',
  severity: 'HIGH',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/appointments/[id]/route.js:290',
  description: 'DELETE /api/appointments/:id and 26 other handlers perform multiple SQL writes outside transactions; failure mid-execution leaves orphaned foreign keys.',
  evidence: 'appointments/[id]/route.js:290-304 executes 5 sequential updates and deletes without sql.transaction().',
  fixSize: 'M',
});

// Add Medium findings:
allFindings.push({
  id: 'FINDING-12-PERM-HARDCODED-ADMIN-CHECKS',
  category: 'PERMISSIONS',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/settings/reset/route.js:13',
  description: 'Multiple handlers check user.role_name !== "Administrator" directly instead of using permission helpers, breaking custom admin roles.',
  evidence: 'Direct role string checks in settings/reset/route.js:13 and dental-chart/definitions/route.js:18.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-13-AUDIT-NO-LOG-SENSITIVE-DELETES',
  category: 'PERMISSIONS',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/commissions/[id]/route.js:12',
  description: 'Sensitive deletion of commission overrides via DELETE /api/commissions/:id does not write an audit log entry.',
  evidence: 'commissions/[id]/route.js:12 deletes from dental_procedure_commissions without calling logAudit().',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-14-PERF-N-PLUS-ONE',
  category: 'PERFORMANCE',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/appointments/[id]/route.js:236',
  description: 'Material deduction and commission syncing queries executed sequentially inside loops (45 instances across API).',
  evidence: 'Loop executing sql`UPDATE dental_inventory_items ...` inside for (const item of invItems) in appointments/[id]/route.js:236.',
  fixSize: 'M',
});

allFindings.push({
  id: 'FINDING-15-TIME-REPORT-UTC-BUCKETING',
  category: 'WORKFLOWS',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/reports/route.js:63',
  description: 'Revenue aggregations use DATE_TRUNC and DATE(created_at) without clinic timezone conversion, misallocating evening payments into the wrong day/month.',
  evidence: 'reports/route.js:63, 69 uses PostgreSQL server session timezone instead of created_at AT TIME ZONE timezone.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-16-COMM-PERIOD-BOUNDARY-DATE',
  category: 'FINANCIAL',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/payroll/route.js:60',
  description: 'Payroll aggregates doctor commissions by dental_doctor_commissions.created_at (manual sync timestamp) rather than procedure or payment date.',
  evidence: 'payroll/route.js:60 filters WHERE created_at >= startDate AND created_at < endDate.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-17-COMM-UNPAID-COMMISSIONS-PENDING',
  category: 'FINANCIAL',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/payroll/route.js:178',
  description: 'Saving a finalized payroll sheet never updates dental_doctor_commissions.status to "paid"; commission records remain "pending" indefinitely.',
  evidence: 'payroll/route.js:178 updates dental_payroll_sheets but does not update dental_doctor_commissions.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-18-UI-PATIENT-ORPHANED-WORKFLOW',
  category: 'WORKFLOWS',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/patients/[id]/page.jsx:14',
  description: 'Patient profile page lacks Treatment Plans and Invoices tabs, forcing clinical staff to leave patient context to view or manage plans.',
  evidence: 'TABS array in patients/[id]/page.jsx:14 contains only ["overview", "appointments", "dental_chart", "notes", "xrays"].',
  fixSize: 'M',
});

allFindings.push({
  id: 'FINDING-19-COMM-INVOICE-DISCOUNT-UNREFLECTED',
  category: 'FINANCIAL',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/commissions/sync/route.js:126',
  description: 'Commissions are calculated on gross item.total without factoring in invoice-level discounts; clinic absorbs 100% of discounts.',
  evidence: 'commissions/sync/route.js:126: commissionAmount = (parseFloat(item.total) * baseRate) / 100.',
  fixSize: 'S',
});

allFindings.push({
  id: 'FINDING-20-COMM-PARTIAL-PAYMENT-ZERO',
  category: 'FINANCIAL',
  severity: 'MEDIUM',
  status: 'CONFIRMED',
  file: 'apps/web/src/app/api/commissions/sync/route.js:15',
  description: 'Commission sync ignores partially paid invoices; doctors receive 0% commission until invoice is 100% paid even on multi-thousand dollar treatments.',
  evidence: 'commissions/sync/route.js:15: WHERE status = "paid".',
  fixSize: 'S',
});

// Append Low findings (grouped by category)
const lowFindings = [
  ...pass4.findings.filter(f => f.severity === 'LOW'),
  ...pass6.findings.filter(f => f.severity === 'LOW'),
  ...pass3.findings.filter(f => f.severity === 'LOW'),
];

allFindings.push(...lowFindings);

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/findings.json'),
  JSON.stringify(allFindings, null, 2)
);

console.log(`Compiled findings.json: ${allFindings.length} total findings.`);
console.log(`HIGH: ${allFindings.filter(f => f.severity === 'HIGH').length}`);
console.log(`MEDIUM: ${allFindings.filter(f => f.severity === 'MEDIUM').length}`);
console.log(`LOW: ${allFindings.filter(f => f.severity === 'LOW').length}`);
