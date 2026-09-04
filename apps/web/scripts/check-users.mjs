import { neon } from "@neondatabase/serverless";
const sql = neon("postgresql://neondb_owner:npg_t8oNZgz3xFPd@ep-long-bird-abnrhyrg.eu-west-2.aws.neon.tech/neondb?sslmode=require");
async function run() {
  const users = await sql`SELECT id, email, password_hash IS NOT NULL as has_hash FROM dental_users LIMIT 5`;
  console.log(users);
}
run();
