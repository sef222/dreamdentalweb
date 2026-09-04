import sql from './src/app/api/utils/sql.js';

(async () => {
  try {
    console.log("Adding commissions_processed column to dental_invoices...");
    await sql`
      ALTER TABLE dental_invoices 
      ADD COLUMN IF NOT EXISTS commissions_processed BOOLEAN DEFAULT false
    `;
    console.log("Column added successfully.");
  } catch (e) {
    console.error("Migration failed:", e);
  }
  process.exit();
})();
