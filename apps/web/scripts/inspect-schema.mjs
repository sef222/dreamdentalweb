import { neon } from "@neondatabase/serverless";
const sql = neon("postgresql://neondb_owner:npg_t8oNZgz3xFPd@ep-long-bird-abnrhyrg.eu-west-2.aws.neon.tech/neondb?sslmode=require");
for (const t of ["dental_treatment_plans","dental_inventory_items"]) {
  const cols = await sql`SELECT column_name FROM information_schema.columns WHERE table_name = ${t} ORDER BY ordinal_position`;
  console.log(`\n${t}:\n  ${cols.map(c=>c.column_name).join(", ")}`);
}
