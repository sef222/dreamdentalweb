import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

const uiActions = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/ui-actions-inventory.json'), 'utf8')
);
const routes = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/routes-inventory.json'), 'utf8')
);
const clientFetches = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/client-fetches-inventory.json'), 'utf8')
);

const findings = [];

// 1. Permanently disabled buttons
const permanentlyDisabled = [];
for (const act of uiActions) {
  if (act.disabled === 'true' || act.disabled === true) {
    permanentlyDisabled.push(act);
    findings.push({
      id: `UI-BTN-PERM-DISABLED-${path.basename(act.file)}-L${act.line}`,
      category: 'USELESS_BUTTONS',
      severity: 'LOW',
      status: 'CONFIRMED',
      file: `${act.file}:${act.line}`,
      description: `Button/element "${act.label}" is permanently hardcoded as disabled (disabled={true}).`,
      evidence: `JSX attribute disabled is explicitly true at ${act.file}:${act.line}.`,
      fixSize: 'S',
    });
  }
}

// 2. Buttons with no-op, empty, console.log, or TODO handlers
const emptyOrNoopButtons = [];
for (const act of uiActions) {
  if (act.isEmptyHandler || act.isConsoleLogOnly || act.isTodoOnly) {
    emptyOrNoopButtons.push(act);
    findings.push({
      id: `UI-BTN-NOOP-${path.basename(act.file)}-L${act.line}`,
      category: 'USELESS_BUTTONS',
      severity: 'MEDIUM',
      status: 'CONFIRMED',
      file: `${act.file}:${act.line}`,
      description: `Button "${act.label}" has a dummy/no-op handler: ${act.targetDetail}`,
      evidence: `Target handler at ${act.file}:${act.line} is an empty function or console.log.`,
      fixSize: 'S',
    });
  }
}

// 3. Links or navigate calls targeting non-existent routes
const existingRoutes = new Set(routes.map(r => r.route));
const deadLinks = [];

for (const act of uiActions) {
  if (act.targetType === 'route/link' && act.targetDetail) {
    let cleanTarget = act.targetDetail.replace(/^['"`]|['"`]$/g, '').split('?')[0];
    if (cleanTarget.startsWith('/')) {
      // Normalize dynamic params like /patients/:id
      const segments = cleanTarget.split('/').filter(Boolean);
      // Check if matches any existing route pattern
      let matched = false;
      for (const r of existingRoutes) {
        const rSegments = r.split('/').filter(Boolean);
        if (rSegments.length === segments.length) {
          let match = true;
          for (let i = 0; i < segments.length; i++) {
            if (rSegments[i].startsWith(':')) continue;
            if (rSegments[i] !== segments[i]) {
              match = false;
              break;
            }
          }
          if (match) {
            matched = true;
            break;
          }
        }
      }
      if (!matched && !cleanTarget.startsWith('/api') && cleanTarget !== '#') {
        deadLinks.push({ ...act, target: cleanTarget });
        findings.push({
          id: `UI-LINK-DEAD-ROUTE-${path.basename(act.file)}-L${act.line}`,
          category: 'USELESS_BUTTONS',
          severity: 'HIGH',
          status: 'CONFIRMED',
          file: `${act.file}:${act.line}`,
          description: `Link "${act.label}" targets non-existent route "${cleanTarget}".`,
          evidence: `Route "${cleanTarget}" is not defined in routes.ts. Navigation will hit 404 page.`,
          fixSize: 'S',
        });
      }
    }
  }
}

// 4. Orphan routes that nothing links to
const unlinkedRoutes = [];
const allClientCode = uiActions.map(a => a.targetDetail).join(' ') + ' ' + fs.readFileSync(path.join(projectRoot, 'apps/web/src/components/Sidebar.jsx'), 'utf8');

for (const r of routes) {
  if (r.route === '/' || r.route === '/login') continue;
  // Check if route string appears in client files or sidebar
  const searchPattern = r.route.replace(/:[a-zA-Z0-9_]+/g, '');
  if (!allClientCode.includes(searchPattern) && !r.reachableFromNavigation) {
    unlinkedRoutes.push(r);
    findings.push({
      id: `ROUTE-UNLINKED-${r.route.replace(/[^a-zA-Z0-9]/g, '-')}`,
      category: 'USELESS_BUTTONS',
      severity: 'LOW',
      status: 'CONFIRMED',
      file: `${r.file}:1`,
      description: `Route "${r.route}" is not linked from any UI button, link, or navigation menu.`,
      evidence: `No href or navigate target points to "${r.route}".`,
      fixSize: 'S',
    });
  }
}

const output = {
  permanentlyDisabled,
  emptyOrNoopButtons,
  deadLinks,
  unlinkedRoutes,
  findings,
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/pass3-buttons-results.json'),
  JSON.stringify(output, null, 2)
);

console.log(`Pass 3 Buttons & Routes audit complete. Total findings: ${findings.length}`);
console.log(`Permanently disabled buttons: ${permanentlyDisabled.length}`);
console.log(`Dead route links: ${deadLinks.length}`);
console.log(`Unlinked routes: ${unlinkedRoutes.length}`);
