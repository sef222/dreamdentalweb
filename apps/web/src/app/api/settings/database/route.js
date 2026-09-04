import { neon } from "@neondatabase/serverless";
import fs from "node:fs";
import path from "node:path";
import sql, { maskDatabaseUrl, setDatabaseUrl } from "../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../utils/auth-helper.js";

function splitStatements(rawSql) {
  return rawSql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "settings_access");
  if (denied) return denied;

  return Response.json({ databaseUrl: maskDatabaseUrl() });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "settings_access");
  if (denied) return denied;

  const { databaseUrl } = await request.json();
  if (!databaseUrl || !databaseUrl.startsWith("postgres")) {
    return Response.json(
      { error: "A valid PostgreSQL connection string is required" },
      { status: 400 },
    );
  }

  const testSql = neon(databaseUrl.trim());
  await testSql`SELECT 1 as ok`;

  await logAudit(
    user.id,
    "UPDATE_DATABASE_URL",
    "settings",
    0,
    null,
    { databaseUrl: maskDatabaseUrl(databaseUrl) },
    request,
  );

  const schemaPath = path.resolve(process.cwd(), "db", "schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");
  for (const statement of splitStatements(schema)) {
    await testSql(statement);
  }

  setDatabaseUrl(databaseUrl.trim());
  
  try {
    const envPath = path.resolve(process.cwd(), ".env.local");
    let envContent = "";
    if (fs.existsSync(envPath)) {
      envContent = fs.readFileSync(envPath, "utf8");
    }
    
    // Replace or append DATABASE_URL
    if (envContent.includes("DATABASE_URL=")) {
      envContent = envContent.replace(/DATABASE_URL=.*/g, `DATABASE_URL="${databaseUrl.trim()}"`);
    } else {
      envContent += `\nDATABASE_URL="${databaseUrl.trim()}"\n`;
    }
    
    fs.writeFileSync(envPath, envContent.trim() + "\n");
  } catch(e) {
    console.error("Failed to write to .env.local:", e);
  }

  return Response.json({
    success: true,
    databaseUrl: maskDatabaseUrl(databaseUrl),
    note: "Database connection updated and saved to .env.local.",
  });
}
