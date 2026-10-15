import sql from "./sql.js";

/**
 * Automate past-due invoice status transitions via scheduled background / cron job.
 * 
 * Criteria:
 * - status IN ('pending', 'partial')
 * - due_date < CURRENT_DATE (or asOfDate)
 * - balance_due > 0 (total - COALESCE(paid_amount, 0) > 0)
 * 
 * Integrity Rule:
 * Under the collections-waterfall model, doctor commissions are tied to `payments` ledger events.
 * Marking an invoice `overdue` has zero adverse effect on doctor commissions or payroll runs.
 * Commissions are not mutated or recalculated here.
 * 
 * Idempotency:
 * Safe to execute multiple times per day. Invoices already 'overdue' are ignored.
 */
export async function processOverdueInvoices({
  asOfDate = new Date(),
  dryRun = false,
  limit = 500,
} = {}) {
  // Normalize comparison date to ISO YYYY-MM-DD
  const dateStr = typeof asOfDate === "string" ? asOfDate : asOfDate.toISOString().split("T")[0];

  // 1. Identify invoices meeting overdue criteria
  const candidates = await sql`
    SELECT i.id, i.invoice_number, i.patient_id, i.total, i.status, i.due_date,
      COALESCE(i.paid_amount, (SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0) as paid_amount,
      (i.total - COALESCE(i.paid_amount, (SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0)) as balance_due
    FROM dental_invoices i
    WHERE i.status IN ('pending', 'partial')
      AND i.due_date IS NOT NULL
      AND i.due_date::date < ${dateStr}::date
      AND (i.total - COALESCE(i.paid_amount, (SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0)) > 0
    ORDER BY i.due_date ASC
    LIMIT ${limit}
  `;

  if (candidates.length === 0) {
    return {
      success: true,
      as_of_date: dateStr,
      processed_count: 0,
      transition_count: 0,
      invoices: [],
      timestamp: new Date().toISOString(),
    };
  }

  const candidateIds = candidates.map((inv) => Number(inv.id));

  // If dryRun mode, return matched candidates without writing
  if (dryRun) {
    return {
      success: true,
      dry_run: true,
      as_of_date: dateStr,
      processed_count: candidateIds.length,
      transition_count: candidateIds.length,
      invoices: candidates,
      timestamp: new Date().toISOString(),
    };
  }

  // 2. Atomically transition candidate invoices to 'overdue'
  const updatedRows = await sql`
    UPDATE dental_invoices
    SET status = 'overdue',
        updated_at = NOW()
    WHERE id = ANY(${candidateIds})
      AND status IN ('pending', 'partial') -- Concurrency guard
    RETURNING id, invoice_number, total, paid_amount, due_date, status
  `;

  return {
    success: true,
    as_of_date: dateStr,
    processed_count: candidateIds.length,
    transition_count: updatedRows.length,
    invoices: updatedRows,
    timestamp: new Date().toISOString(),
  };
}
