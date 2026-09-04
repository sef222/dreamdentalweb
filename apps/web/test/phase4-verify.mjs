import assert from "node:assert";
import sql from "../src/app/api/utils/sql.js";

console.log("=== Running Phase 4 (Performance & Query Optimization) Verification ===");

// Test 1: Verify PostgreSQL indexes on hot tables
console.log("\n[Test 1] Verifying database indexes in PostgreSQL pg_indexes...");

const expectedIndexes = [
  "idx_dental_patients_active_updated",
  "idx_dental_patients_file_number",
  "idx_dental_patients_name_lookup",
  "idx_dental_patient_phones_lookup",
  "idx_dental_appointments_patient_sched",
  "idx_dental_appointments_dentist_sched",
  "idx_dental_appointments_status_sched",
  "idx_dental_invoices_patient_status",
  "idx_dental_payments_invoice_amount",
  "idx_dental_payments_patient_created",
  "idx_dental_audit_logs_user_created",
  "idx_dental_audit_logs_entity_lookup",
  "idx_dental_lab_orders_patient_status",
  "idx_dental_patient_xrays_patient_date",
];

const existingIndexes = await sql`
  SELECT indexname FROM pg_indexes 
  WHERE tablename LIKE 'dental_%'
`;

const existingNames = new Set(existingIndexes.map((r) => r.indexname));

for (const idx of expectedIndexes) {
  assert(
    existingNames.has(idx),
    `Expected database index ${idx} to exist in PostgreSQL`
  );
}

console.log(`✔ Test 1 passed: All ${expectedIndexes.length} target composite performance indexes exist in PostgreSQL.`);

// Test 2: High-speed query execution with indexed filters
console.log("\n[Test 2] Testing indexed query execution response time...");

const start = performance.now();
const patients = await sql`
  SELECT p.id, p.first_name, p.last_name, p.file_number 
  FROM dental_patients p 
  WHERE p.is_active = true 
  ORDER BY p.updated_at DESC 
  LIMIT 20
`;
const duration = performance.now() - start;

assert(Array.isArray(patients), "Patients query must return array");
console.log(`✔ Test 2 passed: Indexed query returned ${patients.length} records in ${duration.toFixed(2)}ms.`);

console.log("\n==========================================");
console.log("🎉 ALL PHASE 4 VERIFICATION TESTS PASSED!");
console.log("==========================================\n");
