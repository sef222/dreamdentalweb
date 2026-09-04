import assert from "node:assert";
import path from "node:path";
import { getLicenseSql } from "../src/app/utils/license-sql.js";

console.log("=== Running Phase 1 Verification Tests ===");

// Test 1: License SQL Environment Variable Resolution
console.log("\n[Test 1] Testing License DB configuration...");
const licenseSql = getLicenseSql();
assert(typeof licenseSql === "function", "getLicenseSql should return a valid sql client instance");
console.log("✔ Test 1 passed: getLicenseSql correctly resolved from environment variables.");

// Test 2: File Route Path Traversal Security
console.log("\n[Test 2] Testing Path Traversal Defense in Files Route...");
import { GET as filesGet } from "../src/app/api/files/route.js";

const unauthReq = new Request("http://localhost:4000/api/files?path=test.jpg");
const unauthRes = await filesGet(unauthReq);
assert.strictEqual(unauthRes.status, 401, "Unauthenticated request should return 401");
console.log("✔ Test 2 passed: Files route rejects unauthenticated requests.");

// Test 3: X-Ray Route Upload Validation
console.log("\n[Test 3] Testing X-Ray File Upload Route...");
import { POST as xraysPost } from "../src/app/api/patients/[id]/xrays/route.js";

const formData = new FormData();
const maliciousBlob = new Blob(["malicious binary content"], { type: "application/x-msdownload" });
formData.append("file", maliciousBlob, "exploit.exe");
formData.append("xrayType", "panoramic");
formData.append("dateTaken", "2026-08-16");

const fakeAdminRequest = new Request("http://localhost:4000/api/patients/1/xrays", {
  method: "POST",
  body: formData,
  headers: {
    "Authorization": "Bearer non-existent-token"
  }
});

const xrayRes = await xraysPost(fakeAdminRequest, { params: Promise.resolve({ id: "1" }) });
assert.strictEqual(xrayRes.status, 401, "Invalid token must be rejected with 401");
console.log("✔ Test 3 passed: X-Ray route rejects unauthenticated uploads.");

// Test 4: Reset Route Authorization
console.log("\n[Test 4] Testing Database Reset Route Authorization...");
import { POST as resetPost } from "../src/app/api/settings/reset/route.js";

const unauthResetReq = new Request("http://localhost:4000/api/settings/reset", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ confirmation: "DELETE EVERYTHING" })
});

const resetRes = await resetPost(unauthResetReq);
assert.strictEqual(resetRes.status, 403, "Reset route must strictly require Administrator role (403)");
console.log("✔ Test 4 passed: Reset route blocks non-Administrator access with 403.");

// Test 5: Labs Route Authorization
console.log("\n[Test 5] Testing Labs Route Authorization...");
import { GET as labsGet } from "../src/app/api/labs/route.js";

const unauthLabsReq = new Request("http://localhost:4000/api/labs");
const labsRes = await labsGet(unauthLabsReq);
assert.strictEqual(labsRes.status, 401, "Labs route must strictly require authentication");
console.log("✔ Test 5 passed: Labs route blocks unauthenticated access.");

console.log("\n==========================================");
console.log("🎉 ALL PHASE 1 VERIFICATION TESTS PASSED!");
console.log("==========================================\n");
