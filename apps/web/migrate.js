import sql from './src/app/api/utils/sql.js';

async function migrate() {
  try {
    await sql`ALTER TABLE dental_procedure_templates ADD COLUMN IF NOT EXISTS tooth_selection_support TEXT NOT NULL DEFAULT 'none'`;
    console.log("Migration successful");
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}

migrate();
