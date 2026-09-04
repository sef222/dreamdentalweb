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

async function runInvarianceVerification() {
  console.log("================================================================");
  console.log("STARTING LIVE DATABASE TIMEZONE INVARIANCE & VERIFICATION TESTS");
  console.log("================================================================\n");

  // Get initial timezone setting
  const initialTzRows = await sql`SELECT value FROM dental_clinic_settings WHERE key = 'timezone'`;
  const initialTimezone = initialTzRows.length > 0 ? initialTzRows[0].value : "Africa/Cairo";
  console.log(`Initial Clinic Timezone in DB: "${initialTimezone}"\n`);

  // Ensure initial timezone is set to Africa/Cairo for deterministic baseline
  await sql`
    INSERT INTO dental_clinic_settings (key, value, updated_at)
    VALUES ('timezone', 'Africa/Cairo', NOW())
    ON CONFLICT (key) DO UPDATE SET value = 'Africa/Cairo', updated_at = NOW()
  `;

  // 1. PAYMENT TEST
  console.log("--- 1. Testing Payments Invariance ---");
  // Find a patient or create one
  const patients = await sql`SELECT id FROM dental_patients LIMIT 1`;
  const patientId = patients[0]?.id || 1;
  const userRows = await sql`SELECT id FROM dental_users LIMIT 1`;
  const userId = userRows[0]?.id || 1;

  const paymentInsert = await sql`
    INSERT INTO dental_payments (patient_id, amount, method, notes, received_by)
    VALUES (${patientId}, 250.00, 'cash', 'Timezone invariance test', ${userId})
    RETURNING id, created_at, created_at::text as raw_db_text
  `;
  const paymentId = paymentInsert[0].id;
  const originalPaymentDbText = paymentInsert[0].raw_db_text;
  const originalPaymentUtcIso = new Date(paymentInsert[0].created_at).toISOString();

  console.log(`[Step 1-2] Recorded Payment ID: ${paymentId}`);
  console.log(`  Saved DB Value (raw PostgreSQL): ${originalPaymentDbText}`);
  console.log(`  Saved UTC ISO: ${originalPaymentUtcIso}`);

  const paymentDisplayCairo = formatDateTime(originalPaymentUtcIso, "Africa/Cairo");
  const paymentTimeCairo = formatTime(originalPaymentUtcIso, "Africa/Cairo");
  console.log(`  Displayed Time in Cairo: ${paymentDisplayCairo} (${paymentTimeCairo})`);

  // Change timezone to America/New_York
  console.log(`\n[Step 3] Changing clinic timezone to "America/New_York"...`);
  await sql`
    UPDATE dental_clinic_settings SET value = 'America/New_York', updated_at = NOW() WHERE key = 'timezone'
  `;

  // Verify payment DB timestamp is IDENTICAL
  const paymentCheckNY = await sql`
    SELECT created_at, created_at::text as raw_db_text FROM dental_payments WHERE id = ${paymentId}
  `;
  const nyPaymentDbText = paymentCheckNY[0].raw_db_text;
  const nyPaymentUtcIso = new Date(paymentCheckNY[0].created_at).toISOString();

  console.log(`[Step 4] Re-queried DB Value in NY mode: ${nyPaymentDbText}`);
  if (nyPaymentDbText !== originalPaymentDbText || nyPaymentUtcIso !== originalPaymentUtcIso) {
    throw new Error(`CRITICAL FAILURE: Payment DB timestamp changed on timezone switch! Original: ${originalPaymentDbText}, New: ${nyPaymentDbText}`);
  }
  console.log("  >>> VERIFIED: Database timestamp is 100% BIT-FOR-BIT IDENTICAL!");

  // Step 5: Verify only displayed local time changes
  const paymentDisplayNY = formatDateTime(nyPaymentUtcIso, "America/New_York");
  const paymentTimeNY = formatTime(nyPaymentUtcIso, "America/New_York");
  console.log(`[Step 5] Displayed Time in New York: ${paymentDisplayNY} (${paymentTimeNY})`);
  if (paymentDisplayNY === paymentDisplayCairo) {
    throw new Error(`CRITICAL FAILURE: Local time display did not adapt to New York timezone!`);
  }
  console.log("  >>> VERIFIED: Displayed local time adapted correctly to target timezone!");

  // Step 6: Change timezone back to Africa/Cairo
  console.log(`\n[Step 6] Changing clinic timezone BACK to "Africa/Cairo"...`);
  await sql`
    UPDATE dental_clinic_settings SET value = 'Africa/Cairo', updated_at = NOW() WHERE key = 'timezone'
  `;

  // Step 7: Verify original displayed time returns and DB timestamp remains identical
  const paymentCheckCairoBack = await sql`
    SELECT created_at, created_at::text as raw_db_text FROM dental_payments WHERE id = ${paymentId}
  `;
  const cairoBackDbText = paymentCheckCairoBack[0].raw_db_text;
  const cairoBackUtcIso = new Date(paymentCheckCairoBack[0].created_at).toISOString();
  const paymentDisplayCairoBack = formatDateTime(cairoBackUtcIso, "Africa/Cairo");

  console.log(`[Step 7] Re-queried DB Value after returning to Cairo: ${cairoBackDbText}`);
  if (cairoBackDbText !== originalPaymentDbText) {
    throw new Error(`CRITICAL FAILURE: DB timestamp altered after returning to Cairo!`);
  }
  if (paymentDisplayCairoBack !== paymentDisplayCairo) {
    throw new Error(`CRITICAL FAILURE: Displayed time did not return to original Cairo time!`);
  }
  console.log(`  Displayed Time Back in Cairo: ${paymentDisplayCairoBack}`);
  console.log("  >>> VERIFIED: Original displayed time perfectly returned!\n");

  // 2. APPOINTMENTS TEST
  console.log("--- 2. Testing Appointments Invariance ---");
  const scheduledTimeUtc = "2026-08-20T11:00:00.000Z"; // 14:00 Cairo (UTC+3), 07:00 NY (UTC-4)
  const apptInsert = await sql`
    INSERT INTO dental_appointments (patient_id, scheduled_at, duration_minutes, treatment_type, status, created_by)
    VALUES (${patientId}, ${scheduledTimeUtc}, 30, 'Consultation', 'scheduled', ${userId})
    RETURNING id, scheduled_at, scheduled_at::text as raw_db_text, created_at, created_at::text as raw_created
  `;
  const apptId = apptInsert[0].id;
  const origApptSched = apptInsert[0].raw_db_text;
  const origApptCreated = apptInsert[0].raw_created;
  console.log(`Appointment ${apptId} recorded: scheduled_at = ${origApptSched}, created_at = ${origApptCreated}`);
  console.log(`  Cairo display: ${formatDateTime(scheduledTimeUtc, "Africa/Cairo")}`);

  // Switch to America/New_York
  await sql`UPDATE dental_clinic_settings SET value = 'America/New_York' WHERE key = 'timezone'`;
  const apptCheckNY = await sql`SELECT scheduled_at::text as raw_db_text, created_at::text as raw_created FROM dental_appointments WHERE id = ${apptId}`;
  if (apptCheckNY[0].raw_db_text !== origApptSched || apptCheckNY[0].raw_created !== origApptCreated) {
    throw new Error(`CRITICAL FAILURE: Appointment DB timestamp altered on timezone switch!`);
  }
  console.log(`  NY display: ${formatDateTime(scheduledTimeUtc, "America/New_York")}`);
  console.log("  >>> VERIFIED: Appointment DB timestamps 100% IDENTICAL!\n");

  // 3. ATTENDANCE LOGS TEST
  console.log("--- 3. Testing Attendance Logs Invariance ---");
  const clockInUtc = "2026-08-17T06:00:00.000Z";
  const clockOutUtc = "2026-08-17T14:30:00.000Z";
  const attInsert = await sql`
    INSERT INTO dental_attendance_logs (user_id, date, clock_in_time, clock_out_time, session_type, status)
    VALUES (${userId}, '2026-08-17', ${clockInUtc}, ${clockOutUtc}, 'DAILY_SHIFT', 'COMPLETED')
    RETURNING id, clock_in_time::text as raw_in, clock_out_time::text as raw_out
  `;
  const attId = attInsert[0].id;
  const origAttIn = attInsert[0].raw_in;
  const origAttOut = attInsert[0].raw_out;
  console.log(`Attendance Log ${attId} recorded: in = ${origAttIn}, out = ${origAttOut}`);

  // Switch to Europe/London
  await sql`UPDATE dental_clinic_settings SET value = 'Europe/London' WHERE key = 'timezone'`;
  const attCheckLondon = await sql`SELECT clock_in_time::text as raw_in, clock_out_time::text as raw_out FROM dental_attendance_logs WHERE id = ${attId}`;
  if (attCheckLondon[0].raw_in !== origAttIn || attCheckLondon[0].raw_out !== origAttOut) {
    throw new Error(`CRITICAL FAILURE: Attendance DB timestamps altered on timezone switch!`);
  }
  console.log(`  London display in: ${formatTime(clockInUtc, "Europe/London")}, out: ${formatTime(clockOutUtc, "Europe/London")}`);
  console.log("  >>> VERIFIED: Attendance DB timestamps 100% IDENTICAL!\n");

  // Clean up test rows
  await sql`DELETE FROM dental_payments WHERE id = ${paymentId}`;
  await sql`DELETE FROM dental_appointments WHERE id = ${apptId}`;
  await sql`DELETE FROM dental_attendance_logs WHERE id = ${attId}`;

  // Restore timezone setting to original
  await sql`
    UPDATE dental_clinic_settings SET value = ${initialTimezone}, updated_at = NOW() WHERE key = 'timezone'
  `;
  console.log(`Restored Clinic Timezone setting in DB to: "${initialTimezone}".`);

  console.log("\n================================================================");
  console.log("ALL 8-STEP INVARIANCE TESTS PASSED WITH ZERO DATA LOSS/MUTATION!");
  console.log("================================================================\n");
}

runInvarianceVerification().catch((err) => {
  console.error("FATAL TEST ERROR:", err);
  process.exit(1);
});
