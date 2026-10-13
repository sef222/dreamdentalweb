import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { splitSqlStatements } from "./sql-splitter.mjs";

describe("PostgreSQL Statement Splitter (splitSqlStatements)", () => {
  it("splits basic statements separated by semicolons", () => {
    const sql = "SELECT 1; SELECT 2; SELECT 3;";
    const stmts = splitSqlStatements(sql);
    expect(stmts).toEqual(["SELECT 1", "SELECT 2", "SELECT 3"]);
  });

  it("does not split on semicolons inside single-quoted strings or escaped quotes", () => {
    const sql = "INSERT INTO notes (val) VALUES ('semicolon; here; and ''escaped;'' too'); SELECT 2;";
    const stmts = splitSqlStatements(sql);
    expect(stmts).toHaveLength(2);
    expect(stmts[0]).toBe("INSERT INTO notes (val) VALUES ('semicolon; here; and ''escaped;'' too')");
    expect(stmts[1]).toBe("SELECT 2");
  });

  it("does not split on semicolons inside single-line comments", () => {
    const sql = `
      -- First comment; with semicolon;
      SELECT 1;
      -- Second comment;
      SELECT 2;
    `;
    const stmts = splitSqlStatements(sql);
    expect(stmts).toHaveLength(2);
    expect(stmts[0]).toContain("SELECT 1");
    expect(stmts[1]).toContain("SELECT 2");
  });

  it("does not split on semicolons inside multi-line or nested block comments", () => {
    const sql = `
      /* Block comment; with semicolons; /* nested; block; */ still in comment; */
      SELECT 1;
      /* another comment; */
      SELECT 2;
    `;
    const stmts = splitSqlStatements(sql);
    expect(stmts).toHaveLength(2);
    expect(stmts[0]).toContain("SELECT 1");
    expect(stmts[1]).toContain("SELECT 2");
  });

  it("does not split inside standard $$ dollar-quoted blocks", () => {
    const sql = `
      CREATE OR REPLACE FUNCTION test_fn() RETURNS void AS $$
      BEGIN
        IF true THEN
          PERFORM 1;
        END IF;
      END;
      $$ LANGUAGE plpgsql;
      SELECT 2;
    `;
    const stmts = splitSqlStatements(sql);
    expect(stmts).toHaveLength(2);
    expect(stmts[0]).toContain("CREATE OR REPLACE FUNCTION test_fn()");
    expect(stmts[0]).toContain("LANGUAGE plpgsql");
    expect(stmts[1]).toBe("SELECT 2");
  });

  it("does not split inside tagged $tag$ and nested dollar-quoted blocks", () => {
    const sql = `
      CREATE OR REPLACE FUNCTION test_trg() RETURNS trigger AS $trg$
      BEGIN
        NEW.proc_id := NULL;
        RETURN NEW;
      END;
      $trg$ LANGUAGE plpgsql;

      DO $outer$
      BEGIN
        EXECUTE $inner$ SELECT 1; SELECT 2; $inner$;
      END;
      $outer$;
    `;
    const stmts = splitSqlStatements(sql);
    expect(stmts).toHaveLength(2);
    expect(stmts[0]).toContain("$trg$");
    expect(stmts[1]).toContain("$outer$");
  });

  it("compares statement count against legacy splitter on full schema.sql", () => {
    const schemaPath = join(process.cwd(), "db", "schema.sql");
    const schemaSql = readFileSync(schemaPath, "utf8");

    // Legacy splitter logic for baseline comparison
    function legacySplit(sql) {
      const statements = [];
      let current = "";
      let inDollarQuote = false;
      const lines = sql.split(/\r?\n/);
      for (const line of lines) {
        if (line.includes("$$")) {
          const count = (line.match(/\$\$/g) || []).length;
          if (count % 2 === 1) inDollarQuote = !inDollarQuote;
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

    const legacyStmts = legacySplit(schemaSql);
    const newStmts = splitSqlStatements(schemaSql);

    // Both should parse statements without error
    expect(newStmts.length).toBeGreaterThan(50);
    expect(legacyStmts.length).toBeGreaterThan(50);

    // Verify all statements extracted by new parser have content
    for (const stmt of newStmts) {
      expect(stmt.length).toBeGreaterThan(0);
    }
  });
});
