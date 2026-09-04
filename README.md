# Dream Dental — Practice Management & Clinical Charting System

Dream Dental is a specialized, local-first electronic dental record (EDR), practice management, and clinical charting platform designed for dental clinics and polyclinics.

---

## 📖 Complete Technical & Product Documentation

The complete, production-grade technical and product documentation suite is available in the [`docs/`](docs/README.md) directory:

### Architecture & System Foundations
- [**Master Documentation Index (`docs/README.md`)**](docs/README.md) — System overview, technology matrix, and navigation hub.
- [**System Architecture (`docs/architecture.md`)**](docs/architecture.md) — Multi-layer architecture, networking, port routing, and runtime boundaries.
- [**Repository Structure (`docs/repository-structure.md`)**](docs/repository-structure.md) — Exhaustive directory map, module boundaries, and file responsibilities.
- [**Multi-Clinic & Tenancy Model (`docs/multi-tenancy.md`)**](docs/multi-tenancy.md) — Database-per-clinic isolation and trust boundaries.
- [**Architecture Decision Records (`docs/adr/README.md`)**](docs/adr/README.md) — 10 architectural decisions (Postgres, Hono, C# Job Objects, mDNS).

### Security, Auth & Licensing
- [**Authentication & Session Management (`docs/authentication.md`)**](docs/authentication.md) — Stateful Bearer tokens, cookies, and multi-device isolation.
- [**Authorization & RBAC Matrix (`docs/authorization.md`)**](docs/authorization.md) — 5 default roles, 23 permissions, and server enforcement.
- [**Hardware-Bound Licensing (`docs/licensing.md`)**](docs/licensing.md) — Windows MachineGuid binding and 7-day offline cryptographic cache.
- [**Security Architecture & Risk Assessment (`docs/security.md`)**](docs/security.md) — Implemented controls vs recommended hardening.

### Clinical & Financial Workflows
- [**Clinical Data & Workflows (`docs/clinical-data.md`)**](docs/clinical-data.md) — Patient charts, FDI tooth notation, treatment planning, and lab orders.
- [**Financial, Billing & Payroll (`docs/financial-system.md`)**](docs/financial-system.md) — Bundle discounting algorithms, invoices, doctor commissions, and payroll.
- [**File & Radiograph Storage (`docs/file-storage.md`)**](docs/file-storage.md) — Local `DreamDentalData` structure, DICOM support, and traversal prevention.
- [**UX Workflows & User Journeys (`docs/ux-workflows.md`)**](docs/ux-workflows.md) — End-to-end user journeys from registration to billing.

### Engineering, Operations & Troubleshooting
- [**Database Schema Reference (`docs/database.md`)**](docs/database.md) — Complete 42-table PostgreSQL reference, indexes, and constraints.
- [**REST API Catalog (`docs/api.md`)**](docs/api.md) — Exhaustive reference of all 65+ API endpoints.
- [**C# Windows Desktop Infrastructure (`docs/csharp-launcher.md`)**](docs/csharp-launcher.md) — Launchers, Setup GUI, Win32 Job Objects, and Inno Setup script.
- [**Configuration & Environment Variables (`docs/configuration.md`)**](docs/configuration.md) — Complete environment variable and config file reference.
- [**Developer Setup Guide (`docs/development.md`)**](docs/development.md) — Local environment setup, Bun runtime, and workflows.
- [**Production Deployment Guide (`docs/deployment.md`)**](docs/deployment.md) — Windows clinic installation and firewall setup.
- [**Testing Strategy & Test Suites (`docs/testing.md`)**](docs/testing.md) — Vitest setup and 12 recommended regression suites.
- [**Performance Profile & Tuning (`docs/performance.md`)**](docs/performance.md) — Indexing review, query optimizations, and caching.
- [**Backup & Disaster Recovery (`docs/backup-recovery.md`)**](docs/backup-recovery.md) — Backup procedures and disaster recovery playbooks.
- [**Troubleshooting & Diagnostics (`docs/troubleshooting.md`)**](docs/troubleshooting.md) — Diagnostic guides, error codes, and port fixes.
- [**Technical Debt Register (`docs/technical-debt.md`)**](docs/technical-debt.md) — Prioritized technical debt inventory.
- [**API / Database / UI Relationship Map (`docs/relationship-map.md`)**](docs/relationship-map.md) — Cross-reference matrix across all layers.
- [**Developer Quick Reference (`docs/developer-quick-reference.md`)**](docs/developer-quick-reference.md) — Cheat sheet of critical commands and paths.

### Design System, UI & Accessibility
- [**Visual Design System (`docs/ui-design-system.md`)**](docs/ui-design-system.md) — Color tokens, typography, and spacing scales.
- [**UI Component Inventory (`docs/ui-components.md`)**](docs/ui-components.md) — Reusable component library reference.
- [**Page-by-Page UI Specifications (`docs/ui-pages.md`)**](docs/ui-pages.md) — Visual and functional layout for all 22 views.
- [**Responsive & Mobile Behavior (`docs/responsive-design.md`)**](docs/responsive-design.md) — Breakpoints and mobile layout rules.
- [**RTL & Arabic Localization (`docs/rtl-arabic.md`)**](docs/rtl-arabic.md) — Arabic typography and RTL layout engine.
- [**UI Consistency Audit (`docs/ui-consistency-audit.md`)**](docs/ui-consistency-audit.md) — Consistency findings and visual defect register.
- [**Accessibility Audit (`docs/accessibility.md`)**](docs/accessibility.md) — WCAG 2.1 AA evaluation and keyboard navigation.
- [**Documentation Validation Report (`docs/validation-report.md`)**](docs/validation-report.md) — Final validation audit and verified facts.

---

## ⚡ Quick Start for Developers

1. Clone the repository and copy the environment file:
   ```bash
   cp apps/web/.env.example apps/web/.env
   ```
2. Configure your PostgreSQL connection string in `apps/web/.env`:
   ```env
   DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
   ```
3. Install dependencies and initialize the database schema:
   ```bash
   cd apps/web
   bun install
   bun run db:init
   ```
4. Start the development server:
   ```bash
   bun run dev
   ```
   Open `http://localhost:4000` in your browser.
