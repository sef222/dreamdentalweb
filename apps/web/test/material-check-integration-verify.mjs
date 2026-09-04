import assert from "node:assert";
import sql from "../src/app/api/utils/sql.js";
import { POST as checkMaterialsPost } from "../src/app/api/appointments/check-materials/route.js";
import { GET as treatmentPlansGet, POST as treatmentPlansPost } from "../src/app/api/treatment-plans/route.js";
import { POST as appointmentsPost } from "../src/app/api/appointments/route.js";

console.log("=== Running Material Check & Appointment Integration Tests ===");

// 1. Setup Auth Session
let users = await sql`
  SELECT u.id 
  FROM dental_users u 
  JOIN dental_roles r ON u.role_id = r.id 
  WHERE u.is_active = true 
    AND (r.name = 'Administrator' OR r.name = 'admin')
  LIMIT 1
`;
if (!users.length) {
  users = await sql`
    SELECT u.id 
    FROM dental_users u
    JOIN dental_role_permissions rp ON u.role_id = rp.role_id
    JOIN dental_permissions p ON rp.permission_id = p.id
    WHERE u.is_active = true AND p.key = 'edit_treatment_plans'
    LIMIT 1
  `;
}
assert(users.length > 0, "An active user with treatment plan permissions must exist");
const testUserId = users[0].id;

const testToken = `test-mat-token-${Date.now()}`;
await sql`
  INSERT INTO dental_sessions (user_id, token, expires_at)
  VALUES (${testUserId}, ${testToken}, NOW() + INTERVAL '1 day')
`;

// Helper for authorized requests
function makeAuthRequest(url, body) {
  return new Request(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${testToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

// Helper for GET requests
function makeGetRequest(url) {
  return new Request(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${testToken}`,
    },
  });
}

// Find a test patient
const patients = await sql`SELECT id FROM dental_patients LIMIT 1`;
assert(patients.length > 0, "At least one patient must exist");
const testPatientId = patients[0].id;

try {
  // Setup test procedures and materials:
  // Procedure 7: "Composite Filling"
  // Procedure 37: "Composite Bonding"
  // Material 8: "Composite Resin A2 (4g)"
  const mat8 = await sql`SELECT * FROM dental_inventory_items WHERE id = 8`;
  assert(mat8.length > 0, "Inventory item 8 should exist");
  const initialStock = parseFloat(mat8[0].quantity);

  // Link Procedure 7 -> Material 8 (2 units used)
  await sql`DELETE FROM dental_procedure_template_materials WHERE template_id IN (7, 37) AND inventory_item_id = 8`;
  await sql`
    INSERT INTO dental_procedure_template_materials (template_id, inventory_item_id, quantity_used)
    VALUES (7, 8, 2.00)
  `;

  // Link Procedure 37 -> Material 8 (1 unit used)
  await sql`
    INSERT INTO dental_procedure_template_materials (template_id, inventory_item_id, quantity_used)
    VALUES (37, 8, 1.00)
  `;

  console.log("✔ Setup completed: Linked Material 8 to Procedure 7 (2 units) & Procedure 37 (1 unit)");

  // -------------------------------------------------------------
  // Test 1: Standalone Appointment Material Check - Sufficient Stock
  // -------------------------------------------------------------
  console.log("\n[Test 1] Testing standalone check with sufficient stock...");
  // 1 Composite Filling requires 2 units. initialStock is at least 18.
  const req1 = makeAuthRequest("http://localhost:4000/api/appointments/check-materials", {
    items: [{ template_id: 7, procedure_name: "Composite Filling", quantity: 1 }],
  });
  const res1 = await checkMaterialsPost(req1);
  assert.strictEqual(res1.status, 200, "Check materials should return 200");
  const data1 = await res1.json();
  assert.strictEqual(data1.has_shortages, false, "Should report no shortages when stock is sufficient");
  assert.strictEqual(data1.shortages.length, 0, "Shortages array should be empty");
  console.log("✔ Test 1 passed: Sufficient stock correctly identified without warning.");

  // -------------------------------------------------------------
  // Test 2: Standalone Appointment Material Check - Insufficient Stock
  // -------------------------------------------------------------
  console.log("\n[Test 2] Testing standalone check with insufficient stock (scaling with quantity)...");
  // 20 Composite Fillings require 20 * 2 = 40 units. initialStock is around 22.
  const req2 = makeAuthRequest("http://localhost:4000/api/appointments/check-materials", {
    items: [{ template_id: 7, procedure_name: "Composite Filling", quantity: 20 }],
  });
  const res2 = await checkMaterialsPost(req2);
  const data2 = await res2.json();
  assert.strictEqual(data2.has_shortages, true, "Should report shortages when stock is insufficient");
  assert.strictEqual(data2.shortages.length, 1, "Should have 1 shortage item");
  const shortage = data2.shortages[0];
  assert.strictEqual(shortage.material_id, 8, "Shortage should be for Material 8");
  assert.strictEqual(shortage.required_quantity, 40, "Required quantity should be 40 (2 units * 20)");
  assert.strictEqual(shortage.available_quantity, initialStock, "Available quantity must match live database stock");
  assert.strictEqual(shortage.shortage_amount, 40 - initialStock, "Shortage amount must be required - available");
  assert(shortage.procedures.includes("Composite Filling"), "Procedure attribution must list Composite Filling");
  console.log("✔ Test 2 passed: Insufficient stock accurately identified with scaling procedure quantity.");

  // -------------------------------------------------------------
  // Test 3: Multiple Procedures Sharing Same Material
  // -------------------------------------------------------------
  console.log("\n[Test 3] Testing multiple procedures sharing the same material...");
  // 10 Composite Fillings (10 * 2 = 20) + 10 Composite Bondings (10 * 1 = 10) = 30 units needed.
  const req3 = makeAuthRequest("http://localhost:4000/api/appointments/check-materials", {
    items: [
      { template_id: 7, procedure_name: "Composite Filling", quantity: 10 },
      { template_id: 37, procedure_name: "Composite Bonding", quantity: 10 },
    ],
  });
  const res3 = await checkMaterialsPost(req3);
  const data3 = await res3.json();
  assert.strictEqual(data3.has_shortages, true);
  assert.strictEqual(data3.shortages[0].required_quantity, 30, "Required should sum across both procedures (20 + 10 = 30)");
  assert(data3.shortages[0].procedures.includes("Composite Filling"), "Attribution includes procedure 7");
  assert(data3.shortages[0].procedures.includes("Composite Bonding"), "Attribution includes procedure 37");
  console.log("✔ Test 3 passed: Aggregated requirements across multiple procedures with attribution.");

  // -------------------------------------------------------------
  // Test 4: Treatment Plan Appointment Flow
  // -------------------------------------------------------------
  console.log("\n[Test 4] Testing treatment plan items and appointment creation...");
  // 1. Create a treatment plan
  const planReq = makeAuthRequest("http://localhost:4000/api/treatment-plans", {
    patient_id: testPatientId,
    title: "Test Plan with Filling",
    items: [
      { template_id: 7, procedure_name: "Composite Filling", cost: 100, quantity: 1 },
      { template_id: 37, procedure_name: "Composite Bonding", cost: 150, quantity: 1 },
    ],
  });
  const planRes = await treatmentPlansPost(planReq);
  assert.strictEqual(planRes.status, 201, "Plan creation should succeed");
  const planData = await planRes.json();
  const createdPlanId = planData.plan.id;

  // 2. Query GET /api/treatment-plans and check plan.items is returned
  const getPlansReq = makeGetRequest(`http://localhost:4000/api/treatment-plans?patient_id=${testPatientId}`);
  const getPlansRes = await treatmentPlansGet(getPlansReq);
  const getPlansData = await getPlansRes.json();
  const fetchedPlan = getPlansData.plans.find((p) => p.id === createdPlanId);
  assert(fetchedPlan, "Created plan should be in GET results");
  assert(Array.isArray(fetchedPlan.items), "plan.items must be an array");
  assert.strictEqual(fetchedPlan.items.length, 2, "plan.items should contain 2 procedures");
  console.log("✔ Test 4.1 passed: GET /api/treatment-plans returns populated plan.items.");

  // 3. Check materials using treatment_plan_id
  const planCheckReq = makeAuthRequest("http://localhost:4000/api/appointments/check-materials", {
    treatment_plan_id: createdPlanId,
  });
  const planCheckRes = await checkMaterialsPost(planCheckReq);
  const planCheckData = await planCheckRes.json();
  assert.strictEqual(planCheckRes.status, 200);
  // Total needed = (1 * 2) + (1 * 1) = 3 units.
  assert.strictEqual(planCheckData.has_shortages, false, "3 units is within initial stock");
  console.log("✔ Test 4.2 passed: Material check via treatment_plan_id resolves all plan procedures.");

  // 4. Create appointment from treatment plan via POST /api/appointments
  const apptReq = makeAuthRequest("http://localhost:4000/api/appointments", {
    patient_id: testPatientId,
    treatment_plan_id: createdPlanId,
    treatment_type: "Test Plan Appointment",
    scheduled_at: new Date(Date.now() + 86400000).toISOString(),
    duration_minutes: 60,
    items: fetchedPlan.items,
    template_ids: fetchedPlan.items.map((i) => `procedure:${i.template_id}`),
  });
  const apptRes = await appointmentsPost(apptReq);
  assert([200, 201].includes(apptRes.status), "Appointment creation should succeed with 200 or 201");
  const apptData = await apptRes.json();
  const createdApptId = apptData.appointment.id;

  // Check dental_appointment_procedures has exactly 2 records (no duplicates)
  const apptProcs = await sql`
    SELECT * FROM dental_appointment_procedures WHERE appointment_id = ${createdApptId}
  `;
  assert.strictEqual(apptProcs.length, 2, "Should have exactly 2 appointment procedure records without duplication");
  console.log("✔ Test 4.3 passed: Appointment created from treatment plan with exact procedure records (no duplicates).");

  // -------------------------------------------------------------
  // Test 5: Treatment Plan Created With First Scheduled Appointment
  // -------------------------------------------------------------
  console.log("\n[Test 5] Testing new treatment plan with scheduled first appointment...");
  const scheduledTime = new Date(Date.now() + 172800000).toISOString();
  const directPlanReq = makeAuthRequest("http://localhost:4000/api/treatment-plans", {
    patient_id: testPatientId,
    title: "Direct Scheduled Plan",
    scheduled_at: scheduledTime,
    duration_minutes: 45,
    items: [
      { template_id: 7, procedure_name: "Composite Filling", cost: 100, quantity: 1 },
    ],
  });
  const directPlanRes = await treatmentPlansPost(directPlanReq);
  assert.strictEqual(directPlanRes.status, 201);
  const directPlanData = await directPlanRes.json();
  assert(directPlanData.appointment, "First appointment should be created along with treatment plan");
  const firstApptId = directPlanData.appointment.id;

  const firstApptProcs = await sql`
    SELECT * FROM dental_appointment_procedures WHERE appointment_id = ${firstApptId}
  `;
  assert.strictEqual(firstApptProcs.length, 1, "Procedures must be linked to the first appointment in dental_appointment_procedures");
  assert.strictEqual(firstApptProcs[0].template_id, 7, "Procedure template_id must match 7");
  console.log("✔ Test 5 passed: Treatment plan with first scheduled appointment correctly links procedures.");

  // -------------------------------------------------------------
  // Test 6: Verify No Premature Inventory Deduction
  // -------------------------------------------------------------
  console.log("\n[Test 6] Verifying no premature inventory deduction on appointment creation...");
  const mat8After = await sql`SELECT quantity FROM dental_inventory_items WHERE id = 8`;
  assert.strictEqual(
    parseFloat(mat8After[0].quantity),
    initialStock,
    "Inventory quantity must NOT change upon appointment creation"
  );
  console.log("✔ Test 6 passed: Inventory quantity untouched on appointment creation.");

  // Clean up created appointments and plans
  await sql`DELETE FROM dental_appointments WHERE id IN (${createdApptId}, ${firstApptId})`;
  await sql`DELETE FROM dental_treatment_plans WHERE id IN (${createdPlanId}, ${directPlanData.plan.id})`;
  console.log("✔ Test cleanup completed successfully.");

} finally {
  // Clean up test session token and any lingering test records
  await sql`DELETE FROM dental_treatment_plans WHERE title IN ('Test Plan with Filling', 'Direct Scheduled Plan')`;
  await sql`DELETE FROM dental_sessions WHERE token = ${testToken}`;
}

console.log("\n============================================================");
console.log("🎉 ALL INTEGRATION TESTS PASSED SUCCESSFULLY!");
console.log("============================================================\n");
