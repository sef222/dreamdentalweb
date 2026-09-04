import { Hono } from 'hono';
import type { Handler } from 'hono/types';
import updatedFetch from '../src/__create/fetch';

const API_BASENAME = '/api';
const api = new Hono();

const isProd = import.meta.env.PROD;
if (globalThis.fetch) {
  globalThis.fetch = updatedFetch;
}

const routeModules = import.meta.glob('../src/app/api/**/route.{js,ts}');

// Import and register all routes
async function registerRoutes() {
  // Clear existing routes
  api.routes = [];

  // Sort paths so root routes get registered first if needed, 
  // or longer paths first to avoid param capture shadowing
  const paths = Object.keys(routeModules).sort((a, b) => b.length - a.length);

  for (const path of paths) {
    try {
      if (isProd && path.includes('ssr-test')) continue;
      
      const importFn = routeModules[path] as () => Promise<any>;
      const route = await importFn();

      const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'];
      for (const method of methods) {
        try {
          if (route[method]) {
            // Strip relative prefix to get the API path
            // e.g. '../src/app/api/auth/login/route.js' -> '/auth/login'
            const apiPath = path.replace('../src/app/api', '').replace(/\/route\.(js|ts)$/, '');
            
            const routeParts = apiPath.split('/').filter(Boolean);
            let honoPath = '/';
            if (routeParts.length > 0) {
              const transformedParts = routeParts.map((segment) => {
                const match = segment.match(/^\[(\.{3})?([^\]]+)\]$/);
                if (match) {
                  const [_, dots, param] = match;
                  return dots === '...'
                    ? `:${param}{.+}`
                    : `:${param}`;
                }
                return segment;
              });
              honoPath = `/${transformedParts.join('/')}`;
            }

            const handler: Handler = async (c) => {
              const params = c.req.param();
              return await route[method](c.req.raw, { params });
            };
            const methodLowercase = method.toLowerCase();
            console.log(`[route-builder] Registering ${method} ${honoPath}`);
            switch (methodLowercase) {
              case 'get':
                api.get(honoPath, handler);
                break;
              case 'post':
                api.post(honoPath, handler);
                break;
              case 'put':
                api.put(honoPath, handler);
                break;
              case 'delete':
                api.delete(honoPath, handler);
                break;
              case 'patch':
                api.patch(honoPath, handler);
                break;
              default:
                console.warn(`Unsupported method: ${method}`);
                break;
            }
          }
        } catch (error) {
          console.error(`Error registering route ${path} for method ${method}:`, error);
        }
      }
    } catch (error) {
      console.error(`Error importing route file ${path}:`, error);
    }
  }
}

// Initial route registration
await registerRoutes();

// Hot reload routes in development
if (import.meta.env.DEV) {
  if (import.meta.hot) {
    import.meta.hot.accept((newSelf) => {
      registerRoutes().catch((err) => {
        console.error('Error reloading routes:', err);
      });
    });
  }
}

export { api, API_BASENAME };
