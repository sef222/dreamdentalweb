import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

// Find all page.jsx files in apps/web/src/app
function findPages(dir, basePath = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const pages = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'api' || entry.name === '__create' || entry.name === 'node_modules') continue;
      const childBase = basePath ? `${basePath}/${entry.name}` : entry.name;
      pages.push(...findPages(fullPath, childBase));
    } else if (entry.name === 'page.jsx') {
      pages.push({
        dirPath: dir,
        file: path.relative(projectRoot, fullPath).replace(/\\/g, '/'),
        basePath: basePath || '',
      });
    }
  }
  return pages;
}

const rawPages = findPages(path.join(webRoot, 'src/app'));

// Convert to route paths matching routes.ts logic
const routes = rawPages.map(p => {
  if (!p.basePath) {
    return {
      route: '/',
      file: p.file,
      component: 'HomePage',
    };
  }
  const segments = p.basePath.split('/');
  const routeSegments = segments.map(s => {
    if (s.startsWith('[') && s.endsWith(']')) {
      const param = s.slice(1, -1);
      if (param.startsWith('...')) return '*';
      if (param.startsWith('[') && param.endsWith(']')) return `:${param.slice(1, -1)}?`;
      return `:${param}`;
    }
    return s;
  });
  return {
    route: `/${routeSegments.join('/')}`,
    file: p.file,
    rawDir: p.basePath,
  };
});

// Check navigation reachability
// 1. Sidebar NAV_GROUPS
// 2. Direct user links in other pages (e.g. patients/:id from /patients, treatment-plans/:id from /treatment-plans)
// 3. Login / root redirects
const sidebarRoutes = new Set([
  '/dashboard',
  '/patients',
  '/appointments',
  '/procedures',
  '/treatment-plans',
  '/dental-chart',
  '/xray-viewer',
  '/labs',
  '/financial',
  '/payroll',
  '/inventory',
  '/reports',
  '/users',
  '/attendance',
  '/audit',
  '/settings',
]);

const routeResults = routes.map(r => {
  let reachableFromNav = false;
  let navigationSource = [];

  if (sidebarRoutes.has(r.route)) {
    reachableFromNav = true;
    navigationSource.push('Sidebar NAV_GROUPS');
  }
  if (r.route === '/') {
    reachableFromNav = true;
    navigationSource.push('Entry root URL (redirects to /dashboard or /login)');
  }
  if (r.route === '/login') {
    reachableFromNav = true;
    navigationSource.push('Auth redirect, logout button, session expiry');
  }
  if (r.route === '/activate') {
    reachableFromNav = true;
    navigationSource.push('License lock modal / License status checks');
  }
  if (r.route === '/billing') {
    reachableFromNav = false;
    navigationSource.push('Legacy route; redirects to /financial');
  }
  if (r.route === '/financial/summary') {
    reachableFromNav = false;
    navigationSource.push('Legacy route; redirects to /reports?tab=summary');
  }
  if (r.route === '/patients/:id') {
    reachableFromNav = true;
    navigationSource.push('Linked from Patients table, Search dropdown, Appointment cards');
  }
  if (r.route === '/treatment-plans/:id') {
    reachableFromNav = true;
    navigationSource.push('Linked from Treatment Plans list, Patient Profile plans tab');
  }

  return {
    route: r.route,
    file: r.file,
    reachableFromNavigation: reachableFromNav,
    navigationSources: navigationSource,
    isRedirectRoute: r.route === '/billing' || r.route === '/financial/summary' || r.route === '/',
  };
});

fs.mkdirSync(path.join(projectRoot, 'docs/audit'), { recursive: true });
fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/routes-inventory.json'),
  JSON.stringify(routeResults, null, 2)
);

console.log(`Routes inventory generated: ${routeResults.length} routes.`);
