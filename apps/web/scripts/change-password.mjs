import { readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

const webRoot = join(process.cwd(), "..");

// Load DATABASE_URL from ../.env
const env = readFileSync(join(webRoot, ".env"), "utf8");

const databaseUrl = env
  .split(/\r?\n/)
  .find((line) => line.startsWith("DATABASE_URL="))
  ?.split("=")
  .slice(1)
  .join("=")
  .replace(/^["']|["']$/g, "");

if (!databaseUrl) {
  console.error("DATABASE_URL not found in web/.env");
  process.exit(1);
}

const sql = neon(databaseUrl);

// ===== CHANGE THESE =====
const EMAIL = "admin@dreamdental.com";
const NEW_PASSWORD = "12345678";
// ========================

const hash = await bcrypt.hash(NEW_PASSWORD, 10);

const result = await sql`
  UPDATE dental_users
  SET password_hash = ${hash}
  WHERE email = ${EMAIL}
  RETURNING id, email;
`;

if (result.length === 0) {
  console.log("No user found with email:", EMAIL);
} else {
  console.log("Password updated successfully.");
  console.log(result[0]);
}