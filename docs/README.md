# Dream Dental — Complete Technical & Product Documentation

Welcome to the authoritative technical and product documentation suite for **Dream Dental**, an electronic dental record (EDR), practice management, and clinical charting platform designed for dental clinics.

> [!IMPORTANT]
> **Documentation Integrity & Grounding**  
> Every document in this repository is derived from direct inspection of the live source code (`apps/web`, `apps/launcher`, `shared`, database schemas, and migration engines). Features, permissions, and security controls are explicitly classified by their actual implementation status:
> - **[Implemented]**: Confirmed active in source code.
> - **[Partially Implemented]**: Code exists with partial functionality or incomplete enforcement.
> - **[Not Implemented]**: Architectural gaps or features not present in current codebase.
> - **[Recommended]**: Proposed production hardening or best practices.
> - **[Unknown / Needs Confirmation]**: Unverifiable without external server/infrastructure context.

---

## 1. System Overview

Dream Dental is a specialized, local-first dental practice management system tailored for private dental practices, polyclinics, and oral surgery centers. The platform pairs a desktop Windows service manager with a modern web application, enabling multi-device clinical operations across a local area network (LAN) while persisting records to PostgreSQL.

### Core Capabilities
- **Patient Record Management**: Demographic records, multiple phone numbers, addresses, medical history checklists (allergies, chronic illnesses, medications), dental history, and family accounts (`dental_families`).
- **Interactive Dental Charting**: Visual adult/pediatric tooth map (FDI numbering system, teeth 11–48 and primary teeth 51–85) tracking conditions (caries, missing, crown, endodontic, implant) per tooth and surface.
- **Clinical Procedures & Bundling**: Standard procedure catalog with categories, customizable bundles with fixed/percentage discounts, and procedure-specific material tracking.
- **Treatment Planning & Estimation**: Multi-item treatment plan generation, approval tracking, bundle pricing computation, and direct conversion to invoices.
- **Appointment Scheduling**: Multi-chair, multi-doctor calendar with duration management, status workflows (`scheduled`, `completed`, `cancelled`, `no_show`), and unbilled service tracking.
- **Financial & Invoicing**: Comprehensive invoice creation with bundle discounting, tax computation, multi-method payment recording (`cash`, `card`, `transfer`), and patient balance tracking.
- **Staff Attendance & Payroll**: Clock-in/out tracking with grace period calculations, manager override reviews, doctor commission tracking, and monthly payroll sheet generation.
- **Local Radiograph & Imaging Storage**: Patient X-ray upload, DICOM and image viewer, storage sandboxing under `DreamDentalData/`, and metadata tracking.
- **Hardware-Bound Licensing**: Node-locked licensing validated against Windows `MachineGuid`, with a 7-day cryptographic offline cache grace period.
- **Multi-Device Clinic Networking**: Integrated mDNS broadcast (`dreamdental.local`), Node.js internal port 80 proxy, and QR code pairing for tablets and mobile devices.

### Primary Architecture & Stack
```mermaid
graph TD
    subgraph Client_Devices ["Client Devices (LAN)"]
        BrowserDesktop["Desktop Browser (Chrome / Edge)"]
        TabletMobile["Tablet / Mobile Device (Safari / Chrome)"]
    end

    subgraph Host_Machine ["Windows Host Clinic Machine"]
        Launcher["C# Win32 Launcher (DreamDental.exe)"]
        Proxy["Internal HTTP Reverse Proxy (Port 80)"]
        Mdns["mDNS Responder (dreamdental.local:5353)"]
        WebServer["Hono Web Server / Node Runtime (Port 4000)"]
        ReactApp["React Router v7 + Tailwind CSS UI"]
        LocalStorage["Local File Storage (DreamDentalData/)"]
    end

    subgraph External_Cloud ["Cloud Infrastructure"]
        PostgresDB[("Clinic PostgreSQL Database (Neon / Self-Hosted)")]
        LicenseDB[("Central License Database (licenses table)")]
    end

    BrowserDesktop -->|HTTP :80 or :4000| WebServer
    TabletMobile -->|HTTP dreamdental.local / LAN IP| Proxy
    Proxy -->|Forward 127.0.0.1:4000| WebServer
    Launcher -->|Manages Process Tree via Job Objects| WebServer
    Mdns -.->|Broadcasts LAN IP| TabletMobile
    WebServer -->|React SSR & API Handlers| ReactApp
    WebServer -->|Local FS Read/Write| LocalStorage
    WebServer -->|TLS Connection Pooling| PostgresDB
    WebServer -->|Periodic License Check| LicenseDB
```

### Technology Matrix
| Domain | Technologies Used | Notes |
|---|---|---|
| **Frontend UI** | React 18.2, React Router 7.6, Tailwind CSS 3/4, Lucide Icons, Emotion/styled-jsx | Client-rendered SPA with React Router routing and `@tanstack/react-query` cache |
| **Backend / API** | Hono 4.12, Node.js / Bun Runtime, `react-router-hono-server` | High-performance edge/node HTTP framework hosting SSR and REST API endpoints |
| **Database** | PostgreSQL 15+, `@neondatabase/serverless` pool/client, WebSocket driver | Relational schema with 42 tables, composite performance indexes, and foreign keys |
| **Authentication** | Argon2 / bcryptjs, custom session tokens in `dental_sessions` table | 30-day session expiry, stored in `sessionStorage` and `dental_session` cookie |
| **Desktop Launcher** | C# .NET WinForms / Console, Win32 Job Objects, netstat process killer | Auto-discovers Bun, allocates ports, configures firewall rules & portproxy |
| **Local Networking** | `multicast-dns` (mDNS), Node `http` port 80 proxy, netsh firewall | Resolves `dreamdental.local` across clinic WiFi without router configuration |
| **File Storage** | Local Windows Filesystem (`DreamDentalData/Patients/<id>/xrays/`) | Sanitized path resolution, 50MB file size limits, MIME type validation |

---

## 2. Documentation Map

The documentation is organized into focused, modular specifications:

### Architecture & System Foundations
1. [**System Architecture (`docs/architecture.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/architecture.md) — Comprehensive technical architecture, runtime layers, network boundaries, and port routing.
2. [**Repository Structure (`docs/repository-structure.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/repository-structure.md) — Complete file tree, module responsibilities, dependencies, and code relationships.
3. [**Multi-Tenancy & Clinic Isolation (`docs/multi-tenancy.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/multi-tenancy.md) — Single-tenant-per-database clinic model, cross-clinic isolation, and data boundaries.
4. [**Architecture Decision Records (`docs/adr/README.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/adr/README.md) — 10 architectural decisions (Hono, React Router, Neon driver, Job Objects, C# launcher).

### Security, Auth & Licensing
5. [**Authentication & Session Management (`docs/authentication.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/authentication.md) — Token creation, multi-device independence, session lifecycle, and credential verification.
6. [**Authorization & RBAC Matrix (`docs/authorization.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/authorization.md) — 5 default roles, 23 granular permissions, permission inheritance, server vs client enforcement.
7. [**Hardware-Bound Licensing (`docs/licensing.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/licensing.md) — Windows MachineGuid binding, atomic SQL activation, 7-day SHA-256 offline cache.
8. [**Security Architecture (`docs/security.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/security.md) — Implemented controls, vulnerability assessment, secret management, and compliance readiness.

### Clinical & Financial Workflows
9. [**Clinical Data & Workflows (`docs/clinical-data.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/clinical-data.md) — Patient charts, dental notation, treatment planning, appointment scheduling, and lab orders.
10. [**Financial, Billing & Payroll (`docs/financial-system.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/financial-system.md) — Bundle discounting algorithms, invoice itemization, doctor commissions, attendance & payroll.
11. [**File & Radiograph Storage (`docs/file-storage.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/file-storage.md) — Directory structure, DICOM support, file size limits, traversal prevention.
12. [**UX Workflows & User Journeys (`docs/ux-workflows.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/ux-workflows.md) — Step-by-step user interactions from UI trigger to database commit.

### Engineering & Operations
13. [**Database Schema Reference (`docs/database.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/database.md) — Complete 42-table PostgreSQL reference, indexes, foreign keys, and migration scripts.
14. [**API Reference Catalog (`docs/api.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/api.md) — Exhaustive catalog of all 65+ API endpoints with methods, schemas, and error codes.
15. [**C# Windows Desktop Infrastructure (`docs/csharp-launcher.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/csharp-launcher.md) — Launcher, Setup GUI, Stop utility, Job Object management, and Inno Setup script.
16. [**Configuration & Environment (`docs/configuration.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/configuration.md) — Environment variables, server/client safety, config files (`database.json`, `license.txt`).
17. [**Developer Setup Guide (`docs/development.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/development.md) — Local environment bootstrapping, runtime options, development server, and scripts.
18. [**Production Deployment Guide (`docs/deployment.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/deployment.md) — Windows PC deployment, Inno Setup installer packaging, and LAN firewall configuration.
19. [**Testing Strategy & Test Suites (`docs/testing.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/testing.md) — Vitest configuration, existing test coverage, and 12 recommended regression suites.
20. [**Performance Profile & Tuning (`docs/performance.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/performance.md) — Connection pooling, indexing review, bundle sizes, query latency, and optimization targets.
21. [**Backup & Disaster Recovery (`docs/backup-recovery.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/backup-recovery.md) — Postgres dump strategies, media filesystem replication, and disaster recovery playbooks.
22. [**Troubleshooting & Diagnostics (`docs/troubleshooting.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/troubleshooting.md) — Diagnostic decision trees, error codes, port conflict resolution, and DB fixes.
23. [**Technical Debt Register (`docs/technical-debt.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/technical-debt.md) — Prioritized register of architectural debt, duplicate logic, and modernization tasks.
24. [**API / Database / UI Relationship Map (`docs/relationship-map.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/relationship-map.md) — Cross-reference matrix tracing every UI view to API routes and database tables.
25. [**Developer Quick Reference (`docs/developer-quick-reference.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/developer-quick-reference.md) — Cheat sheet of critical CLI commands, paths, default ports, and route definitions.

### Frontend, Design System & Accessibility
26. [**Visual Design System (`docs/ui-design-system.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/ui-design-system.md) — Color tokens, typography standards, spacing scales, borders, shadows, and animations.
27. [**UI Component Inventory (`docs/ui-components.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/ui-components.md) — Props, variants, and behavior of core UI components (`Card`, `Button`, `ToothMap`, etc.).
28. [**Page-by-Page UI Specifications (`docs/ui-pages.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/ui-pages.md) — Layout, sections, empty states, and error states for all 22 application routes.
29. [**Responsive & Mobile Behavior (`docs/responsive-design.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/responsive-design.md) — Responsive breakpoints (320px to desktop), mobile drawer navigation, and table stacking.
30. [**RTL & Arabic Localization (`docs/rtl-arabic.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/rtl-arabic.md) — Bidirectional layout engine, Arabic font typography (`IBM Plex Sans Arabic`), and translations.
31. [**UI Consistency Audit (`docs/ui-consistency-audit.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/ui-consistency-audit.md) — Audit of visual variations, design inconsistencies, and identified visual defects.
32. [**Accessibility Audit (`docs/accessibility.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/accessibility.md) — WCAG 2.1 AA evaluation, keyboard navigation, ARIA attributes, contrast ratios, and touch targets.
33. [**Documentation Audit & Validation (`docs/validation-report.md`)**](file:///c:/Users/seifs/Downloads/anything/docs/validation-report.md) — Final validation audit, verification results, confirmed unknowns, and contradictions register.
