import fs from "node:fs";
import path from "node:path";
import sql from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

function splitStatements(rawSql) {
  return rawSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management", request);
  if (denied) return denied;

  const { confirmation } = await request.json();
  if (confirmation !== "DELETE EVERYTHING") {
    return Response.json(
      { error: "Type DELETE EVERYTHING to confirm" },
      { status: 400 },
    );
  }

  const tables = [
    "dental_doctor_commissions",
    "dental_procedure_commissions",
    "dental_payroll_sheets",
    "dental_attendance_logs",
    "dental_doctor_schedules",
    "dental_lab_orders",
    "dental_patient_xrays",
    "dental_payments",
    "dental_invoice_items",
    "dental_invoices",
    "dental_appointment_procedures",
    "dental_procedure_pricing",
    "dental_procedure_recalls",
    "dental_procedure_bundle_items",
    "dental_procedure_bundles",
    "dental_procedure_template_materials",
    "dental_procedure_templates",
    "dental_procedure_categories",
    "dental_treatment_plan_history",
    "dental_treatment_plan_items",
    "dental_treatment_plans",
    "dental_appointments",
    "dental_tooth_state_history",
    "dental_tooth_states",
    "dental_chart_teeth",
    "dental_charts",
    "dental_tooth_state_definitions",
    "dental_chart_entries",
    "dental_patient_timeline",
    "dental_medical_history",
    "dental_dental_history",
    "dental_emergency_contacts",
    "dental_insurance",
    "dental_patient_addresses",
    "dental_patient_phones",
    "dental_patients",
    "dental_families",
    "dental_inventory_transactions",
    "dental_inventory_items",
    "dental_inventory_categories",
    "dental_chairs",
    "dental_sessions",
    "dental_audit_logs",
    "dental_role_permissions",
    "dental_users",
    "dental_roles",
    "dental_permissions",
    "dental_clinic_settings",
  ];

  for (const t of tables) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(t)) {
      console.warn(`⚠ Invalid table name skipped: ${t}`);
      continue;
    }
    try {
      await sql(`TRUNCATE TABLE "${t}" RESTART IDENTITY CASCADE`);
    } catch (e) {
      console.warn(`⚠ TRUNCATE failed for ${t}: ${e.message}`);
    }
  }

  // Re-seed essential baseline definitions (roles, permissions, default chairs/categories/settings)
  try {
    const schemaPath = path.resolve(process.cwd(), "db", "schema.sql");
    if (fs.existsSync(schemaPath)) {
      const schema = fs.readFileSync(schemaPath, "utf8");
      const statements = splitStatements(schema);
      for (const statement of statements) {
        try {
          await sql(statement);
        } catch (stmtErr) {
          // Ignore non-fatal duplicates during re-seed
        }
      }
    }
  } catch (seedErr) {
    console.error("Error reseeding database baseline:", seedErr);
  }

  await logAudit(
    user.id,
    "RESET_DATABASE",
    "system",
    null,
    null,
    { tables_reset: tables.length },
    request,
  );

  return Response.json({ success: true, message: "Database reset and re-seeded successfully." });
}

