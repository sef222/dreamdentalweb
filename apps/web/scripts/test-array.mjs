import { neon } from "@neondatabase/serverless";
const sql = neon("postgresql://neondb_owner:npg_t8oNZgz3xFPd@ep-long-bird-abnrhyrg.eu-west-2.aws.neon.tech/neondb?sslmode=require");

async function run() {
  // Verify permissions exist and are assigned correctly
  const perms = await sql`SELECT id, key, name, category FROM dental_permissions ORDER BY category, name`;
  console.log(`\n${perms.length} Permissions:`);
  perms.forEach(p => console.log(`  [${p.category}] ${p.name} (${p.key})`));

  const rolePerms = await sql`
    SELECT r.name as role, p.name as permission 
    FROM dental_role_permissions rp
    JOIN dental_roles r ON r.id = rp.role_id
    JOIN dental_permissions p ON p.id = rp.permission_id
    ORDER BY r.name, p.category, p.name
  `;
  console.log(`\nRole Permissions (${rolePerms.length} total):`);
  let lastRole = "";
  for (const rp of rolePerms) {
    if (rp.role !== lastRole) { console.log(`\n  ${rp.role}:`); lastRole = rp.role; }
    console.log(`    - ${rp.permission}`);
  }
}
run().catch(console.error);
