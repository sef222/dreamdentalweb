import { readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

function getDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const configPath = join(process.cwd(), "data", "database.json");
    const json = JSON.parse(readFileSync(configPath, "utf8"));
    if (json.databaseUrl) return json.databaseUrl;
  } catch {}
  try {
    const envPath = join(process.cwd(), ".env");
    const envContent = readFileSync(envPath, "utf8");
    for (const line of envContent.split(/\r?\n/)) {
      if (line.startsWith("DATABASE_URL=")) {
        return line.split("=").slice(1).join("=").replace(/^["']|["']$/g, "");
      }
    }
  } catch {}
  return null;
}

const dbUrl = getDatabaseUrl();
if (!dbUrl) {
  console.error("No DATABASE_URL found!");
  process.exit(1);
}

const sql = neon(dbUrl);

const tables = [
  "dental_audit_log",
  "dental_payments",
  "dental_invoice_items",
  "dental_invoices",
  "dental_appointment_procedures",
  "dental_procedure_template_materials",
  "dental_procedure_templates",
  "dental_procedure_categories",
  "dental_treatment_plan_items",
  "dental_treatment_plans",
  "dental_appointments",
  "dental_patient_timeline",
  "dental_chart_entries",
  "dental_medical_history",
  "dental_dental_history",
  "dental_emergency_contacts",
  "dental_insurance",
  "dental_patient_addresses",
  "dental_patient_phones",
  "dental_patients",
  "dental_families",
  "dental_inventory_items",
  "dental_inventory_categories",
  "dental_chairs",
  "dental_sessions",
  "dental_users",
  "dental_role_permissions",
  "dental_permissions",
  "dental_roles",
  "dental_clinic_settings",
];

async function wipe() {
  console.log("🗑  Wiping all tables...");
  for (const t of tables) {
    try {
      await sql("TRUNCATE TABLE " + t + " RESTART IDENTITY CASCADE");
      console.log("  ✓", t);
    } catch (e) {
      console.warn("  ⚠ skipped", t, "-", e.message.split("\n")[0]);
    }
  }
  console.log("\n✅ Database wiped clean.");
  console.log("👉 Now go to http://localhost:4000/setup to create your admin account.");
}

wipe();
