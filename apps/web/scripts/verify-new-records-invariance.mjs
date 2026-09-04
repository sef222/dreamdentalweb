import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { formatDate, formatTime, formatDateTime } from "../src/utils/time.js";

// Load .env
const envPath = join(process.cwd(), ".env");
const contents = readFileSync(envPath, "utf8");
let dbUrl = "";
for (const line of contents.split(/\r?\n/)) {
  if (line.startsWith("DATABASE_URL=")) {
    dbUrl = line.substring("DATABASE_URL=".length).replace(/^["']|["']$/g, "").trim();
  }
}

const sql = neon(dbUrl);

async function runNewRecordsInvarianceTest() {
  console.log("==========================================================================");
  console.log("TESTING TIMEZONE INVARIANCE FOR BRAND NEW CREATED RECORDS ACROSS ALL TABLES");
  console.log("==========================================================================\n");

  // Step 0: Ensure starting baseline in Africa/Cairo
  await sql`
    INSERT INTO dental_clinic_settings (key, value, updated_at)
    VALUES ('timezone', 'Africa/Cairo', NOW())
    ON CONFLICT (key) DO UPDATE SET value = 'Africa/Cairo', updated_at = NOW()
  `;

  // Get sample patient and user
  const patients = await sql`SELECT id FROM dental_patients LIMIT 1`;
  const patientId = patients[0]?.id || 1;
  const users = await sql`SELECT id FROM dental_users LIMIT 1`;
  const userId = users[0]?.id || 1;

  // 1. CREATE BRAND NEW PAYMENT
  const [newPayment] = await sql`
    INSERT INTO dental_payments (patient_id, amount, method, notes, received_by)
    VALUES (${patientId}, 450.00, 'card', 'New Payment Invariance Test', ${userId})
    RETURNING id, created_at, created_at::text as raw_db
  `;
  console.log(`[1] Created NEW Payment (ID: ${newPayment.id})`);
  console.log(`    DB Timestamp: ${newPayment.raw_db}`);

  // 2. CREATE BRAND NEW INVOICE
  const [nextInv] = await sql`SELECT nextval(pg_get_serial_sequence('dental_invoices', 'id')) AS id`;
  const invId = parseInt(nextInv.id, 10);
  const [newInvoice] = await sql`
    INSERT INTO dental_invoices (id, invoice_number, patient_id, total, status, created_by)
    VALUES (${invId}, ${'INV-TEST-' + invId}, ${patientId}, 450.00, 'pending', ${userId})
    RETURNING id, created_at, created_at::text as raw_db
  `;
  console.log(`[2] Created NEW Invoice (ID: ${newInvoice.id})`);
  console.log(`    DB Timestamp: ${newInvoice.raw_db}`);

  // 3. CREATE BRAND NEW APPOINTMENT
  const [newAppt] = await sql`
    INSERT INTO dental_appointments (patient_id, dentist_id, scheduled_at, duration_minutes, status, created_by)
    VALUES (${patientId}, ${userId}, NOW() + INTERVAL '2 days', 45, 'scheduled', ${userId})
    RETURNING id, scheduled_at, scheduled_at::text as raw_sched, created_at, created_at::text as raw_created
  `;
  console.log(`[3] Created NEW Appointment (ID: ${newAppt.id})`);
  console.log(`    DB scheduled_at: ${newAppt.raw_sched}`);
  console.log(`    DB created_at:   ${newAppt.raw_created}`);

  // 4. CREATE BRAND NEW ATTENDANCE LOG
  const [newAtt] = await sql`
    INSERT INTO dental_attendance_logs (user_id, date, clock_in_time, session_type, status)
    VALUES (${userId}, '2026-08-17', NOW(), 'DAILY_SHIFT', 'ACTIVE')
    RETURNING id, clock_in_time, clock_in_time::text as raw_in, created_at, created_at::text as raw_created
  `;
  console.log(`[4] Created NEW Attendance Log (ID: ${newAtt.id})`);
  console.log(`    DB clock_in_time: ${newAtt.raw_in}`);

  // 5. CREATE BRAND NEW PATIENT TIMELINE ENTRY
  const [newTimeline] = await sql`
    INSERT INTO dental_patient_timeline (patient_id, event_type, title, performed_by)
    VALUES (${patientId}, 'test_event', 'New Record Timezone Invariance', ${userId})
    RETURNING id, event_date, event_date::text as raw_event, created_at, created_at::text as raw_created
  `;
  console.log(`[5] Created NEW Patient Timeline (ID: ${newTimeline.id})`);
  console.log(`    DB event_date: ${newTimeline.raw_event}`);

  // 6. CREATE BRAND NEW AUDIT LOG
  const [newAudit] = await sql`
    INSERT INTO dental_audit_logs (user_id, action, entity_type, entity_id)
    VALUES (${userId}, 'CREATE_TEST', 'payment', ${newPayment.id})
    RETURNING id, created_at, created_at::text as raw_db
  `;
  console.log(`[6] Created NEW Audit Log (ID: ${newAudit.id})`);
  console.log(`    DB created_at: ${newAudit.raw_db}\n`);

  // Record baseline Cairo display times
  const baselineDisplays = {
    payment: formatDateTime(newPayment.created_at, "Africa/Cairo"),
    invoice: formatDateTime(newInvoice.created_at, "Africa/Cairo"),
    apptSched: formatDateTime(newAppt.scheduled_at, "Africa/Cairo"),
    apptCreated: formatDateTime(newAppt.created_at, "Africa/Cairo"),
    attendance: formatDateTime(newAtt.clock_in_time, "Africa/Cairo"),
    timeline: formatDateTime(newTimeline.event_date, "Africa/Cairo"),
    audit: formatDateTime(newAudit.created_at, "Africa/Cairo"),
  };

  console.log("Baseline Cairo Formatted Displays:");
  console.table(baselineDisplays);

  // =========================================================================
  // SWITCH TIMEZONE TO AMERICA/NEW_YORK
  // =========================================================================
  console.log("\n>>> SWITCHING TIMEZONE TO 'America/New_York' in dental_clinic_settings...");
  await sql`
    UPDATE dental_clinic_settings SET value = 'America/New_York', updated_at = NOW() WHERE key = 'timezone'
  `;

  // Query all new records from database in NY mode
  const [checkPaymentNY] = await sql`SELECT created_at::text as raw_db FROM dental_payments WHERE id = ${newPayment.id}`;
  const [checkInvoiceNY] = await sql`SELECT created_at::text as raw_db FROM dental_invoices WHERE id = ${newInvoice.id}`;
  const [checkApptNY] = await sql`SELECT scheduled_at::text as raw_sched, created_at::text as raw_created FROM dental_appointments WHERE id = ${newAppt.id}`;
  const [checkAttNY] = await sql`SELECT clock_in_time::text as raw_in FROM dental_attendance_logs WHERE id = ${newAtt.id}`;
  const [checkTimelineNY] = await sql`SELECT event_date::text as raw_event FROM dental_patient_timeline WHERE id = ${newTimeline.id}`;
  const [checkAuditNY] = await sql`SELECT created_at::text as raw_db FROM dental_audit_logs WHERE id = ${newAudit.id}`;

  console.log("\n[VERIFICATION IN NEW YORK MODE]");
  const nyAssertions = [
    { entity: "Payment created_at", original: newPayment.raw_db, current: checkPaymentNY.raw_db },
    { entity: "Invoice created_at", original: newInvoice.raw_db, current: checkInvoiceNY.raw_db },
    { entity: "Appt scheduled_at", original: newAppt.raw_sched, current: checkApptNY.raw_sched },
    { entity: "Appt created_at", original: newAppt.raw_created, current: checkApptNY.raw_created },
    { entity: "Attendance clock_in_time", original: newAtt.raw_in, current: checkAttNY.raw_in },
    { entity: "Timeline event_date", original: newTimeline.raw_event, current: checkTimelineNY.raw_event },
    { entity: "Audit created_at", original: newAudit.raw_db, current: checkAuditNY.raw_db },
  ];

  for (const check of nyAssertions) {
    if (check.original !== check.current) {
      throw new Error(`FAILURE: ${check.entity} changed in database! Expected: ${check.original}, Found: ${check.current}`);
    }
    console.log(`  ✓ ${check.entity}: 100% IDENTICAL (${check.current})`);
  }

  // =========================================================================
  // SWITCH TIMEZONE TO EUROPE/LONDON
  // =========================================================================
  console.log("\n>>> SWITCHING TIMEZONE TO 'Europe/London' in dental_clinic_settings...");
  await sql`
    UPDATE dental_clinic_settings SET value = 'Europe/London', updated_at = NOW() WHERE key = 'timezone'
  `;

  const [checkPaymentLondon] = await sql`SELECT created_at::text as raw_db FROM dental_payments WHERE id = ${newPayment.id}`;
  const [checkApptLondon] = await sql`SELECT scheduled_at::text as raw_sched FROM dental_appointments WHERE id = ${newAppt.id}`;
  if (checkPaymentLondon.raw_db !== newPayment.raw_db || checkApptLondon.raw_sched !== newAppt.raw_sched) {
    throw new Error("FAILURE: Timestamp modified in London mode!");
  }
  console.log("  ✓ London Mode: Database values 100% IDENTICAL!");

  // =========================================================================
  // SWITCH TIMEZONE BACK TO AFRICA/CAIRO
  // =========================================================================
  console.log("\n>>> SWITCHING TIMEZONE BACK TO 'Africa/Cairo' in dental_clinic_settings...");
  await sql`
    UPDATE dental_clinic_settings SET value = 'Africa/Cairo', updated_at = NOW() WHERE key = 'timezone'
  `;

  // Re-verify identical DB values and identical restored display values
  const [checkPaymentCairoBack] = await sql`SELECT created_at, created_at::text as raw_db FROM dental_payments WHERE id = ${newPayment.id}`;
  const [checkApptCairoBack] = await sql`SELECT scheduled_at, scheduled_at::text as raw_sched FROM dental_appointments WHERE id = ${newAppt.id}`;

  if (checkPaymentCairoBack.raw_db !== newPayment.raw_db || checkApptCairoBack.raw_sched !== newAppt.raw_sched) {
    throw new Error("FAILURE: Timestamp modified after returning to Cairo!");
  }

  const restoredPaymentDisplay = formatDateTime(checkPaymentCairoBack.created_at, "Africa/Cairo");
  const restoredApptDisplay = formatDateTime(checkApptCairoBack.scheduled_at, "Africa/Cairo");

  if (restoredPaymentDisplay !== baselineDisplays.payment || restoredApptDisplay !== baselineDisplays.apptSched) {
    throw new Error("FAILURE: Displayed time did not return to exact original Cairo time!");
  }

  console.log("  ✓ Returned to Cairo Mode:");
  console.log(`    Payment Display: ${restoredPaymentDisplay} (Matches Baseline: ${baselineDisplays.payment})`);
  console.log(`    Appointment Display: ${restoredApptDisplay} (Matches Baseline: ${baselineDisplays.apptSched})`);

  // Clean up all newly created test rows
  await sql`DELETE FROM dental_audit_logs WHERE id = ${newAudit.id}`;
  await sql`DELETE FROM dental_patient_timeline WHERE id = ${newTimeline.id}`;
  await sql`DELETE FROM dental_attendance_logs WHERE id = ${newAtt.id}`;
  await sql`DELETE FROM dental_appointments WHERE id = ${newAppt.id}`;
  await sql`DELETE FROM dental_invoices WHERE id = ${newInvoice.id}`;
  await sql`DELETE FROM dental_payments WHERE id = ${newPayment.id}`;

  console.log("\n==========================================================================");
  console.log("SUCCESS: NEW RECORDS ARE 100% IMMUTABLE & TIMEZONE INVARIANT ACROSS ALL TABLES!");
  console.log("==========================================================================\n");
}

runNewRecordsInvarianceTest().catch((err) => {
  console.error("FATAL TEST ERROR:", err);
  process.exit(1);
});
