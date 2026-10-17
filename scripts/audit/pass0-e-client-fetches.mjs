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

// Load API handlers inventory
const apiHandlers = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/api-handlers-inventory.json'), 'utf8')
);

// Map of { endpointPattern: Set of exported methods }
// e.g. "/api/patients/:id": Set(["GET", "PUT", "DELETE"])
const apiEndpointMap = new Map();
for (const h of apiHandlers) {
  if (!apiEndpointMap.has(h.endpoint)) {
    apiEndpointMap.set(h.endpoint, new Set());
  }
  apiEndpointMap.get(h.endpoint).add(h.method.toUpperCase());
}

function getAllClientFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'api' || entry.name === 'test' || entry.name === '__tests__') continue;
      files.push(...getAllClientFiles(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      if (!entry.name.includes('.test.')) {
        files.push(full);
      }
    }
  }
  return files;
}

const clientFiles = getAllClientFiles(path.join(webRoot, 'src'));
const clientFetches = [];

for (const file of clientFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');

  let ast;
  try {
    ast = parser.parse(code, {
      sourceType: 'module',
      plugins: ['typescript', 'jsx'],
    });
  } catch (err) {
    continue;
  }

  traverse(ast, {
    CallExpression(astPath) {
      const callee = astPath.node.callee;
      // fetch(...) or cachedFetch(...)
      const isFetch = callee.name === 'fetch' || callee.name === 'cachedFetch';
      if (!isFetch) return;

      const arg0 = astPath.node.arguments[0];
      if (!arg0) return;

      let rawUrl = '';
      if (arg0.type === 'StringLiteral') {
        rawUrl = arg0.value;
      } else if (arg0.type === 'TemplateLiteral') {
        rawUrl = code.slice(arg0.start, arg0.end);
      }

      if (!rawUrl.includes('/api/')) return;

      const line = arg0.loc ? arg0.loc.start.line : 1;

      // Extract HTTP method from arg1 options object
      let method = 'GET';
      const arg1 = astPath.node.arguments[1];
      if (arg1 && arg1.type === 'ObjectExpression') {
        for (const prop of arg1.properties) {
          if (prop.type === 'ObjectProperty' && prop.key) {
            const keyName = prop.key.name || prop.key.value;
            if (keyName === 'method') {
              if (prop.value.type === 'StringLiteral') {
                method = prop.value.value.toUpperCase();
              } else {
                method = code.slice(prop.value.start, prop.value.end);
              }
            }
          }
        }
      }

      // Normalize url to pattern for matching
      // e.g. `/api/patients/${id}` -> `/api/patients/:id`
      let normalizedPattern = normalizeToPattern(rawUrl);

      // Match against apiEndpointMap
      const matchResult = matchEndpoint(normalizedPattern, method, apiEndpointMap);

      clientFetches.push({
        file: relPath,
        line,
        rawUrl: rawUrl.slice(0, 120),
        normalizedPattern,
        method,
        matchedEndpoint: matchResult.matchedEndpoint,
        endpointExists: matchResult.endpointExists,
        methodSupported: matchResult.methodSupported,
        availableMethods: matchResult.availableMethods,
      });
    }
  });
}

function normalizeToPattern(urlStr) {
  // Strip query string
  let url = urlStr.replace(/\?.*$/, '');
  // Remove quotes or backticks if template literal
  if (url.startsWith('`') || url.startsWith('"') || url.startsWith("'")) {
    url = url.slice(1);
  }
  if (url.endsWith('`') || url.endsWith('"') || url.endsWith("'")) {
    url = url.slice(0, -1);
  }
  // Replace expressions like ${...} with :param
  url = url.replace(/\$\{[^}]+\}/g, ':param');
  return url.trim();
}

function matchEndpoint(pattern, method, endpointMap) {
  // 1. Check exact match first
  for (const [ep, methods] of endpointMap.entries()) {
    if (pattern === ep) {
      const hasMethod = methods.has(method.toUpperCase());
      return {
        matchedEndpoint: ep,
        endpointExists: true,
        methodSupported: hasMethod,
        availableMethods: Array.from(methods),
      };
    }
  }

  // 2. Check pattern match without param collisions
  for (const [ep, methods] of endpointMap.entries()) {
    if (routeMatches(pattern, ep)) {
      const hasMethod = methods.has(method.toUpperCase());
      return {
        matchedEndpoint: ep,
        endpointExists: true,
        methodSupported: hasMethod,
        availableMethods: Array.from(methods),
      };
    }
  }

  return {
    matchedEndpoint: null,
    endpointExists: false,
    methodSupported: false,
    availableMethods: [],
  };
}

function routeMatches(clientPattern, serverPattern) {
  const cParts = clientPattern.split('/').filter(Boolean);
  const sParts = serverPattern.split('/').filter(Boolean);
  if (cParts.length !== sParts.length) return false;
  for (let i = 0; i < cParts.length; i++) {
    if (sParts[i].startsWith(':') || cParts[i].startsWith(':')) continue;
    if (cParts[i] !== sParts[i]) return false;
  }
  return true;
}

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/client-fetches-inventory.json'),
  JSON.stringify(clientFetches, null, 2)
);

console.log(`Client fetches inventory generated: ${clientFetches.length} client fetch calls cataloged.`);
const broken = clientFetches.filter(f => !f.endpointExists || !f.methodSupported);
console.log(`Found ${broken.length} unmatched or unsupported method fetch calls.`);
