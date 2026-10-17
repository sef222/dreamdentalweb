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

function getAllJsxFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist' || entry.name === 'build') continue;
      files.push(...getAllJsxFiles(full));
    } else if (/\.(jsx|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const jsxFiles = getAllJsxFiles(path.join(webRoot, 'src'));
const actions = [];

for (const file of jsxFiles) {
  // skip test files for UI action inventory
  if (file.includes('.test.') || file.includes('__tests__')) continue;

  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');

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

  traverse(ast, {
    JSXElement(astPath) {
      const opening = astPath.node.openingElement;
      const tag = opening.name.name || (opening.name.property ? opening.name.property.name : 'Unknown');

      // Ignore HTML <head> <link rel="..."> asset tags
      if (tag === 'link') return;

      const isButton = tag.toLowerCase() === 'button' || tag === 'Button';
      const isLink = tag === 'a' || tag === 'Link' || tag === 'NavLink';
      
      let onClickAttr = null;
      let hrefAttr = null;
      let toAttr = null;
      let ariaLabel = null;
      let titleAttr = null;
      let disabledAttr = null;

      for (const attr of opening.attributes) {
        if (!attr.name) continue;
        const attrName = attr.name.name;
        if (attrName === 'onClick') onClickAttr = attr;
        if (attrName === 'href') hrefAttr = attr;
        if (attrName === 'to') toAttr = attr;
        if (attrName === 'aria-label') ariaLabel = getAttrStringValue(attr, code);
        if (attrName === 'title') titleAttr = getAttrStringValue(attr, code);
        if (attrName === 'disabled') disabledAttr = attr;
      }

      if (isButton || isLink || onClickAttr || hrefAttr || toAttr) {
        const line = opening.loc ? opening.loc.start.line : 1;
        
        // Extract label
        let label = ariaLabel || titleAttr || extractChildrenText(astPath.node, code).trim();
        if (!label) {
          label = `[${tag}]`;
        }

        // Determine target
        let targetType = 'none';
        let targetDetail = '';
        let isEmptyHandler = false;
        let isConsoleLogOnly = false;
        let isTodoOnly = false;

        if (toAttr || hrefAttr) {
          targetType = 'route/link';
          targetDetail = getAttrStringValue(toAttr || hrefAttr, code);
        } else if (onClickAttr) {
          targetType = 'handler';
          const handlerCode = code.slice(onClickAttr.value.start, onClickAttr.value.end);
          targetDetail = handlerCode.trim();

          // Check if empty handler, console.log only, or todo
          const cleanHandler = targetDetail.replace(/^\{\s*|\s*\}$/g, '').trim();
          if (cleanHandler === '() => {}' || cleanHandler === '() => null' || cleanHandler === '() => void 0' || cleanHandler === '{}' || cleanHandler === '') {
            isEmptyHandler = true;
          } else if (/^(\(\)\s*=>\s*)?console\.(log|warn|error)\([^)]*\);?$/.test(cleanHandler)) {
            isConsoleLogOnly = true;
          } else if (cleanHandler.toLowerCase().includes('todo')) {
            isTodoOnly = true;
          }
        }

        actions.push({
          file: relPath,
          line,
          tag,
          label: label.slice(0, 80),
          targetType,
          targetDetail: targetDetail.slice(0, 150),
          disabled: disabledAttr ? (disabledAttr.value ? code.slice(disabledAttr.value.start, disabledAttr.value.end) : 'true') : false,
          isEmptyHandler,
          isConsoleLogOnly,
          isTodoOnly,
        });
      }
    }
  });
}

function getAttrStringValue(attr, code) {
  if (!attr) return '';
  if (!attr.value) return 'true';
  if (attr.value.type === 'StringLiteral') return attr.value.value;
  if (attr.value.type === 'JSXExpressionContainer') {
    const expr = attr.value.expression;
    if (expr.type === 'StringLiteral') return expr.value;
    if (expr.type === 'TemplateLiteral') {
      return code.slice(expr.start, expr.end);
    }
    return code.slice(expr.start, expr.end);
  }
  return code.slice(attr.value.start, attr.value.end);
}

function extractChildrenText(jsxElement, code) {
  let text = '';
  for (const child of jsxElement.children) {
    if (child.type === 'JSXText') {
      text += child.value;
    } else if (child.type === 'JSXExpressionContainer') {
      const expr = child.expression;
      if (expr.type === 'StringLiteral') {
        text += expr.value;
      } else if (expr.type === 'CallExpression' && expr.callee.name === 't') {
        const arg = expr.arguments[0];
        if (arg && arg.type === 'StringLiteral') {
          text += arg.value;
        }
      }
    } else if (child.type === 'JSXElement') {
      text += ' ' + extractChildrenText(child, code);
    }
  }
  return text.replace(/\s+/g, ' ');
}

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/ui-actions-inventory.json'),
  JSON.stringify(actions, null, 2)
);

console.log(`UI Actions inventory generated: ${actions.length} buttons/links cataloged.`);
const suspicious = actions.filter(a => a.isEmptyHandler || a.isConsoleLogOnly || a.isTodoOnly);
console.log(`Found ${suspicious.length} empty/console.log/TODO handlers.`);
