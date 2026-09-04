import { neon } from "@neondatabase/serverless";
const sql = neon("postgresql://neondb_owner:npg_t8oNZgz3xFPd@ep-long-bird-abnrhyrg.eu-west-2.aws.neon.tech/neondb?sslmode=require");

async function test() {
  const search = "m";
  const s = `%${search}%`;
  try {
    const patients = await sql`
        SELECT p.*
         FROM dental_patients p
         WHERE p.is_active = true AND (
           LOWER(p.first_name || ' ' || p.last_name) LIKE LOWER(${s})
           OR p.file_number LIKE ${s}
           OR p.national_id LIKE ${s}
           OR EXISTS (SELECT 1 FROM dental_patient_phones WHERE patient_id = p.id AND phone LIKE ${s})
         )
      `;
    console.log("Found:", patients.length);
  } catch(e) {
    console.error("SQL ERROR:", e);
  }
}
test();
