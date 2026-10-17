import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

// 1. Parse canonical permissions & default roles from db/schema.sql
const schemaSql = fs.readFileSync(path.join(webRoot, 'db/schema.sql'), 'utf8');
const definedPermissions = [];
const permInsertRegex = /\('([^']+)',\s*'([^']+)',\s*'([^']*)',\s*'([^']+)'\)/g;
const permSectionMatch = schemaSql.match(/INSERT INTO dental_permissions\s*\([^)]+\)\s*VALUES\s*([\s\S]*?)ON CONFLICT/);
if (permSectionMatch) {
  const permValues = permSectionMatch[1];
  let match;
  while ((match = permInsertRegex.exec(permValues)) !== null) {
    definedPermissions.push({
      key: match[1],
      name: match[2],
      description: match[3],
      category: match[4],
    });
  }
}

const allDefinedKeys = definedPermissions.map((p) => p.key);
const rolePermissions = {
  Administrator: [...allDefinedKeys],
  Dentist: [
    'view_patients', 'edit_patients',
    'view_appointments', 'edit_appointments',
    'dental_charting', 'xray_viewer', 'edit_xrays', 'view_labs', 'edit_labs',
    'view_treatment_plans', 'edit_treatment_plans',
    'view_procedures', 'edit_procedures',
    'view_inventory', 'view_reports',
  ],
  'Dental Assistant': [
    'view_patients', 'edit_patients',
    'view_appointments', 'edit_appointments',
    'dental_charting', 'xray_viewer', 'edit_xrays', 'view_labs', 'edit_labs',
    'view_treatment_plans', 'view_procedures',
    'view_inventory',
  ],
  Receptionist: [
    'view_patients', 'edit_patients',
    'view_appointments', 'edit_appointments',
    'view_labs',
    'view_financial', 'edit_financial',
    'view_inventory',
  ],
  'Office Manager': [
    'view_patients', 'edit_patients',
    'view_appointments', 'edit_appointments',
    'xray_viewer', 'view_labs', 'edit_labs',
    'view_inventory', 'edit_inventory',
    'view_financial', 'edit_financial',
    'view_reports', 'settings_access',
  ],
};

// 2. Scan all code in apps/web/src for permission usages
function getAllSourceFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      files.push(...getAllSourceFiles(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      if (!entry.name.includes('.test.')) {
        files.push(full);
      }
    }
  }
  return files;
}

const allFiles = getAllSourceFiles(path.join(webRoot, 'src'));
const permissionsUsedInCode = {};

function addUsage(key, file, line, type) {
  if (!permissionsUsedInCode[key]) {
    permissionsUsedInCode[key] = [];
  }
  permissionsUsedInCode[key].push({ file, line, type });
}

const definedKeys = new Set(allDefinedKeys);

for (const file of allFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');
  const lines = code.split('\n');

  lines.forEach((line, lineIdx) => {
    const lineNum = lineIdx + 1;

    // Match requirePermission(user, "...") or requirePermission(user, [...])
    if (line.includes('requirePermission')) {
      const matches = line.matchAll(/['"]([a-z_]+)['"]/g);
      for (const m of matches) {
        addUsage(m[1], relPath, lineNum, 'requirePermission (Server)');
      }
    }

    // Match permissions.includes("...") or userPerms.includes("...")
    if (line.includes('.includes(') && (line.includes('permission') || line.includes('Perms'))) {
      const matches = line.matchAll(/includes\(\s*['"]([a-z_]+)['"]\s*\)/g);
      for (const m of matches) {
        addUsage(m[1], relPath, lineNum, relPath.includes('/api/') ? 'permissions.includes (Server)' : 'permissions.includes (Client/UI)');
      }
    }

    // Match Sidebar / Nav config permission: "..."
    if (line.includes('permission:')) {
      const m = line.match(/permission:\s*['"]([a-z_]+)['"]/);
      if (m) {
        addUsage(m[1], relPath, lineNum, 'Nav Config (Client/UI)');
      }
    }
  });
}

const usedKeys = new Set(Object.keys(permissionsUsedInCode));
const definedButUnused = [...definedKeys].filter((k) => !usedKeys.has(k));
const usedButNotDefined = [...usedKeys].filter((k) => !definedKeys.has(k));

const output = {
  definedPermissions,
  roleToPermissionsMap: rolePermissions,
  permissionsUsedInCode,
  analysis: {
    totalDefined: definedKeys.size,
    totalUsed: usedKeys.size,
    definedButUnused,
    usedButNotDefined,
  },
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/permissions-inventory.json'),
  JSON.stringify(output, null, 2)
);

console.log(`Permissions inventory generated: ${definedPermissions.length} defined in schema.sql, ${usedKeys.size} used.`);
console.log('Defined but unused:', definedButUnused);
console.log('Used but not defined:', usedButNotDefined);
