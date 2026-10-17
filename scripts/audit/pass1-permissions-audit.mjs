import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

const handlers = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/api-handlers-inventory.json'), 'utf8')
);
const permsInventory = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/permissions-inventory.json'), 'utf8')
);

const definedPerms = new Set(permsInventory.definedPermissions.map(p => p.key));
const roleToPerms = permsInventory.roleToPermissionsMap;

const findings = [];

// 1. Handlers with no auth at all
const expectedPublicEndpoints = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/setup',
  '/api/auth/token',
  '/api/health',
  '/api/license/activate',
  '/api/license/check',
  '/api/license/validate',
  '/api/system/network-info',
  '/api/system/time',
]);

const unauthenticatedHandlers = [];
for (const h of handlers) {
  if (!h.hasAuth && !expectedPublicEndpoints.has(h.endpoint)) {
    unauthenticatedHandlers.push(h);
    findings.push({
      id: `PERM-NO-AUTH-${h.endpoint.replace(/[^a-zA-Z0-9]/g, '-')}-${h.method}`,
      category: 'PERMISSIONS',
      severity: 'HIGH',
      status: 'CONFIRMED',
      file: `${h.file}:${h.line}`,
      description: `Endpoint ${h.method} ${h.endpoint} has no authentication check (neither getAuthUser nor requireAuth).`,
      evidence: `File ${h.file}:${h.line} defines ${h.method} without calling getAuthUser() or requireAuth().`,
      fixSize: 'S',
    });
  }
}

// 2. Mutating handlers with only view permissions or no permissions
const mutatingViewOnly = [];
for (const h of handlers) {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(h.method)) {
    if (expectedPublicEndpoints.has(h.endpoint)) continue;
    
    // Check if permission checks are missing or only view_*
    if (h.permissionChecks.length === 0 && h.hasAuth) {
      mutatingViewOnly.push({ handler: h, issue: 'No permission check on mutating route' });
      findings.push({
        id: `PERM-MUTATING-NO-PERM-${h.endpoint.replace(/[^a-zA-Z0-9]/g, '-')}-${h.method}`,
        category: 'PERMISSIONS',
        severity: 'HIGH',
        status: 'CONFIRMED',
        file: `${h.file}:${h.line}`,
        description: `Mutating endpoint ${h.method} ${h.endpoint} requires auth but performs no permission check.`,
        evidence: `requirePermission is never called in ${h.file}:${h.line}. Any authenticated user of any role can mutate data.`,
        fixSize: 'S',
      });
    } else if (h.permissionChecks.every(p => p.startsWith('view_'))) {
      mutatingViewOnly.push({ handler: h, issue: 'Only view permission required for mutation' });
      findings.push({
        id: `PERM-MUTATING-VIEW-ONLY-${h.endpoint.replace(/[^a-zA-Z0-9]/g, '-')}-${h.method}`,
        category: 'PERMISSIONS',
        severity: 'HIGH',
        status: 'CONFIRMED',
        file: `${h.file}:${h.line}`,
        description: `Mutating endpoint ${h.method} ${h.endpoint} requires only view permission (${h.permissionChecks.join(', ')}).`,
        evidence: `requirePermission called with view permission for ${h.method} request in ${h.file}:${h.line}.`,
        fixSize: 'S',
      });
    }
  }
}

// 3. Undefined permissions used in server code
for (const [perm, usages] of Object.entries(permsInventory.permissionsUsedInCode)) {
  if (!definedPerms.has(perm)) {
    usages.forEach(u => {
      findings.push({
        id: `PERM-UNDEFINED-${perm}-${path.basename(u.file)}`,
        category: 'PERMISSIONS',
        severity: 'HIGH',
        status: 'CONFIRMED',
        file: `${u.file}:${u.line}`,
        description: `Permission '${perm}' is required in code but is not defined in dental_permissions or schema seed.`,
        evidence: `Used in ${u.file}:${u.line}. All non-Administrator users will be denied access (403) because no role can be assigned this permission.`,
        fixSize: 'S',
      });
    });
  }
}

// 4. Role matrix for read endpoints (GET)
const readHandlers = handlers.filter(h => h.method === 'GET' && !expectedPublicEndpoints.has(h.endpoint));
const roles = ['Administrator', 'Dentist', 'Dental Assistant', 'Receptionist', 'Office Manager'];

const roleEndpointMatrix = [];

for (const h of readHandlers) {
  const row = {
    endpoint: h.endpoint,
    file: `${h.file}:${h.line}`,
    requiredPermissions: h.permissionChecks,
    access: {},
  };

  for (const role of roles) {
    if (role === 'Administrator') {
      row.access[role] = 'ALLOWED (Admin bypass)';
    } else {
      const userPerms = roleToPerms[role] || [];
      if (h.permissionChecks.length === 0) {
        row.access[role] = 'ALLOWED (No permission required)';
      } else {
        const hasAccess = h.permissionChecks.some(p => userPerms.includes(p));
        row.access[role] = hasAccess ? 'ALLOWED' : 'DENIED (403)';
      }
    }
  }
  roleEndpointMatrix.push(row);
}

// 5. Sensitive actions lacking audit log
// Check files for logAudit calls
const webRoot = path.resolve(projectRoot, 'apps/web');
const mutatingEndpointsNoAudit = [];

for (const h of handlers) {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(h.method)) {
    if (expectedPublicEndpoints.has(h.endpoint)) continue;
    const fullPath = path.join(projectRoot, h.file);
    const code = fs.readFileSync(fullPath, 'utf8');
    
    // Check if logAudit is called anywhere in the file
    if (!code.includes('logAudit')) {
      mutatingEndpointsNoAudit.push(h);
      findings.push({
        id: `AUDIT-NO-LOG-${h.endpoint.replace(/[^a-zA-Z0-9]/g, '-')}-${h.method}`,
        category: 'PERMISSIONS',
        severity: h.method === 'DELETE' ? 'HIGH' : 'MEDIUM',
        status: 'CONFIRMED',
        file: `${h.file}:${h.line}`,
        description: `Mutating handler ${h.method} ${h.endpoint} does not write an audit log entry via logAudit().`,
        evidence: `File ${h.file} does not call logAudit() on data mutation.`,
        fixSize: 'S',
      });
    }
  }
}

// 6. Direct role string checks vs permission helper
const hardcodedRoleChecks = [];
for (const h of handlers) {
  if (h.customRoleChecks && h.customRoleChecks.length > 0) {
    hardcodedRoleChecks.push({
      file: `${h.file}:${h.line}`,
      endpoint: h.endpoint,
      checks: h.customRoleChecks,
    });
    findings.push({
      id: `PERM-HARDCODED-ROLE-${h.endpoint.replace(/[^a-zA-Z0-9]/g, '-')}`,
      category: 'PERMISSIONS',
      severity: 'MEDIUM',
      status: 'CONFIRMED',
      file: `${h.file}:${h.line}`,
      description: `Handler ${h.method} ${h.endpoint} uses hard-coded role string checks (${h.customRoleChecks.join(', ')}) instead of permission checks.`,
      evidence: `Direct string comparison with user.role_name / role_id in ${h.file}:${h.line}. Custom roles will not match.`,
      fixSize: 'S',
    });
  }
}

const auditOutput = {
  unauthenticatedHandlers,
  mutatingViewOnly,
  mutatingEndpointsNoAudit,
  hardcodedRoleChecks,
  roleEndpointMatrix,
  findings,
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/pass1-permissions-results.json'),
  JSON.stringify(auditOutput, null, 2)
);

console.log(`Pass 1 Permissions audit complete. Total findings: ${findings.length}`);
console.log(`Unauthenticated handlers: ${unauthenticatedHandlers.length}`);
console.log(`Mutating with view-only or no permission: ${mutatingViewOnly.length}`);
console.log(`Mutating handlers with no audit log: ${mutatingEndpointsNoAudit.length}`);
console.log(`Hardcoded role checks: ${hardcodedRoleChecks.length}`);
