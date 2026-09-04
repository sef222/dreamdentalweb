import sql from './apps/web/src/app/api/utils/sql.js';

async function checkUsers() {
  try {
    const users = await sql`
      SELECT u.id, u.email, u.first_name, u.last_name, u.is_active, r.name as role_name
      FROM dental_users u
      LEFT JOIN dental_roles r ON u.role_id = r.id
    `;
    console.log("Users:", users);
    
    // Check if the dental_sessions table allows insertion
    console.log("Checking dental_sessions constraints...");
    const constraints = await sql`
      SELECT conname, contype, pg_get_constraintdef(c.oid)
      FROM pg_constraint c
      JOIN pg_namespace n ON n.oid = c.connamespace
      WHERE conrelid::regclass::text = 'dental_sessions';
    `;
    console.log("Constraints on dental_sessions:", constraints);
  } catch (e) {
    console.error("Error:", e);
  }
  process.exit(0);
}

checkUsers();
