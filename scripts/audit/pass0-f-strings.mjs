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

// Load en.json and ar.json
const enPath = path.join(webRoot, 'src/locales/en.json');
const arPath = path.join(webRoot, 'src/locales/ar.json');
const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const ar = JSON.parse(fs.readFileSync(arPath, 'utf8'));

const enKeys = new Set(Object.keys(en));
const arKeys = new Set(Object.keys(ar));

function getAllSourceFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'test' || entry.name === '__tests__') continue;
      files.push(...getAllSourceFiles(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      if (!entry.name.includes('.test.') && !entry.name.includes('.spec.')) {
        files.push(full);
      }
    }
  }
  return files;
}

const allFiles = getAllSourceFiles(path.join(webRoot, 'src'));

const stringsInventory = [];
const usedTKeys = new Set();
const rawHardcodedStrings = [];
const apiErrorStrings = [];

for (const file of allFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');
  const isApi = relPath.includes('/src/app/api/');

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
    // 1. t("key") calls
    CallExpression(astPath) {
      const callee = astPath.node.callee;
      const line = astPath.node.loc ? astPath.node.loc.start.line : 1;

      // Check t("...")
      if (callee.type === 'Identifier' && callee.name === 't') {
        const arg0 = astPath.node.arguments[0];
        if (arg0 && arg0.type === 'StringLiteral') {
          const key = arg0.value;
          usedTKeys.add(key);
          stringsInventory.push({
            file: relPath,
            line,
            type: 't_call',
            string: key,
            isWrappedInT: true,
            inEnJson: enKeys.has(key),
            inArJson: arKeys.has(key),
            enValue: en[key] || null,
            arValue: ar[key] || null,
            isArIdenticalToEn: (en[key] && ar[key]) ? (en[key] === ar[key] && !/^[0-9\s:.-]+$/.test(en[key])) : false,
          });
        }
      }

      // Check toast.error / toast.success / toast(...)
      if (
        (callee.type === 'MemberExpression' && callee.object.name === 'toast') ||
        (callee.type === 'Identifier' && (callee.name === 'alert' || callee.name === 'confirm'))
      ) {
        const method = callee.property ? callee.property.name : callee.name;
        const arg0 = astPath.node.arguments[0];
        if (arg0 && arg0.type === 'StringLiteral') {
          stringsInventory.push({
            file: relPath,
            line,
            type: `ui_notification_${method}`,
            string: arg0.value,
            isWrappedInT: false,
          });
          rawHardcodedStrings.push({ file: relPath, line, text: arg0.value, context: `toast/${method}` });
        }
      }

      // Check Response.json({ error: "..." }) in API handlers
      if (isApi && callee.type === 'MemberExpression' && callee.object.name === 'Response' && callee.property.name === 'json') {
        const arg0 = astPath.node.arguments[0];
        if (arg0 && arg0.type === 'ObjectExpression') {
          for (const prop of arg0.properties) {
            if (prop.type === 'ObjectProperty' && prop.key && (prop.key.name === 'error' || prop.key.value === 'error')) {
              if (prop.value.type === 'StringLiteral') {
                apiErrorStrings.push({
                  file: relPath,
                  line,
                  error: prop.value.value,
                });
                stringsInventory.push({
                  file: relPath,
                  line,
                  type: 'api_error_message',
                  string: prop.value.value,
                  isWrappedInT: false,
                });
              }
            }
          }
        }
      }
    },

    // 2. JSX text nodes and attributes
    JSXElement(astPath) {
      const opening = astPath.node.openingElement;
      const line = opening.loc ? opening.loc.start.line : 1;

      // Attributes: placeholder, title, aria-label, alt
      for (const attr of opening.attributes) {
        if (!attr.name) continue;
        const attrName = attr.name.name;
        if (['placeholder', 'title', 'aria-label', 'alt'].includes(attrName)) {
          if (attr.value && attr.value.type === 'StringLiteral') {
            const val = attr.value.value.trim();
            if (val && !/^[\d\s:.,/%$-]+$/.test(val)) {
              rawHardcodedStrings.push({
                file: relPath,
                line,
                attr: attrName,
                text: val,
                context: `attribute ${attrName}`,
              });
              stringsInventory.push({
                file: relPath,
                line,
                type: `jsx_attr_${attrName}`,
                string: val,
                isWrappedInT: false,
              });
            }
          }
        }
      }

      // JSX Text children
      for (const child of astPath.node.children) {
        if (child.type === 'JSXText') {
          const val = child.value.trim();
          // Filter whitespace, numbers, symbols, single characters
          if (val && val.length > 1 && !/^[\d\s:.,/%$-]+$/.test(val) && !/^{.*}$/.test(val)) {
            rawHardcodedStrings.push({
              file: relPath,
              line: child.loc ? child.loc.start.line : line,
              text: val,
              context: 'JSX text child',
            });
            stringsInventory.push({
              file: relPath,
              line: child.loc ? child.loc.start.line : line,
              type: 'jsx_text_node',
              string: val,
              isWrappedInT: false,
            });
          }
        }
      }
    }
  });
}

// Check unused keys in en.json / ar.json
const unusedEnKeys = [...enKeys].filter(k => !usedTKeys.has(k));
const missingInAr = [...enKeys].filter(k => !arKeys.has(k));
const missingInEn = [...arKeys].filter(k => !enKeys.has(k));

// Check Arabic identical to English (excluding numbers or identical brand words like "Dream Dental", "CAD/CAM")
const arIdenticalToEn = [];
for (const key of enKeys) {
  if (en[key] && ar[key] && en[key] === ar[key]) {
    if (!/^[0-9\s:.,/%$-]+$/.test(en[key])) {
      arIdenticalToEn.push({
        key,
        value: en[key],
      });
    }
  }
}

const summary = {
  totalStringsCataloged: stringsInventory.length,
  totalTCalls: stringsInventory.filter(s => s.type === 't_call').length,
  totalRawStringsInUI: rawHardcodedStrings.length,
  totalApiErrorStrings: apiErrorStrings.length,
  totalEnKeys: enKeys.size,
  totalArKeys: arKeys.size,
  unusedEnKeysCount: unusedEnKeys.length,
  missingInArCount: missingInAr.length,
  missingInEnCount: missingInEn.length,
  arIdenticalToEnCount: arIdenticalToEn.length,
};

const output = {
  summary,
  missingInAr,
  missingInEn,
  arIdenticalToEn,
  unusedEnKeys,
  rawHardcodedStrings,
  apiErrorStrings,
  stringsInventory,
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/strings-inventory.json'),
  JSON.stringify(output, null, 2)
);

console.log('Strings inventory generated successfully:');
console.log(JSON.stringify(summary, null, 2));
