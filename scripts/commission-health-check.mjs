/**
 * DreamDental Read-Only Commission Health Check
 * Usage: node scripts/commission-health-check.mjs  (or: bun scripts/commission-health-check.mjs)
 *
 * Strictly READ-ONLY (SELECT queries only). Never writes to the database.
 * Prints counts and numeric IDs only — never names, emails, or credentials.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

export async function runCommissionHealthCheck(sql) {
  const dupRows = await sql`
    SELECT
      invoice_item_id,
      COUNT(*)::int AS row_count,
      array_agg(id ORDER BY id) AS commission_ids
    FROM dental_doctor_commissions
    WHERE status NOT IN ('voided', 'cancelled', 'reversed')
      AND reversal_of_id IS NULL
    GROUP BY invoice_item_id
    HAVING COUNT(*) > 1
    ORDER BY invoice_item_id
  `;

  const unpaidInvRows = await sql`
    SELECT
      dc.id AS commission_id,
      inv.id AS invoice_id
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    JOIN dental_invoices inv ON inv.id = ii.invoice_id
    WHERE dc.status NOT IN ('voided', 'cancelled', 'reversed')
      AND dc.reversal_of_id IS NULL
      AND (
        inv.status != 'paid'
        OR COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = inv.id), 0) < inv.total - 0.01
      )
    ORDER BY dc.id
  `;

  const labWrongDocRows = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id AS credited_doctor_id,
      lo.id AS lab_order_id,
      lo.doctor_id AS lab_order_doctor_id
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    LEFT JOIN dental_lab_orders lo ON ii.source_type = 'lab_order' AND lo.id = ii.source_id
    WHERE dc.status NOT IN ('voided', 'cancelled', 'reversed')
      AND dc.reversal_of_id IS NULL
      AND ii.source_type = 'lab_order'
      AND (lo.id IS NULL OR dc.doctor_id IS DISTINCT FROM lo.doctor_id)
    ORDER BY dc.id
  `;

  const mismatchRows = await sql`
    SELECT
      dc.id AS commission_id
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    LEFT JOIN dental_lab_orders lo ON ii.source_type = 'lab_order' AND lo.id = ii.source_id
    WHERE dc.status NOT IN ('voided', 'cancelled', 'reversed')
      AND dc.reversal_of_id IS NULL
      AND ABS(
        dc.commission_amount - ROUND(
          (
            CASE
              WHEN ii.source_type = 'lab_order' AND lo.id IS NOT NULL
                THEN GREATEST(0, COALESCE(lo.patient_fee, ii.total) - COALESCE(lo.cost, 0))
              ELSE ii.total
            END
          ) * dc.commission_rate / 100.0,
          2
        )
      ) >= 0.01
    ORDER BY dc.id
  `;


  const approvedRows = await sql`
    SELECT id AS commission_id
    FROM dental_doctor_commissions
    WHERE status = 'approved'
    ORDER BY id
  `;

  const paidNoPayRows = await sql`
    SELECT i.id AS invoice_id
    FROM dental_invoices i
    LEFT JOIN dental_payments dp ON dp.invoice_id = i.id
    WHERE i.status = 'paid'
    GROUP BY i.id
    HAVING COUNT(dp.id) = 0 OR COALESCE(SUM(dp.amount), 0) <= 0
    ORDER BY i.id
  `;

  const inactivePendingRows = await sql`
    SELECT
      u.id AS doctor_id,
      array_agg(dc.id ORDER BY dc.id) AS commission_ids
    FROM dental_doctor_commissions dc
    JOIN dental_users u ON u.id = dc.doctor_id
    WHERE u.is_active = false
      AND dc.status = 'pending'
    GROUP BY u.id
    ORDER BY u.id
  `;

  const dupCommIds = dupRows.flatMap((r) => (r.commission_ids || []).map(Number));
  const inactiveCommIds = inactivePendingRows.flatMap((r) => (r.commission_ids || []).map(Number));

  return {
    duplicatesPerItem: {
      count: dupRows.length,
      invoice_item_ids: dupRows.map((r) => Number(r.invoice_item_id)),
      commission_ids: dupCommIds,
    },
    rowsOnUnpaidOrPartialInvoices: {
      count: unpaidInvRows.length,
      commission_ids: unpaidInvRows.map((r) => Number(r.commission_id)),
      invoice_ids: [...new Set(unpaidInvRows.map((r) => Number(r.invoice_id)))],
    },
    labLinesWrongDoctor: {
      count: labWrongDocRows.length,
      commission_ids: labWrongDocRows.map((r) => Number(r.commission_id)),
    },
    amountMismatches: {
      count: mismatchRows.length,
      commission_ids: mismatchRows.map((r) => Number(r.commission_id)),
    },
    approvedStatusRows: {
      count: approvedRows.length,
      commission_ids: approvedRows.map((r) => Number(r.commission_id)),
    },
    paidInvoicesWithoutPayments: {
      count: paidNoPayRows.length,
      invoice_ids: paidNoPayRows.map((r) => Number(r.invoice_id)),
    },
    inactiveDoctorsWithPendingRows: {
      count: inactivePendingRows.length,
      doctor_ids: inactivePendingRows.map((r) => Number(r.doctor_id)),
      commission_ids: inactiveCommIds,
    },
  };
}

async function main() {
  const envPath = path.resolve(repoRoot, "apps/web/.env");
  const envContent = fs.readFileSync(envPath, "utf8");
  const match = envContent.match(/^DATABASE_URL=(.+)$/m);
  if (!match) {
    throw new Error("DATABASE_URL not found in apps/web/.env");
  }
  const rawUrl = match[1].trim().replace(/^["']|["']$/g, "");
  const parsedHost = new URL(rawUrl).hostname;
  const { neon } = await import("../apps/web/node_modules/@neondatabase/serverless/index.mjs");
  const sql = neon(rawUrl);

  const report = await runCommissionHealthCheck(sql);
  console.log(JSON.stringify({ dbHost: parsedHost, report }, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error("Health check error:", err.message);
    process.exit(1);
  });
}
