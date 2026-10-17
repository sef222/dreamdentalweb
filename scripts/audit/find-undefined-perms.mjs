import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

const defined = new Set([
  'view_patients','edit_patients','delete_patients',
  'view_appointments','edit_appointments','delete_appointments',
  'dental_charting','xray_viewer','edit_xrays',
  'view_labs','edit_labs',
  'view_treatment_plans','edit_treatment_plans',
  'view_inventory','edit_inventory',
  'view_financial','edit_financial',
  'view_reports',
  'view_procedures','edit_procedures',
  'view_audit_logs',
  'settings_access',
  'user_management'
]);

const files = [];
function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (f.name !== 'node_modules') walk(p);
    } else if (f.name.endsWith('.js') || f.name.endsWith('.ts')) {
      files.push(p);
    }
  }
}
walk(path.join(webRoot, 'src/app/api'));

const undefinedPerms = [];
for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  const rel = path.relative(projectRoot, file).replace(/\\/g, '/');
  const matches = content.matchAll(/requirePermission\s*\(\s*[^,]+,\s*(\[[^\]]+\]|'[^']+'|"[^"]+")/g);
  for (const m of matches) {
    const raw = m[1];
    const keys = raw.startsWith('[')
      ? raw.match(/['"]([^'"]+)['"]/g).map(s => s.slice(1, -1))
      : [raw.slice(1, -1)];
    for (const k of keys) {
      if (!defined.has(k)) {
        undefinedPerms.push({ file: rel, key: k });
      }
    }
  }
}
console.log('Undefined permissions in api handlers:', JSON.stringify(undefinedPerms, null, 2));
