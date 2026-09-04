# Developer Setup & Contributing Guide

This document provides a step-by-step guide for developers setting up Dream Dental on a development workstation, covering runtime requirements, dependency installation, database initialization, and development workflows.

---

## 1. System Requirements & Prerequisites

- **Node.js**: `v20.x` or higher (LTS recommended)
- **Bun**: `v1.1.x` or higher (strongly recommended for fast script execution and native launcher compatibility)
- **Git**: `v2.40` or higher
- **PostgreSQL**: PostgreSQL 15+ instance (local PostgreSQL or cloud-hosted on [Neon](https://neon.tech/))
- **Operating System**:
  - **Web Development**: Windows, macOS, or Linux.
  - **C# Launcher Compilation**: Windows 10/11 with .NET SDK (`net8.0-windows` or `net472` / MSBuild).

---

## 2. Step-by-Step Developer Bootstrap

### 1. Clone the Repository
```bash
git clone https://github.com/your-org/dream-dental.git
cd dream-dental
```

### 2. Configure Environment Variables
Copy the example environment file in `apps/web`:
```bash
# Windows PowerShell
cp apps/web/.env.example apps/web/.env

# macOS / Linux
cp apps/web/.env.example apps/web/.env
```
Edit `apps/web/.env` and supply your PostgreSQL connection string:
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/dreamdental?sslmode=disable
```

### 3. Install Dependencies
```bash
cd apps/web
bun install
# Alternatively: npm install
```

### 4. Initialize Database Schema
Run the schema migration script to build all 42 tables and seed default roles, permissions, categories, and settings:
```bash
bun run db:init
# Alternatively: node scripts/init-db.mjs
```

### 5. (Optional) Seed Mock Clinical Data
To populate realistic mock patients, appointments, dental chart entries, and invoices:
```bash
node scripts/seed.mjs
```

### 6. Start the Development Server
```bash
bun run dev
# Alternatively: npm run dev
```
The server will start on `http://localhost:4000`.

---

## 3. Available NPM Scripts (`apps/web/package.json`)

| Script | Command | Purpose |
|---|---|---|
| `dev` | `react-router dev` | Starts Vite + React Router development server with Hono backend |
| `build` | `react-router build` | Builds production client assets and server bundle in `build/` |
| `db:init` | `node scripts/init-db.mjs` | Executes `db/schema.sql` against the configured database |
| `typecheck` | `react-router typegen && tsc --noEmit` | Generates route types and runs TypeScript type checking |
| `test` | `vitest run` | Runs test suites using Vitest |

---

## 4. Compiling the C# Launchers (Windows Developers)

If modifying the desktop utilities in `apps/launcher`:
```powershell
cd apps/launcher

# Build DreamDental Launcher
dotnet publish DreamDental.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o ../pub_dental

# Build DreamDental Setup Utility
dotnet publish DreamDentalSetup.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o ../pub_setup

# Build StopDreamDental Utility
dotnet publish StopDreamDental.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o ../pub_stop

# Build KillPort4000 Utility
dotnet publish KillPort4000.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o ../pub_killport4000
```

---

## 5. Coding Standards & Conventions

- **Frontend Architecture**: React functional components with React Hooks. Prefer Vanilla CSS tokens (`var(--primary)`, `var(--bg-card)`) over ad-hoc Tailwind utility classes for consistent branding.
- **RTL & Internationalization**: Always wrap user-facing text with `t("...")` from `useLanguage()`. Test in both English (`en`) and Arabic (`ar`) modes.
- **API Controllers**: Keep database logic parameterized using tagged template literals (`sql`...``) to prevent SQL injection vulnerabilities.
- **Audit Logging**: Any mutating action (`POST`, `PUT`, `DELETE`) on clinical, financial, or staff entities must invoke `logAudit()` from `apps/web/src/app/api/utils/auth-helper.js`.
