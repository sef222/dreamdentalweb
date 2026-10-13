import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function loadEnv() {
  const envPath = join(root, ".env");
  try {
    const contents = readFileSync(envPath, "utf8");
    for (const line of contents.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^([^=]+)=(.*)$/);
      if (!match) continue;
      const [, key, rawValue] = match;
      if (process.env[key]) continue;
      process.env[key] = rawValue.replace(/^["']|["']$/g, "");
    }
  } catch {
    // A missing .env is fine; DATABASE_URL may already be set by the shell.
  }
}

function splitStatements(sql) {
  const statements = [];
  let current = "";
  let inDollarQuote = false;

  const lines = sql.split(/\r?\n/);
  for (const line of lines) {
    if (line.includes("$$")) {
      const count = (line.match(/\$\$/g) || []).length;
      if (count % 2 === 1) {
        inDollarQuote = !inDollarQuote;
      }
    }
    current += line + "\n";
    if (!inDollarQuote && /;\s*$/.test(line.trim())) {
      const stmt = current.trim().replace(/;$/, "");
      if (stmt) statements.push(stmt);
      current = "";
    }
  }
  if (current.trim()) {
    const stmt = current.trim().replace(/;$/, "");
    if (stmt) statements.push(stmt);
  }
  return statements;
}

loadEnv();

if (!process.env.DATABASE_URL) {
  console.error(
    "Missing DATABASE_URL. Add it to web/.env, then run this command again.",
  );
  process.exit(1);
}

const { neon } = await import("@neondatabase/serverless");
const sql = neon(process.env.DATABASE_URL);
console.log(join(root, "db", "schema.sql"));
const schema = readFileSync(join(root, "db", "schema.sql"), "utf8");
const statements = splitStatements(schema);

for (let i = 0; i < statements.length; i++) {
  const statement = statements[i];
  const label =
    statement.match(/^(CREATE|INSERT|ALTER|UPDATE|DROP)\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)?\s*(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)/i)?.[0] ||
    `statement ${i + 1}`;
  process.stdout.write(`Running ${label}... `);
  await sql(statement);
  process.stdout.write("done\n");
}

console.log("Database is ready.");
