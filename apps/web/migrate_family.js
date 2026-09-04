import sql from "./src/app/api/utils/sql.js";

async function run() {
  console.log("Running migration...");
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS dental_families (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        primary_contact_id INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    
    await sql`
      ALTER TABLE dental_patients ADD COLUMN IF NOT EXISTS family_id INTEGER REFERENCES dental_families(id) ON DELETE SET NULL
    `;
    
    await sql`
      ALTER TABLE dental_families 
      DROP CONSTRAINT IF EXISTS fk_primary_contact;
    `;

    await sql`
      ALTER TABLE dental_families 
      ADD CONSTRAINT fk_primary_contact FOREIGN KEY (primary_contact_id) REFERENCES dental_patients(id) ON DELETE SET NULL
    `;

    console.log("Migration successful!");
  } catch (err) {
    console.error("Migration failed:", err);
  } finally {
    process.exit(0);
  }
}

run();
