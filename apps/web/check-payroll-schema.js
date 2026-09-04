import sql from './src/app/api/utils/sql.js';

(async () => {
  try {
    const tables = ['dental_attendance_logs', 'dental_payroll_sheets', 'dental_doctor_commissions', 'dental_users'];
    for (const table of tables) {
      const cols = await sql`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = ${table}
      `;
      console.log(`\n=== Table: ${table} ===`);
      console.log(cols.map(c => `${c.column_name} (${c.data_type})`).join(', '));
    }
  } catch (e) {
    console.error(e);
  }
  process.exit();
})();
