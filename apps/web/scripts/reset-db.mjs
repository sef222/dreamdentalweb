import { readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { execSync } from "node:child_process";

const root = process.cwd();

function getDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  try {
    const configPath = join(root, "data", "database.json");
    const json = JSON.parse(readFileSync(configPath, "utf8"));
    if (json.databaseUrl) return json.databaseUrl;
  } catch {}
  try {
    const envPath = join(root, ".env");
    const envContent = readFileSync(envPath, "utf8");
    for (const line of envContent.split(/\r?\n/)) {
      if (line.startsWith("DATABASE_URL=")) {
        return line.split("=").slice(1).join("=").replace(/^["']|["']$/g, "");
      }
    }
  } catch {}
  return null;
}

const dbUrl = getDatabaseUrl();
if (!dbUrl) {
  console.error("❌ No DATABASE_URL found!");
  process.exit(1);
}

process.env.DATABASE_URL = dbUrl;
const sql = neon(dbUrl);

async function resetAndSeed() {
  console.log("🔥 1. Dropping existing schema & tables...");
  await sql`DROP SCHEMA public CASCADE;`;
  await sql`CREATE SCHEMA public;`;
  await sql`GRANT ALL ON SCHEMA public TO public;`;
  console.log("   ✓ Database completely wiped clean.");

  console.log("\n🏗️  2. Initializing database schema (schema.sql)...");
  execSync("node scripts/init-db.mjs", { stdio: "inherit", cwd: root });

  console.log("\n🌱 3. Seeding demo template data (seed-demo.mjs)...");
  execSync("node scripts/seed-demo.mjs", { stdio: "inherit", cwd: root });

  console.log("\n🔐 4. Seeding permissions & role mappings (seed-permissions.mjs)...");
  execSync("node scripts/seed-permissions.mjs", { stdio: "inherit", cwd: root });

  console.log("\n📦 5. Seeding procedure templates & inventory (seed-templates-inventory.mjs)...");
  execSync("node scripts/seed-templates-inventory.mjs", { stdio: "inherit", cwd: root });

  console.log("\n✨ DATABASE RESET AND TEMPLATE RE-SEED COMPLETED SUCCESSFULLY! ✨");
}

resetAndSeed().catch((err) => {
  console.error("❌ Error during database reset:", err);
  process.exit(1);
});
