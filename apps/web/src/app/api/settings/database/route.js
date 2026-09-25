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
  const cleanUrl = typeof databaseUrl === "string" ? databaseUrl.trim() : "";
  if (
    !cleanUrl ||
    !cleanUrl.startsWith("postgres") ||
    /[\r\n"]/.test(cleanUrl)
  ) {
    return Response.json(
      { error: "A valid PostgreSQL connection string is required" },
      { status: 400 },
    );
  }

  try {
    const testSql = neon(cleanUrl);
    await testSql`SELECT 1 as ok`;

    await logAudit(
      user.id,
      "UPDATE_DATABASE_URL",
      "settings",
      0,
      null,
      { databaseUrl: maskDatabaseUrl(cleanUrl) },
      request,
    );

    const schemaPath = path.resolve(process.cwd(), "db", "schema.sql");
    if (fs.existsSync(schemaPath)) {
      const schema = fs.readFileSync(schemaPath, "utf8");
      for (const statement of splitStatements(schema)) {
        await testSql(statement);
      }
    }

    setDatabaseUrl(cleanUrl);
  } catch (err) {
    return Response.json(
      { error: err?.message || "Failed to connect or initialize database schema" },
      { status: 400 },
    );
  }
  
  try {
    const updateEnvFile = (filePath) => {
      let envContent = "";
      if (fs.existsSync(filePath)) {
        envContent = fs.readFileSync(filePath, "utf8");
      }
      if (envContent.includes("DATABASE_URL=")) {
        envContent = envContent.replace(/DATABASE_URL=.*/g, `DATABASE_URL="${cleanUrl}"`);
      } else {
        envContent += `\nDATABASE_URL="${cleanUrl}"\n`;
      }
      fs.writeFileSync(filePath, envContent.trim() + "\n");
    };

    const envPath = path.resolve(process.cwd(), ".env");
    updateEnvFile(envPath);

    const envLocalPath = path.resolve(process.cwd(), ".env.local");
    if (fs.existsSync(envLocalPath)) {
      updateEnvFile(envLocalPath);
    }
  } catch(e) {
    console.error("Failed to write to .env:", e);
  }

  return Response.json({
    success: true,
    databaseUrl: maskDatabaseUrl(databaseUrl),
    note: "Database connection updated and saved to configuration.",
  });
}
