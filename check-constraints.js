import sql from './apps/web/src/app/api/utils/sql.js';

async function check() {
  try {
    const res = await sql`
      SELECT conname, contype, pg_get_constraintdef(c.oid)
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE conrelid::regclass::text = 'dental_sessions';
    `;
  } catch (e) {
    console.error(e);
  }
  process.exit(0);
}
check();
