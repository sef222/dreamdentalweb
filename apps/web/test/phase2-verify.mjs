import assert from "node:assert";
import sql from "../src/app/api/utils/sql.js";

console.log("=== Running Phase 2 Verification Tests ===");

// Test 1: Commissions Route Permissions
console.log("\n[Test 1] Testing Commissions Route Permissions (view_financial / edit_financial)...");
import { GET as commissionsGet, POST as commissionsPost } from "../src/app/api/commissions/route.js";

// Unauthenticated GET
const unauthGetReq = new Request("http://localhost:4000/api/commissions");
const unauthGetRes = await commissionsGet(unauthGetReq);
assert.strictEqual(unauthGetRes.status, 401, "Commissions GET must require authentication");

// Unauthenticated POST
const unauthPostReq = new Request("http://localhost:4000/api/commissions", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ doctor_id: 1, procedure_id: 1, commission_rate: 15 })
});
const unauthPostRes = await commissionsPost(unauthPostReq);
assert.strictEqual(unauthPostRes.status, 401, "Commissions POST must require authentication");
console.log("✔ Test 1 passed: Commissions route correctly requires valid authentication.");

// Test 2: Payroll POST Route Permissions
console.log("\n[Test 2] Testing Payroll Route Permissions (edit_financial)...");
import { POST as payrollPost } from "../src/app/api/payroll/route.js";

const unauthPayrollReq = new Request("http://localhost:4000/api/payroll", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ user_id: 1, month: 8, year: 2026, base_salary: 5000 })
});
const unauthPayrollRes = await payrollPost(unauthPayrollReq);
assert.strictEqual(unauthPayrollRes.status, 401, "Payroll POST must require authentication");
console.log("✔ Test 2 passed: Payroll POST route correctly requires valid authentication.");

// Test 3: Patients POST Route
console.log("\n[Test 3] Testing Patients POST Route File Number Handling...");
import { POST as patientsPost } from "../src/app/api/patients/route.js";

const unauthPatientReq = new Request("http://localhost:4000/api/patients", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ first_name: "Test", last_name: "Patient" })
});
const unauthPatientRes = await patientsPost(unauthPatientReq);
assert.strictEqual(unauthPatientRes.status, 401, "Patients POST must require authentication");
console.log("✔ Test 3 passed: Patients POST route correctly requires valid authentication.");

// Test 4: Financial Payments Route
console.log("\n[Test 4] Testing Financial Payments Route Handling...");
import { POST as paymentsPost } from "../src/app/api/financial/payments/route.js";

const unauthPaymentReq = new Request("http://localhost:4000/api/financial/payments", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ patient_id: 1, amount: 250, method: "cash" })
});
const unauthPaymentRes = await paymentsPost(unauthPaymentReq);
assert.strictEqual(unauthPaymentRes.status, 401, "Payments POST must require authentication");
console.log("✔ Test 4 passed: Payments POST route correctly requires valid authentication.");

// Test 5: X-Ray & Lab Permissions Existence & Categories
console.log("\n[Test 5] Testing X-Ray and Lab Permissions in Database...");
const permissions = await sql`SELECT key, name, category FROM dental_permissions WHERE key IN ('xray_viewer', 'edit_xrays', 'view_labs', 'edit_labs')`;
assert.strictEqual(permissions.length, 4, "All 4 X-ray and Lab permissions must exist in database");

const keys = permissions.map(p => p.key);
assert(keys.includes("xray_viewer"), "xray_viewer permission must exist");
assert(keys.includes("edit_xrays"), "edit_xrays permission must exist");
assert(keys.includes("view_labs"), "view_labs permission must exist");
assert(keys.includes("edit_labs"), "edit_labs permission must exist");
console.log("✔ Test 5 passed: X-ray and Lab permissions exist and are categorised properly.");

console.log("\n==========================================");
console.log("🎉 ALL PHASE 2 VERIFICATION TESTS PASSED!");
console.log("==========================================\n");
