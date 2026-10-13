/**
 * Robust PostgreSQL SQL Statement Splitter
 * Accurately parses SQL text into individual executable statements,
 * respecting:
 *  - Single-quoted string literals with '' escapes
 *  - Standard $$ dollar-quoted blocks
 *  - Tagged dollar-quoted blocks ($tag$ ... $tag$)
 *  - Nested dollar-quoted blocks ($outer$ ... $inner$ ... $outer$)
 *  - Single-line comments (-- ...)
 *  - Multi-line / nested comments (/* ... * /)
 *  - Semicolons embedded inside strings, comments, or procedural blocks
 */
export function splitSqlStatements(sql) {
  const statements = [];
  let current = "";
  let i = 0;
  const len = sql.length;

  let inString = false;
  let dollarTag = null; // null or string like "" or "trg" or "outer"
  let inLineComment = false;
  let commentDepth = 0;

  while (i < len) {
    const ch = sql[i];
    const next = i + 1 < len ? sql[i + 1] : "";

    // 1. Line comment
    if (inLineComment) {
      current += ch;
      if (ch === "\n") {
        inLineComment = false;
      }
      i++;
      continue;
    }

    // 2. Block comment (supports nested comments in PostgreSQL)
    if (commentDepth > 0) {
      current += ch;
      if (ch === "/" && next === "*") {
        commentDepth++;
        current += next;
        i += 2;
        continue;
      } else if (ch === "*" && next === "/") {
        commentDepth--;
        current += next;
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    // 3. Single-quoted string literal
    if (inString) {
      current += ch;
      if (ch === "'") {
        if (next === "'") {
          // Escaped quote: ''
          current += next;
          i += 2;
          continue;
        } else {
          inString = false;
        }
      }
      i++;
      continue;
    }

    // 4. Dollar quote ($tag$ ... $tag$)
    if (dollarTag !== null) {
      current += ch;
      if (ch === "$") {
        const closingTag = `$${dollarTag}$`;
        if (sql.substring(i, i + closingTag.length) === closingTag) {
          current += sql.substring(i + 1, i + closingTag.length);
          i += closingTag.length;
          dollarTag = null;
          continue;
        }
      }
      i++;
      continue;
    }

    // 5. Normal context: check comment triggers
    if (ch === "-" && next === "-") {
      inLineComment = true;
      current += ch + next;
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      commentDepth = 1;
      current += ch + next;
      i += 2;
      continue;
    }

    // Single-quote string trigger
    if (ch === "'") {
      inString = true;
      current += ch;
      i++;
      continue;
    }

    // Dollar quote trigger: $[a-zA-Z0-9_]*$
    if (ch === "$") {
      const match = sql.substring(i).match(/^\$([a-zA-Z0-9_]*)\$/);
      if (match) {
        dollarTag = match[1];
        current += match[0];
        i += match[0].length;
        continue;
      }
    }

    // Statement terminating semicolon
    if (ch === ";") {
      const trimmed = current.trim();
      if (trimmed) {
        statements.push(trimmed);
      }
      current = "";
      i++;
      continue;
    }

    current += ch;
    i++;
  }

  const trimmed = current.trim();
  if (trimmed) {
    statements.push(trimmed);
  }

  return statements;
}
