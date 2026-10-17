import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "../../../apps/web/node_modules/@neondatabase/serverless/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

// Load DATABASE_URL from apps/web/.env without printing credentials
const envPath = path.resolve(repoRoot, "apps/web/.env");
const envContent = fs.readFileSync(envPath, "utf8");
const dbUrlMatch = envContent.match(/^DATABASE_URL=(.+)$/m);
if (!dbUrlMatch) {
  throw new Error("DATABASE_URL not found in apps/web/.env");
}
const rawUrl = dbUrlMatch[1].trim().replace(/^["']|["']$/g, "");
const sql = neon(rawUrl);

async function main() {
  const report = {};

  // 0. Check tables matching %commission% or %payroll%
  report.tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND (table_name LIKE '%commission%' OR table_name LIKE '%payroll%')
    ORDER BY table_name
  `;

  // 1. Live schema columns for commission/payroll tables + dental_users commission columns
  report.columns = await sql`
    SELECT table_name, column_name, data_type, numeric_precision, numeric_scale, character_maximum_length, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND (
        table_name IN ('dental_doctor_commissions', 'dental_procedure_commissions', 'dental_payroll_sheets')
        OR (table_name = 'dental_users' AND column_name IN ('commission_rate', 'commission_mode', 'base_salary', 'hourly_rate', 'employment_type'))
        OR (table_name = 'dental_invoices' AND column_name IN ('commissions_processed', 'total', 'paid_amount', 'discount', 'discount_type', 'tax_rate', 'tax_amount', 'status'))
      )
    ORDER BY table_name, ordinal_position
  `;

  // 2. Constraints on commission/payroll tables
  report.constraints = await sql`
    SELECT rel.relname AS table_name, con.conname AS constraint_name, con.contype AS constraint_type, pg_get_constraintdef(con.oid) AS definition
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname IN ('dental_doctor_commissions', 'dental_procedure_commissions', 'dental_payroll_sheets')
    ORDER BY rel.relname, con.conname
  `;

  // 3. Indexes on commission/payroll tables
  report.indexes = await sql`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename IN ('dental_doctor_commissions', 'dental_procedure_commissions', 'dental_payroll_sheets')
    ORDER BY tablename, indexname
  `;

  // 4. Summary of users & commission configs (IDs, role_id, role_name, mode, rate, base_salary, is_active — NO names/emails)
  report.users = await sql`
    SELECT u.id, u.role_id, r.name AS role_name, u.is_active, u.commission_mode, u.commission_rate, u.base_salary, u.employment_type
    FROM dental_users u
    LEFT JOIN dental_roles r ON r.id = u.role_id
    ORDER BY u.id
  `;

  // 5. All rows in dental_procedure_commissions
  report.procedureCommissions = await sql`
    SELECT id, doctor_id, template_id, commission_rate, created_at
    FROM dental_procedure_commissions
    ORDER BY id
  `;

  // 6. All rows in dental_payroll_sheets
  report.payrollSheets = await sql`
    SELECT id, user_id, month, year, base_salary, total_hours, late_deductions, overtime_bonus, net_payout, status, created_at, updated_at
    FROM dental_payroll_sheets
    ORDER BY year DESC, month DESC, user_id ASC
  `;

  // 7. All rows in dental_doctor_commissions with joined context (IDs & numeric fields only)
  report.allDoctorCommissions = await sql`
    SELECT
      dc.id,
      dc.doctor_id,
      u.commission_mode AS doctor_current_mode,
      u.commission_rate AS doctor_current_rate,
      dc.invoice_item_id,
      dc.commission_amount,
      dc.commission_rate,
      dc.status,
      dc.voided_at,
      dc.void_reason,
      dc.reversal_of_id,
      dc.created_at,
      dc.updated_at,
      ii.invoice_id,
      ii.source_type,
      ii.source_id,
      ii.appointment_id AS item_appointment_id,
      ii.treatment_plan_id AS item_plan_id,
      ii.total AS item_total,
      ii.unit_price AS item_unit_price,
      ii.quantity AS item_quantity,
      inv.status AS invoice_status,
      inv.total AS invoice_total,
      inv.paid_amount AS invoice_paid_amount,
      inv.discount AS invoice_discount,
      inv.tax_amount AS invoice_tax_amount,
      inv.appointment_id AS inv_appointment_id,
      inv.treatment_plan_id AS inv_plan_id,
      inv.created_by AS inv_created_by,
      inv.commissions_processed
    FROM dental_doctor_commissions dc
    LEFT JOIN dental_users u ON u.id = dc.doctor_id
    LEFT JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    LEFT JOIN dental_invoices inv ON inv.id = ii.invoice_id
    ORDER BY dc.id ASC
  `;

  // 8. Section 14a: Duplicates per invoice_item_id
  report.duplicatesPerItem = await sql`
    SELECT
      invoice_item_id,
      COUNT(*)::int AS row_count,
      ARRAY_AGG(id ORDER BY id) AS commission_ids,
      ARRAY_AGG(status ORDER BY id) AS statuses,
      ARRAY_AGG(doctor_id ORDER BY id) AS doctor_ids,
      ARRAY_AGG(commission_amount ORDER BY id) AS amounts
    FROM dental_doctor_commissions
    GROUP BY invoice_item_id
    HAVING COUNT(*) > 1
    ORDER BY invoice_item_id
  `;

  // 9. Section 14b: Commissions on invoices not fully paid
  report.commissionsOnUnpaidOrPartialInvoices = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id,
      dc.invoice_item_id,
      dc.commission_amount,
      dc.status AS commission_status,
      inv.id AS invoice_id,
      inv.status AS invoice_status,
      inv.total AS invoice_total,
      inv.paid_amount AS invoice_paid_amount,
      COALESCE((SELECT SUM(p.amount) FROM dental_payments p WHERE p.invoice_id = inv.id), 0) AS sum_payments
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    JOIN dental_invoices inv ON inv.id = ii.invoice_id
    WHERE inv.status != 'paid' OR COALESCE(inv.paid_amount, 0) < inv.total
    ORDER BY dc.id
  `;

  // 10. Section 14c: Fully paid invoices with an eligible doctor and no commission row
  report.paidInvoicesMissingCommissions = await sql`
    SELECT
      inv.id AS invoice_id,
      inv.status AS invoice_status,
      inv.total AS invoice_total,
      inv.paid_amount,
      inv.commissions_processed,
      ii.id AS invoice_item_id,
      ii.source_type,
      ii.source_id,
      ii.total AS item_total,
      ii.appointment_id AS item_appt_id,
      ii.treatment_plan_id AS item_plan_id,
      inv.appointment_id AS inv_appt_id,
      inv.treatment_plan_id AS inv_plan_id,
      ap_a.dentist_id AS proc_appt_dentist_id,
      tpi_tp.dentist_id AS tpi_plan_dentist_id,
      tpi_a.dentist_id AS tpi_appt_dentist_id,
      lo.doctor_id AS lab_order_doctor_id,
      lo.cost AS lab_order_cost,
      lo.patient_fee AS lab_order_fee,
      ia.dentist_id AS item_appt_dentist_id,
      itp.dentist_id AS item_plan_dentist_id,
      inva.dentist_id AS inv_appt_dentist_id,
      invtp.dentist_id AS inv_plan_dentist_id
    FROM dental_invoices inv
    JOIN dental_invoice_items ii ON ii.invoice_id = inv.id
    LEFT JOIN dental_appointment_procedures ap ON (ii.source_type = 'procedure' AND ii.source_id = ap.id)
    LEFT JOIN dental_appointments ap_a ON ap_a.id = ap.appointment_id
    LEFT JOIN dental_treatment_plan_items tpi ON (ii.source_type IN ('treatment_plan_item', 'treatment_plan') AND ii.source_id = tpi.id)
    LEFT JOIN dental_treatment_plans tpi_tp ON tpi_tp.id = tpi.plan_id
    LEFT JOIN dental_appointments tpi_a ON (tpi_a.treatment_plan_id = tpi.plan_id AND tpi_a.dentist_id IS NOT NULL)
    LEFT JOIN dental_lab_orders lo ON (ii.source_type = 'lab_order' AND ii.source_id = lo.id)
    LEFT JOIN dental_appointments ia ON ia.id = ii.appointment_id
    LEFT JOIN dental_treatment_plans itp ON itp.id = ii.treatment_plan_id
    LEFT JOIN dental_appointments inva ON inva.id = inv.appointment_id
    LEFT JOIN dental_treatment_plans invtp ON invtp.id = inv.treatment_plan_id
    WHERE inv.status = 'paid'
      AND NOT EXISTS (
        SELECT 1 FROM dental_doctor_commissions dc
        WHERE dc.invoice_item_id = ii.id
      )
    ORDER BY inv.id, ii.id
  `;

  // 11. Section 14d: Rows for doctors on mode 'none'
  report.rowsForModeNone = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id,
      u.commission_mode,
      u.commission_rate AS user_rate,
      dc.invoice_item_id,
      dc.commission_amount,
      dc.commission_rate AS recorded_rate,
      dc.status
    FROM dental_doctor_commissions dc
    JOIN dental_users u ON u.id = dc.doctor_id
    WHERE u.commission_mode = 'none' OR u.commission_mode IS NULL
    ORDER BY dc.id
  `;

  // 12. Section 14e: Amounts that are not rate x base to the cent
  report.amountMismatches = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id,
      dc.invoice_item_id,
      dc.status,
      dc.commission_amount,
      dc.commission_rate,
      ii.source_type,
      ii.source_id,
      ii.total AS item_total,
      lo.id AS lab_order_id,
      lo.patient_fee AS lab_patient_fee,
      lo.cost AS lab_cost,
      ROUND((ii.total * dc.commission_rate / 100.0)::numeric, 2) AS expected_on_item_total,
      CASE
        WHEN ii.source_type = 'lab_order' AND lo.id IS NOT NULL
        THEN ROUND((GREATEST(0, COALESCE(lo.patient_fee, ii.total) - COALESCE(lo.cost, 0)) * dc.commission_rate / 100.0)::numeric, 2)
        ELSE ROUND((ii.total * dc.commission_rate / 100.0)::numeric, 2)
      END AS expected_on_true_base
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    LEFT JOIN dental_lab_orders lo ON (ii.source_type = 'lab_order' AND ii.source_id = lo.id)
    WHERE dc.commission_amount != CASE
        WHEN ii.source_type = 'lab_order' AND lo.id IS NOT NULL
        THEN ROUND((GREATEST(0, COALESCE(lo.patient_fee, ii.total) - COALESCE(lo.cost, 0)) * dc.commission_rate / 100.0)::numeric, 2)
        ELSE ROUND((ii.total * dc.commission_rate / 100.0)::numeric, 2)
      END
      OR dc.commission_amount != ROUND((ii.total * dc.commission_rate / 100.0)::numeric, 2)
    ORDER BY dc.id
  `;

  // 13. Section 14f: Rows whose invoice was cancelled
  report.rowsOnCancelledInvoices = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id,
      dc.invoice_item_id,
      dc.commission_amount,
      dc.commission_rate,
      dc.status AS commission_status,
      dc.voided_at,
      dc.void_reason,
      dc.reversal_of_id,
      inv.id AS invoice_id,
      inv.status AS invoice_status
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    JOIN dental_invoices inv ON inv.id = ii.invoice_id
    WHERE inv.status = 'cancelled'
    ORDER BY dc.id
  `;

  // 14. Section 14g: Orphans
  report.orphans = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id,
      dc.invoice_item_id,
      u.id AS matched_user_id,
      ii.id AS matched_item_id,
      inv.id AS matched_invoice_id
    FROM dental_doctor_commissions dc
    LEFT JOIN dental_users u ON u.id = dc.doctor_id
    LEFT JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    LEFT JOIN dental_invoices inv ON inv.id = ii.invoice_id
    WHERE u.id IS NULL OR ii.id IS NULL OR inv.id IS NULL
    ORDER BY dc.id
  `;

  // 15. Section 14h: Amounts with more than two decimals
  report.moreThanTwoDecimals = await sql`
    SELECT id, doctor_id, invoice_item_id, commission_amount, commission_rate
    FROM dental_doctor_commissions
    WHERE commission_amount != ROUND(commission_amount, 2)
       OR SCALE(commission_amount) > 2
    ORDER BY id
  `;

  // 16. Section 14i: Lab order lines & commissions (including #36 and #38 and any lab_order invoice items)
  report.labOrderCommissions = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id AS credited_doctor_id,
      dc.invoice_item_id,
      dc.commission_amount,
      dc.commission_rate,
      dc.status AS commission_status,
      dc.voided_at,
      dc.void_reason,
      ii.invoice_id,
      ii.source_type,
      ii.source_id,
      ii.total AS item_total,
      lo.id AS lab_order_id,
      lo.doctor_id AS lab_order_doctor_id,
      lo.patient_fee AS lab_patient_fee,
      lo.cost AS lab_cost,
      lo.appointment_id AS lab_appt_id,
      lo.treatment_plan_id AS lab_plan_id,
      inv.created_by AS invoice_created_by,
      inv.appointment_id AS inv_appt_id,
      inv.treatment_plan_id AS inv_plan_id
    FROM dental_doctor_commissions dc
    JOIN dental_invoice_items ii ON ii.id = dc.invoice_item_id
    JOIN dental_invoices inv ON inv.id = ii.invoice_id
    LEFT JOIN dental_lab_orders lo ON (
      (ii.source_type = 'lab_order' AND ii.source_id = lo.id)
      OR lo.invoice_id = inv.id
    )
    WHERE ii.source_type = 'lab_order' OR dc.id IN (36, 38)
    ORDER BY dc.id
  `;

  // Also check what happened to commissions #36 and #38 specifically (even if deleted or if max(id) > 38)
  report.commissions36And38Check = await sql`
    SELECT id, doctor_id, invoice_item_id, commission_amount, commission_rate, status, voided_at, void_reason, reversal_of_id, created_at
    FROM dental_doctor_commissions
    WHERE id IN (36, 38)
  `;

  // Also inspect all invoice_items with source_type = 'lab_order' and their commissions
  report.allLabOrderInvoiceItems = await sql`
    SELECT
      ii.id AS invoice_item_id,
      ii.invoice_id,
      ii.source_type,
      ii.source_id,
      ii.total AS item_total,
      inv.status AS invoice_status,
      inv.created_by AS invoice_created_by,
      lo.id AS lab_order_id,
      lo.doctor_id AS lab_order_doctor_id,
      lo.patient_fee,
      lo.cost,
      (
        SELECT json_agg(json_build_object(
          'id', dc.id,
          'doctor_id', dc.doctor_id,
          'commission_amount', dc.commission_amount,
          'commission_rate', dc.commission_rate,
          'status', dc.status
        ) ORDER BY dc.id)
        FROM dental_doctor_commissions dc
        WHERE dc.invoice_item_id = ii.id
      ) AS commissions
    FROM dental_invoice_items ii
    JOIN dental_invoices inv ON inv.id = ii.invoice_id
    LEFT JOIN dental_lab_orders lo ON lo.id = ii.source_id
    WHERE ii.source_type = 'lab_order'
    ORDER BY ii.id
  `;

  // 17. Section 14j: Commissions linked to a payroll sheet (either status='paid' or falling inside an existing payroll sheet's user_id + month/year)
  report.commissionsLinkedToPayroll = await sql`
    SELECT
      dc.id AS commission_id,
      dc.doctor_id,
      dc.invoice_item_id,
      dc.commission_amount,
      dc.status AS commission_status,
      dc.created_at,
      EXTRACT(MONTH FROM dc.created_at AT TIME ZONE 'Africa/Cairo')::int AS comm_month,
      EXTRACT(YEAR FROM dc.created_at AT TIME ZONE 'Africa/Cairo')::int AS comm_year,
      ps.id AS payroll_sheet_id,
      ps.status AS payroll_sheet_status,
      ps.net_payout AS payroll_sheet_net_payout
    FROM dental_doctor_commissions dc
    LEFT JOIN dental_payroll_sheets ps
      ON ps.user_id = dc.doctor_id
     AND ps.month = EXTRACT(MONTH FROM dc.created_at AT TIME ZONE 'Africa/Cairo')::int
     AND ps.year = EXTRACT(YEAR FROM dc.created_at AT TIME ZONE 'Africa/Cairo')::int
    WHERE dc.status = 'paid' OR ps.id IS NOT NULL
    ORDER BY dc.id
  `;

  const outPath = path.resolve(process.cwd(), "scripts/audit/commission-trace/demo-db-observations.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log("Saved SELECT-only demo DB observations to", outPath);
  console.log("Total doctor_commissions rows:", report.allDoctorCommissions.length);
  console.log("Total procedure_commissions rows:", report.procedureCommissions.length);
  console.log("Total payroll_sheets rows:", report.payrollSheets.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
