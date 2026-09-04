import { neon } from "@neondatabase/serverless";
const sql = neon("postgresql://neondb_owner:npg_t8oNZgz3xFPd@ep-long-bird-abnrhyrg.eu-west-2.aws.neon.tech/neondb?sslmode=require");
async function run() {
  const c = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'dental_patients'`;
  console.log(c.map(x=>x.column_name).join(','));
}
run();
