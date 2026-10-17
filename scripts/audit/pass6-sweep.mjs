import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as parser from '@babel/parser';
import _traverse from '@babel/traverse';

const traverse = _traverse.default || _traverse;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

function getAllSourceFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      files.push(...getAllSourceFiles(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const allFiles = getAllSourceFiles(path.join(webRoot, 'src'));

const findings = [];
const emptyCatches = [];
const todosAndFixmes = [];
const multiWriteNoTx = [];
const dynamicSqlConcat = [];
const nPlusOnePatterns = [];
const testsReimplementing = [];

for (const file of allFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');
  const isApi = relPath.includes('/src/app/api/');
  const isTest = relPath.includes('.test.') || relPath.includes('/test/');

  // 1. TODO and FIXME comments
  const lines = code.split('\n');
  lines.forEach((line, idx) => {
    if (/\b(TODO|FIXME)\b/i.test(line)) {
      todosAndFixmes.push({ file: relPath, line: idx + 1, comment: line.trim() });
      findings.push({
        id: `CODE-TODO-${path.basename(relPath)}-L${idx + 1}`,
        category: 'CODE_QUALITY',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:${idx + 1}`,
        description: `Unresolved comment: ${line.trim()}`,
        evidence: `Comment found at ${relPath}:${idx + 1}.`,
        fixSize: 'S',
      });
    }
  });

  // 2. Dynamic SQL string concatenation
  if (isApi) {
    lines.forEach((line, idx) => {
      // Check query += `...`
      if (/query\s*\+=\s*`[^`]*`/.test(line)) {
        // Check if string contains direct interpolation of non-parameter values
        if (/\$\{(?!idx\b)[a-zA-Z0-9_.]+\}/.test(line)) {
          dynamicSqlConcat.push({ file: relPath, line: idx + 1, lineCode: line.trim() });
          findings.push({
            id: `SEC-DYNAMIC-SQL-${path.basename(relPath)}-L${idx + 1}`,
            category: 'SECURITY',
            severity: 'HIGH',
            status: 'CONFIRMED',
            file: `${relPath}:${idx + 1}`,
            description: `Dynamic SQL concatenation with raw interpolation: ${line.trim()}`,
            evidence: `Raw interpolation in dynamic SQL string at ${relPath}:${idx + 1}.`,
            fixSize: 'S',
          });
        }
      }
    });
  }

  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: 'module',
      plugins: ['typescript', 'jsx'],
    });
  } catch (err) {
    continue;
  }

  // 3. AST checks: Empty catch blocks & N+1 queries & Multi-writes without transaction
  traverse(ast, {
    // Empty catch blocks
    CatchClause(astPath) {
      const body = astPath.node.body;
      if (!body.body || body.body.length === 0) {
        emptyCatches.push({ file: relPath, line: astPath.node.loc.start.line });
        findings.push({
          id: `ERR-EMPTY-CATCH-${path.basename(relPath)}-L${astPath.node.loc.start.line}`,
          category: 'ERROR_HANDLING',
          severity: 'LOW',
          status: 'CONFIRMED',
          file: `${relPath}:${astPath.node.loc.start.line}`,
          description: 'Empty catch block silently swallowing exceptions.',
          evidence: `Catch clause has no statements at ${relPath}:${astPath.node.loc.start.line}.`,
          fixSize: 'S',
        });
      }
    },

    // N+1 queries: TaggedTemplateExpression (sql`...`) inside ForStatement, ForOfStatement, ForInStatement, WhileStatement
    TaggedTemplateExpression(astPath) {
      if (isApi && astPath.node.tag.name === 'sql') {
        let parent = astPath.parentPath;
        let inLoop = false;
        while (parent) {
          if (
            parent.isForStatement() ||
            parent.isForOfStatement() ||
            parent.isForInStatement() ||
            parent.isWhileStatement()
          ) {
            inLoop = true;
            break;
          }
          parent = parent.parentPath;
        }
        if (inLoop) {
          nPlusOnePatterns.push({ file: relPath, line: astPath.node.loc.start.line });
          findings.push({
            id: `PERF-N-PLUS-ONE-${path.basename(relPath)}-L${astPath.node.loc.start.line}`,
            category: 'PERFORMANCE',
            severity: 'MEDIUM',
            status: 'CONFIRMED',
            file: `${relPath}:${astPath.node.loc.start.line}`,
            description: 'SQL query executed inside a loop (N+1 query pattern).',
            evidence: `Database query inside loop at ${relPath}:${astPath.node.loc.start.line}.`,
            fixSize: 'M',
          });
        }
      }
    },

    // Multi-writes without transaction in API handlers
    FunctionDeclaration(astPath) {
      if (isApi && ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(astPath.node.id?.name)) {
        checkFunctionWrites(astPath.node, relPath, code);
      }
    },
    FunctionExpression(astPath) {
      if (isApi && astPath.parent.type === 'VariableDeclarator' && ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(astPath.parent.id?.name)) {
        checkFunctionWrites(astPath.node, relPath, code);
      }
    },
  });

  // 4. Test files re-implementing production logic
  if (isTest) {
    if (code.includes('function calculate') || code.includes('function format') || code.includes('function sanitize')) {
      testsReimplementing.push({ file: relPath });
      findings.push({
        id: `TEST-REIMPLEMENTATION-${path.basename(relPath)}`,
        category: 'TESTING',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:1`,
        description: `Test file re-implements production business logic instead of importing from src.`,
        evidence: `Internal calculation/utility helper functions re-implemented in ${relPath}.`,
        fixSize: 'S',
      });
    }
  }
}

function checkFunctionWrites(funcNode, file, code) {
  let writeCount = 0;
  let hasTransaction = false;

  const traverseSub = (node) => {
    if (node.type === 'MemberExpression' && node.property?.name === 'transaction') {
      hasTransaction = true;
    }
    if (node.type === 'TaggedTemplateExpression' && node.tag?.name === 'sql') {
      const quasiStr = node.quasi.quasis.map(q => q.value.raw).join(' ');
      if (/\b(INSERT INTO|UPDATE|DELETE FROM)\b/i.test(quasiStr)) {
        writeCount++;
      }
    }
    for (const key in node) {
      if (node[key] && typeof node[key] === 'object') {
        if (Array.isArray(node[key])) {
          node[key].forEach(c => c && c.type && traverseSub(c));
        } else if (node[key].type) {
          traverseSub(node[key]);
        }
      }
    }
  };

  traverseSub(funcNode);

  if (writeCount > 1 && !hasTransaction) {
    const line = funcNode.loc ? funcNode.loc.start.line : 1;
    multiWriteNoTx.push({ file, line, writeCount });
    findings.push({
      id: `DATA-MULTI-WRITE-NO-TX-${path.basename(file)}-L${line}`,
      category: 'DATA_INTEGRITY',
      severity: 'HIGH',
      status: 'CONFIRMED',
      file: `${file}:${line}`,
      description: `Handler performs ${writeCount} separate database writes without a transaction. Failure after the first write leaves corrupted/orphaned state.`,
      evidence: `Multiple INSERT/UPDATE/DELETE queries found without sql.transaction() in ${file}:${line}.`,
      fixSize: 'M',
    });
  }
}

const output = {
  emptyCatches,
  todosAndFixmes,
  multiWriteNoTx,
  dynamicSqlConcat,
  nPlusOnePatterns,
  testsReimplementing,
  findings,
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/pass6-sweep-results.json'),
  JSON.stringify(output, null, 2)
);

console.log(`Pass 6 Sweep complete. Total findings: ${findings.length}`);
console.log(`Multi-writes without transaction: ${multiWriteNoTx.length}`);
console.log(`Dynamic SQL interpolations: ${dynamicSqlConcat.length}`);
console.log(`N+1 query patterns: ${nPlusOnePatterns.length}`);
console.log(`Empty catch blocks: ${emptyCatches.length}`);
console.log(`TODO/FIXME comments: ${todosAndFixmes.length}`);
console.log(`Test files re-implementing logic: ${testsReimplementing.length}`);
