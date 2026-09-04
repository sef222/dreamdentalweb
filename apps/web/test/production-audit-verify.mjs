import assert from "node:assert";
import sql from "../src/app/api/utils/sql.js";
import { getLicenseSql } from "../src/app/utils/license-sql.js";
import { getMachineId } from "../src/app/utils/machine-id.js";
import {
  writeLicenseVerificationCache,
  readLicenseVerificationCache,
  clearLicenseVerificationCache,
} from "../src/app/utils/license-file.js";
import { GET as validateGet } from "../src/app/api/license/validate/route.js";
import { GET as reportsGet } from "../src/app/api/reports/route.js";
import { GET as filesGet } from "../src/app/api/files/route.js";
import { POST as loginPost } from "../src/app/api/auth/login/route.js";

console.log("=== Running Comprehensive Production Audit Verification ===");

// -------------------------------------------------------------
// Test 1: License Offline Cache Object Signature & Grace Period
// -------------------------------------------------------------
console.log("\n[Test 1] Testing License Verification Cache & Validate Route...");
const machineId = getMachineId() || "TEST-MACHINE-GUID-1234";
const testCode = "DREAM-ABCD-1234-EFGH";
const testClinic = "Dream Dental Audit Clinic";

// Write cache using object signature
writeLicenseVerificationCache({
  code: testCode,
  machineId,
  clinicName: testClinic,
  verifiedAt: Date.now(),
});

const cache = readLicenseVerificationCache(testCode, machineId);
assert(cache !== null, "Cache must be successfully read and verified");
assert.strictEqual(cache.code, testCode, "Cache code must match");
assert.strictEqual(cache.clinicName, testClinic, "Cache clinicName must match");
assert.strictEqual(cache.expired, false, "Cache must not be expired");

const validateRes = await validateGet();
const validateData = await validateRes.json();
assert(typeof validateData === "object", "Validate route must return JSON");
console.log("✔ Test 1 passed: License offline verification cache correctly formatted & read.");

// -------------------------------------------------------------
// Test 2: File Route RBAC Permission Enforcement
// -------------------------------------------------------------
console.log("\n[Test 2] Testing File & Radiograph RBAC Enforcement...");
const unauthFileReq = new Request("http://localhost:4000/api/files?path=test.jpg");
const unauthFileRes = await filesGet(unauthFileReq);
assert.strictEqual(unauthFileRes.status, 401, "Unauthenticated file request must return 401");
console.log("✔ Test 2 passed: File routes strictly enforce authorization.");

// -------------------------------------------------------------
// Test 3: Dashboard Report Financial Redaction & Permission Awareness
// -------------------------------------------------------------
console.log("\n[Test 3] Testing Dashboard Financial Data Redaction & RBAC...");
// 3a. Test unauthenticated request
const unauthReportReq = new Request("http://localhost:4000/api/reports?type=dashboard");
const unauthReportRes = await reportsGet(unauthReportReq);
assert.strictEqual(unauthReportRes.status, 401, "Unauthenticated report request must return 401");

// 3b. Test authenticated non-financial user (e.g. receptionist role)
// Create a temporary receptionist session
const users = await sql`
  SELECT u.id, u.email, r.name as role_name 
  FROM dental_users u 
  JOIN dental_roles r ON u.role_id = r.id 
  WHERE r.name != 'Administrator' AND u.is_active = true 
  LIMIT 1
`;

if (users.length) {
  const testUser = users[0];
  const testToken = "test-receptionist-token-audit-" + Date.now();
  await sql`
    INSERT INTO dental_sessions (user_id, token, expires_at, ip_address, user_agent)
    VALUES (${testUser.id}, ${testToken}, NOW() + INTERVAL '1 hour', '127.0.0.1', 'TestRunner')
  `;

  try {
    const receptionistReq = new Request("http://localhost:4000/api/reports?type=dashboard", {
      headers: { Authorization: `Bearer ${testToken}` }
    });
    const receptionistRes = await reportsGet(receptionistReq);
    assert.strictEqual(receptionistRes.status, 200, "Receptionist dashboard request should succeed with 200");
    const receptionistData = await receptionistRes.json();
    assert.strictEqual(receptionistData.can_view_financial, false, "Receptionist must have can_view_financial=false");
    assert.strictEqual(receptionistData.stats.revenue.total, 0, "Confidential total revenue must be redacted (0)");
    assert.strictEqual(receptionistData.stats.revenue.today, 0, "Confidential today revenue must be redacted (0)");
    assert.strictEqual(receptionistData.monthly_revenue.length, 0, "Monthly revenue history must be redacted");
  } finally {
    await sql`DELETE FROM dental_sessions WHERE token = ${testToken}`;
  }
}

// 3c. Test authenticated Administrator
const adminUsers = await sql`
  SELECT u.id, u.email, r.name as role_name 
  FROM dental_users u 
  JOIN dental_roles r ON u.role_id = r.id 
  WHERE r.name = 'Administrator' AND u.is_active = true 
  LIMIT 1
`;

if (adminUsers.length) {
  const adminUser = adminUsers[0];
  const adminToken = "test-admin-token-audit-" + Date.now();
  await sql`
    INSERT INTO dental_sessions (user_id, token, expires_at, ip_address, user_agent)
    VALUES (${adminUser.id}, ${adminToken}, NOW() + INTERVAL '1 hour', '127.0.0.1', 'TestRunner')
  `;

  try {
    const adminReq = new Request("http://localhost:4000/api/reports?type=dashboard", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const adminRes = await reportsGet(adminReq);
    assert.strictEqual(adminRes.status, 200, "Admin dashboard request should succeed with 200");
    const adminData = await adminRes.json();
    assert.strictEqual(adminData.can_view_financial, true, "Admin must have can_view_financial=true");
    assert(typeof adminData.stats.revenue.today === "number", "Admin must receive numeric revenue today");
  } finally {
    await sql`DELETE FROM dental_sessions WHERE token = ${adminToken}`;
  }
}
console.log("✔ Test 3 passed: Dashboard financial reporting correctly protects revenue data based on permissions.");

// -------------------------------------------------------------
// Test 4: Login Rate Limiting Defense
// -------------------------------------------------------------
console.log("\n[Test 4] Testing Login Rate Limiting...");
const fakeLoginReq = () => new Request("http://localhost:4000/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-forwarded-for": "192.168.1.99" },
  body: JSON.stringify({ email: "attacker@fake.com", password: "wrongpassword" })
});

let rateLimited = false;
for (let i = 0; i < 7; i++) {
  const res = await loginPost(fakeLoginReq());
  if (res.status === 429) {
    rateLimited = true;
    break;
  }
}
assert(rateLimited, "Login endpoint must rate limit after consecutive failures (429)");
console.log("✔ Test 4 passed: Login rate limiter active and blocking brute force attacks.");

console.log("\n=======================================================");
console.log("🎉 ALL PRODUCTION AUDIT REMEDIATION TESTS PASSED!");
console.log("=======================================================\n");
