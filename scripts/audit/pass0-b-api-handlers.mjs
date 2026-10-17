import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as parser from '@babel/parser';
import _traverse from '@babel/traverse';

const traverse = _traverse.default || _traverse;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');
const apiDir = path.join(webRoot, 'src/app/api');

function findRouteFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'utils' || entry.name === 'node_modules') continue;
      files.push(...findRouteFiles(fullPath));
    } else if (entry.name === 'route.js' || entry.name === 'route.ts') {
      files.push(fullPath);
    }
  }
  return files;
}

const routeFiles = findRouteFiles(apiDir);
const results = [];

const HTTP_METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE', 'PATCH']);

for (const file of routeFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');
  const routeSubdir = path.relative(apiDir, path.dirname(file)).replace(/\\/g, '/');
  
  // Format API endpoint path, replacing [param] with :param
  const endpointSegments = routeSubdir.split('/').map(seg => {
    if (seg.startsWith('[') && seg.endsWith(']')) {
      return `:${seg.slice(1, -1)}`;
    }
    return seg;
  });
  const endpointPath = `/api/${endpointSegments.join('/')}`;

  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: 'module',
      plugins: ['typescript', 'jsx'],
    });
  } catch (err) {
    console.error(`Error parsing ${relPath}:`, err.message);
    continue;
  }

  // Traverse AST to find local functions and exported functions GET, POST, PUT, DELETE, PATCH
  const exportedMethods = {};
  const localFunctions = {};

  traverse(ast, {
    FunctionDeclaration(astPath) {
      if (astPath.node.id?.name) {
        localFunctions[astPath.node.id.name] = astPath.node;
      }
    },
    ExportNamedDeclaration(astPath) {
      const decl = astPath.node.declaration;
      if (!decl) {
        // e.g. export { GET, POST }
        if (astPath.node.specifiers) {
          for (const spec of astPath.node.specifiers) {
            const name = spec.exported.name;
            if (HTTP_METHODS.has(name)) {
              exportedMethods[name] = {
                loc: spec.loc,
                node: localFunctions[spec.local?.name || name] || null,
              };
            }
          }
        }
        return;
      }

      if (decl.type === 'FunctionDeclaration' && decl.id && HTTP_METHODS.has(decl.id.name)) {
        exportedMethods[decl.id.name] = {
          loc: decl.loc,
          node: decl,
        };
      } else if (decl.type === 'VariableDeclaration') {
        for (const vDecl of decl.declarations) {
          if (vDecl.id && HTTP_METHODS.has(vDecl.id.name)) {
            const initNode =
              vDecl.init?.type === 'Identifier' && localFunctions[vDecl.init.name]
                ? localFunctions[vDecl.init.name]
                : vDecl.init;
            exportedMethods[vDecl.id.name] = {
              loc: vDecl.loc,
              node: initNode,
            };
          }
        }
      }
    }
  });

  // For each exported method, inspect auth, permissions, and SQL queries
  for (const [method, info] of Object.entries(exportedMethods)) {
    let authCalls = [];
    let permissionChecks = [];
    let usesCanViewMoney = false;
    let usesTransaction = false;
    let tablesRead = new Set();
    let tablesWritten = new Set();
    let usesAdminBypass = false;
    let customRoleChecks = [];
    let startLine = info.loc ? info.loc.start.line : 1;

    const resolvePermNode = (permNode) => {
      if (!permNode) return;
      if (permNode.type === 'StringLiteral') {
        permissionChecks.push(permNode.value);
      } else if (permNode.type === 'ArrayExpression') {
        permNode.elements.forEach((el) => resolvePermNode(el));
      }
    };

    // Get code slice for this function if possible, or parse sub-AST
    if (info.node) {
      const subTraverse = (node) => {
        if (node.type === 'CallExpression') {
          const callee = node.callee;
          const calleeName =
            callee.name ||
            (callee.type === 'MemberExpression' ? callee.property?.name : null);

          if (
            [
              'getAuthUser',
              'requireAuth',
              'getAuthSession',
              'requireAuthSession',
            ].includes(calleeName)
          ) {
            authCalls.push(calleeName);
          } else if (calleeName === 'requireAdminSession') {
            authCalls.push('requireAdminSession');
            permissionChecks.push('admin_only');
          } else if (calleeName === 'requirePermission') {
            authCalls.push('requirePermission');
            resolvePermNode(node.arguments[1]);
          } else if (calleeName === 'syncCommissions') {
            authCalls.push('getAuthUser', 'requirePermission');
            permissionChecks.push('edit_financial');
            usesTransaction = true;
            tablesRead.add('dental_invoices');
            tablesRead.add('dental_invoice_items');
            tablesRead.add('dental_appointments');
            tablesRead.add('dental_payments');
            tablesRead.add('dental_lab_orders');
            tablesRead.add('dental_users');
            tablesRead.add('dental_procedure_commissions');
            tablesRead.add('dental_doctor_commissions');
            tablesWritten.add('dental_doctor_commissions');
            tablesWritten.add('dental_invoices');
          } else if (
            [
              'canViewMoney',
              'canViewLabCost',
              'canViewPatientFee',
              'canViewPatientBalances',
              'sanitizePatient',
              'sanitizeLabOrder',
              'sanitizeLabOrderFinancials',
              'sanitizeAppointment',
              'sanitizeTreatmentPlan',
            ].includes(calleeName)
          ) {
            usesCanViewMoney = true;
          } else if (
            callee.type === 'MemberExpression' &&
            (callee.property?.name === 'begin' ||
              callee.property?.name === 'transaction')
          ) {
            usesTransaction = true;
          } else if (calleeName === 'reconcileAppointmentInventory') {
            usesTransaction = true;
          }
        }

        // Look for role checks (e.g. user.role_name === 'Administrator' or Dentist)
        if (node.type === 'BinaryExpression') {
          const leftStr = code.slice(node.left.start, node.left.end);
          const rightStr = code.slice(node.right.start, node.right.end);
          if (
            leftStr.includes('role_name') ||
            rightStr.includes('role_name') ||
            leftStr.includes('role_id') ||
            rightStr.includes('role_id') ||
            leftStr.includes('.role') ||
            rightStr.includes('.role')
          ) {
            customRoleChecks.push(`${leftStr} ${node.operator} ${rightStr}`);
          }
        }

        // Look for sql or tx tagged template literals: sql`...` or tx`...`
        if (node.type === 'TaggedTemplateExpression') {
          const tagStr = code.slice(node.tag.start, node.tag.end);
          if (tagStr.includes('sql') || tagStr === 'tx') {
            const quasiStrs = node.quasi.quasis
              .map((q) => q.value.raw)
              .join(' ? ');
            extractSqlTables(quasiStrs, tablesRead, tablesWritten);
          }
        }

        for (const key in node) {
          if (node[key] && typeof node[key] === 'object') {
            if (Array.isArray(node[key])) {
              node[key].forEach((sub) => sub && sub.type && subTraverse(sub));
            } else if (node[key].type) {
              subTraverse(node[key]);
            }
          }
        }
      };

      subTraverse(info.node);
    } else {
      // Fallback: scan whole file for sql queries if exported differently
      extractSqlTables(code, tablesRead, tablesWritten);
      for (const fn of [
        'getAuthUser',
        'requireAuth',
        'getAuthSession',
        'requireAuthSession',
        'requireAdminSession',
        'requirePermission',
      ]) {
        if (code.includes(fn)) authCalls.push(fn);
      }
      if (code.includes('canViewMoney')) usesCanViewMoney = true;
      if (code.includes('sql.begin') || code.includes('sql.transaction')) {
        usesTransaction = true;
      }
    }

    const AUTH_FN_NAMES = new Set([
      'getAuthUser',
      'requireAuth',
      'getAuthSession',
      'requireAuthSession',
      'requireAdminSession',
      'requirePermission',
    ]);

    results.push({
      file: relPath,
      line: startLine,
      endpoint: endpointPath,
      method: method,
      authCalls: [...new Set(authCalls)],
      hasAuth: authCalls.some((fn) => AUTH_FN_NAMES.has(fn)),
      permissionChecks: [...new Set(permissionChecks)],
      usesCanViewMoney,
      usesTransaction,
      customRoleChecks: [...new Set(customRoleChecks)],
      tablesRead: Array.from(tablesRead).sort(),
      tablesWritten: Array.from(tablesWritten).sort(),
    });
  }
}

function extractSqlTables(sqlText, reads, writes) {
  // Normalize whitespace
  const normalized = sqlText.replace(/\s+/g, ' ');

  // SELECT ... FROM table, JOIN table
  const fromMatches = normalized.matchAll(/\b(?:FROM|JOIN)\s+([a-zA-Z0-9_]+)/gi);
  for (const match of fromMatches) {
    const table = match[1].toLowerCase();
    if (table.startsWith('dental_') || table === 'users' || table === 'roles') {
      reads.add(table);
    }
  }

  // INSERT INTO table
  const insertMatches = normalized.matchAll(/\bINSERT\s+INTO\s+([a-zA-Z0-9_]+)/gi);
  for (const match of insertMatches) {
    const table = match[1].toLowerCase();
    writes.add(table);
  }

  // UPDATE table
  const updateMatches = normalized.matchAll(/\bUPDATE\s+([a-zA-Z0-9_]+)/gi);
  for (const match of updateMatches) {
    const table = match[1].toLowerCase();
    writes.add(table);
  }

  // DELETE FROM table
  const deleteMatches = normalized.matchAll(/\bDELETE\s+FROM\s+([a-zA-Z0-9_]+)/gi);
  for (const match of deleteMatches) {
    const table = match[1].toLowerCase();
    writes.add(table);
  }
}

results.sort((a, b) => a.endpoint.localeCompare(b.endpoint) || a.method.localeCompare(b.method));

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/api-handlers-inventory.json'),
  JSON.stringify(results, null, 2)
);

console.log(`API handlers inventory generated: ${results.length} handler endpoints.`);
