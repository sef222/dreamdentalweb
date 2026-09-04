# Developer Quick Reference & Cheat Sheet

This quick reference cheat sheet contains essential CLI commands, paths, default ports, and debugging commands for developers working on Dream Dental.

---

## 1. Essential Commands

| Task | Command | Directory |
|---|---|---|
| **Install Dependencies** | `bun install` | `apps/web` |
| **Start Dev Server** | `bun run dev` | `apps/web` |
| **Initialize / Migrate DB** | `bun run db:init` | `apps/web` |
| **Reset Database** | `node scripts/reset-db.mjs` | `apps/web` |
| **Seed Realistic Data** | `node scripts/seed.mjs` | `apps/web` |
| **Run Unit Tests** | `bun run test` | `apps/web` |
| **TypeScript Check** | `bun run typecheck` | `apps/web` |
| **Production Web Build** | `bun run build` | `apps/web` |
| **Run Diagnostics** | `powershell -ExecutionPolicy Bypass -File .\Run-Diagnostics.ps1` | Repository Root |

---

## 2. Ports & Endpoints

- **Default Web UI & API**: `http://localhost:4000`
- **Internal Proxy Port**: `http://localhost:80` (or `http://dreamdental.local`)
- **Health Check**: `GET /api/health`
- **License Status**: `GET /api/license/check`
- **Network Info**: `GET /api/system/network-info`

---

## 3. Key File Paths

| File Role | Relative Path |
|---|---|
| **Master PostgreSQL Schema** | `apps/web/db/schema.sql` |
| **Hono Server Entry** | `apps/web/__create/index.ts` |
| **Dynamic Route Loader** | `apps/web/__create/route-builder.ts` |
| **DB Client & Helper** | `apps/web/src/app/api/utils/sql.js` |
| **Auth & RBAC Helper** | `apps/web/src/app/api/utils/auth-helper.js` |
| **Procedure Pricing Engine** | `apps/web/src/app/api/utils/procedure-pricing.js` |
| **Hardware Machine GUID** | `apps/web/src/app/utils/machine-id.js` |
| **License File Handler** | `apps/web/src/app/utils/license-file.js` |
| **Global Design Tokens** | `apps/web/src/app/global.css` |
| **UI Components Primitive** | `apps/web/src/components/ui.jsx` |
| **Interactive Dental Chart** | `apps/web/src/components/ToothMap.jsx` |
| **Windows C# Launcher** | `apps/launcher/DreamDentalLauncher.cs` |
| **Windows C# Setup GUI** | `apps/launcher/DreamDentalSetup.cs` |
| **Local Radiograph Storage** | `apps/web/DreamDentalData/Patients/<id>/xrays/` |
| **Active License Code** | `%APPDATA%\DreamDental\license.txt` |
| **Offline License Cache** | `%APPDATA%\DreamDental\license_cache.json` |
| **Database Config JSON** | `apps/web/data/database.json` |

---

## 4. Port 4000 Cleanup (Emergency Kill)

```powershell
# Windows PowerShell
$p = (netstat -ano -p tcp | Select-String ":4000\s+.*LISTENING\s+(\d+)").Matches.Groups[1].Value
if ($p) { taskkill /F /T /PID $p }
```

```bash
# macOS / Linux
lsof -ti :4000 | xargs kill -9
```
