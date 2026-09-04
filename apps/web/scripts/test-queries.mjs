import { neon } from "@neondatabase/serverless";
const sql = neon("postgresql://neondb_owner:npg_t8oNZgz3xFPd@ep-long-bird-abnrhyrg.eu-west-2.aws.neon.tech/neondb?sslmode=require");
const id = 1;
try {
  await sql`SELECT * FROM dental_patient_phones WHERE patient_id = ${id}`;
  await sql`SELECT * FROM dental_patient_addresses WHERE patient_id = ${id}`;
  await sql`SELECT * FROM dental_medical_history WHERE patient_id = ${id}`;
  await sql`SELECT * FROM dental_dental_history WHERE patient_id = ${id}`;
  await sql`SELECT * FROM dental_emergency_contacts WHERE patient_id = ${id}`;
  await sql`SELECT * FROM dental_insurance WHERE patient_id = ${id}`;
  await sql`SELECT pt.*, u.first_name || ' ' || u.last_name as performed_by_name FROM dental_patient_timeline pt LEFT JOIN dental_users u ON pt.performed_by = u.id WHERE patient_id = ${id} ORDER BY event_date DESC LIMIT 50`;
  await sql`SELECT * FROM dental_families WHERE id = 1`;
  console.log("All queries ok");
} catch(e) {
  console.error("Query failed:", e.message);
}
