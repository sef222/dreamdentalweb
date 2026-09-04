import { api } from './__create/route-builder.ts';

console.log(api.routes.map(r => `${r.method} ${r.path}`));
