import fs from 'node:fs';
import path from 'node:path';

const findings = [
  {
    id: 'P5-001',
    pass: 5,
    severity: 'medium',
    status: 'open',
    category: 'commissions',
    file: 'apps/web/src/app/api/financial/invoices/route.js',
    line: 244,
    role: 'admin, dentist',
    title: 'Commission Accrual Timing Diverges Between Invoice Creation (Unpaid) and Commission Sync (Paid Only)',
    description: 'POST /api/financial/invoices (lines 244-367) inserts dental_doctor_commissions rows (with status="pending") immediately when an invoice is created—even when the invoice is still "unpaid" (paid_amount = 0). By contrast, POST /api/commissions/sync (apps/web/src/app/api/commissions/sync/route.js:35) only generates commissions for invoices where i.status = "paid". Furthermore, GET /api/payroll (apps/web/src/app/api/payroll/route.js:28-36) sums commission_amount across both status IN ("pending", "paid"), causing unpaid invoices created via POST /api/financial/invoices to inflate doctor commission totals on payroll sheets before the patient has paid.',
    reproduction: 'Create an unpaid invoice for a procedure via POST /api/financial/invoices, then call GET /api/payroll for the current month; the doctor commission is already included in commission_earned.',
    impact: 'Inconsistent commission accrual policy between invoice creation and commission sync, and premature inclusion of unpaid-invoice commissions in monthly payroll calculations.',
    recommended_fix: 'Align commission accrual policy across POST /api/financial/invoices, POST /api/financial/payments, POST /api/commissions/sync, and GET /api/payroll (e.g., either accrue commissions only when an invoice reaches "paid" status, or distinguish uncollected vs. earned commissions in payroll).'
  }
];

const resolvedFindings = [
  {
    id: 'P5-RES-001',
    pass: 5,
    severity: 'high',
    status: 'resolved',
    category: 'commissions',
    file: 'apps/web/src/app/api/financial/invoices/route.js',
    line: 247,
    title: 'Invoice Creation Resolves Doctor Attribution for Lab Orders and Deducts Linked Lab Costs From Procedure Revenue',
    verification: 'Confirmed resolved in apps/web/src/app/api/financial/invoices/route.js (lines 247-345) and verified in apps/web/src/app/api/__tests__/commissions-hardening.test.ts.'
  },
  {
    id: 'P5-RES-002',
    pass: 5,
    severity: 'high',
    status: 'resolved',
    category: 'commissions',
    file: 'apps/web/src/app/api/financial/invoices/[id]/route.js',
    line: 88,
    title: 'Cancelling an Invoice Voids Pending Commissions and Creates Negative Reversal Rows for Paid Commissions',
    verification: 'Confirmed resolved in apps/web/src/app/api/financial/invoices/[id]/route.js (lines 88-140) and verified in apps/web/src/app/api/__tests__/owner-decisions-hardening.test.ts.'
  },
  {
    id: 'P5-RES-003',
    pass: 5,
    severity: 'medium',
    status: 'resolved',
    category: 'commissions',
    file: 'apps/web/src/app/api/financial/invoices/route.js',
    line: 230,
    title: 'Invoice-Level Discounts Are Allocated Proportionally Across Non-Lab Items Before Calculating Doctor Commissions',
    verification: 'Confirmed resolved in apps/web/src/app/api/financial/invoices/route.js (lines 230-355) and apps/web/src/app/api/commissions/sync/route.js (lines 72-120).'
  },
  {
    id: 'P5-RES-004',
    pass: 5,
    severity: 'medium',
    status: 'resolved',
    category: 'commissions',
    file: 'apps/web/src/app/api/commissions/sync/route.js',
    line: 28,
    title: 'Commission Sync Uses Advisory Transaction Lock, Proportional Discount Allocation, and Lab-Cost Deduction',
    verification: 'Confirmed resolved in apps/web/src/app/api/commissions/sync/route.js (lines 28-149) with pg_advisory_xact_lock(20260414) and verified in apps/web/src/app/api/__tests__/commissions-hardening.test.ts.'
  }
];

fs.writeFileSync(
  path.resolve('docs/audit/pass5-findings.json'),
  JSON.stringify({ findings, resolvedFindings }, null, 2)
);
fs.writeFileSync(
  path.resolve('docs/audit/pass5-commissions-findings.json'),
  JSON.stringify({ findings, resolvedFindings }, null, 2)
);
console.log(`Pass 5 findings recorded: ${findings.length} open, ${resolvedFindings.length} resolved`);
