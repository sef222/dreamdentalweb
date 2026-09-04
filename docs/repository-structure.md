# Repository Structure Reference

This document details the exact directory structure, component boundaries, and file responsibilities across the Dream Dental codebase.

---

## 1. Top-Level Directory Tree

```
anything/
├── .agents/                    # Tool configurations and AI assistant definitions
├── .vscode/                    # Editor settings and launch configurations
├── apps/                       # Primary applications and launcher sources
│   ├── launcher/               # C# .NET desktop launcher and setup tools
│   ├── pub_dental/             # Compiled win-x64 launcher artifacts
│   ├── web/                    # React Router v7 + Hono web application & backend
│   ├── win-x64/                # Release binary distribution folder
│   ├── DreamDental.exe         # Root launcher executable
│   ├── DreamDentalSetup.exe    # Root setup utility executable
│   ├── StopDreamDental.exe     # Root stop utility executable
│   ├── KillPort4000.exe        # Root port 4000 cleanup tool
│   ├── dreamdental launcher.iss# Inno Setup Windows installer compiler script
│   ├── HOWTO.md                # Legacy developer guide
│   ├── license.txt             # Active installation license code
│   └── license_cache.json      # Offline cryptographic license cache
├── docs/                       # Complete project documentation suite
├── shared/                     # Cross-application shared TypeScript utilities
│   └── design-mode.ts          # UI design mode flag definition
├── generate-assets.mjs         # Asset generation script
├── Run-Diagnostics.ps1         # Windows PowerShell health and networking diagnostic script
├── check-constraints.js        # DB constraint diagnostic script
├── check-users.js              # User table verification script
├── test-db.js                  # Database connectivity test script
└── README.md                   # Repository landing page
```

---

## 2. Web Application (`apps/web`) Structure

The web application contains both the React frontend and the Hono backend server:

```
apps/web/
├── __create/                   # Hono server entry, dynamic route builder, & adapters
│   ├── index.ts                # Main Hono server, HTTP proxy (:80), mDNS init, & error handlers
│   ├── route-builder.ts        # Auto-discovers and registers API routes from src/app/api
│   ├── adapter.ts              # Neon database adapter for Auth.js
│   ├── get-html-for-error-page.ts # HTML error template renderer
│   ├── is-auth-action.ts       # Auth route regex matcher
│   └── useDevServerHeartbeat.ts# Development server WebSocket heartbeat hook
├── data/                       # Local server configuration (Git-ignored)
│   └── database.json           # Runtime database URL configuration storage
├── db/
│   └── schema.sql              # Master PostgreSQL schema definition (42 tables, seeds, indexes)
├── public/                     # Static client assets (favicons, manifest, images)
├── scripts/                    # Database and operational maintenance scripts
│   ├── init-db.mjs             # Executes schema.sql against configured DATABASE_URL
│   ├── reset-db.mjs            # Drops all dental_* tables and re-initializes
│   ├── seed.mjs                # Populates realistic mock clinical and financial records
│   └── wipe-db.mjs             # Truncates all transactional tables
├── src/
│   ├── app/                    # React Router routes and page components
│   │   ├── +types/             # Generated route type definitions
│   │   ├── activate/           # License activation UI page
│   │   ├── api/                # 65+ REST API route endpoints
│   │   ├── appointments/       # Appointment calendar & scheduling UI
│   │   ├── attendance/         # Staff attendance logs & clock-in/out UI
│   │   ├── audit/              # System audit log viewer UI
│   │   ├── dashboard/          # Clinic overview metrics and quick widgets
│   │   ├── dental-chart/       # Interactive visual tooth charting UI
│   │   ├── financial/          # Invoices, payments, receipts, & financial summary
│   │   ├── inventory/          # Supplies, stock counts, & transaction history
│   │   ├── labs/               # Lab order tracking & delivery management
│   │   ├── login/              # User authentication & initial admin setup UI
│   │   ├── patients/           # Patient list, registration, & detailed profile views
│   │   ├── payroll/            # Monthly payroll calculation & commission management
│   │   ├── procedures/         # Procedure catalog, templates, and pricing bundles
│   │   ├── reports/            # Operational & revenue analytics dashboard
│   │   ├── settings/           # Clinic metadata, chairs, and system configuration
│   │   ├── treatment-plans/    # Multi-step treatment plans & cost estimations
│   │   ├── users/              # Staff management, roles, and attendance settings
│   │   ├── xray-viewer/        # Radiograph viewing and inspection interface
│   │   ├── entry.client.tsx    # React client-side hydrate entry point
│   │   ├── entry.server.tsx    # React Router server-side render entry point
│   │   ├── global.css          # Core CSS design tokens, animations, and responsive utilities
│   │   ├── root.tsx            # Root layout wrapper, ErrorBoundary, language & screenshot listener
│   │   └── routes.ts           # Dynamic route tree generator from folder structure
│   ├── components/             # Reusable UI component library
│   │   ├── AppLayout.jsx       # Main application shell (header, sidebar wrapper, search bar)
│   │   ├── AttendanceToggle.jsx# Header quick clock-in/clock-out button
│   │   ├── ConnectDevicesModal.jsx # QR code modal for mobile/tablet pairing
│   │   ├── CustomToothIcon.jsx # Custom SVG tooth brand icon
│   │   ├── LicenseActivationModal.jsx # Mandatory modal when license is missing
│   │   ├── LicenseLockModal.jsx# Heartbeat lock modal on network loss
│   │   ├── MedicalDeclarationPrint.jsx # Printable Arabic/English medical declaration sheet
│   │   ├── OfflineSyncIndicator.jsx # Bottom status badge for queued offline mutations
│   │   ├── Sidebar.jsx         # Collapsible desktop sidebar & mobile slide-out drawer
│   │   ├── ToothMap.jsx        # Interactive SVG dental charting map (Adult & Pediatric)
│   │   ├── TopAppBar.jsx       # Mobile sticky top bar (<768px)
│   │   └── ui.jsx              # Universal UI primitives (Card, Button, Badge, Input, Select, etc.)
│   ├── hooks/                  # Custom React hooks
│   │   └── useLicenseHeartbeat.js # Periodic license verification and offline state detector
│   ├── lib/                    # Shared client/server core helpers
│   │   ├── auth.js             # Client-side auth storage, apiFetch wrapper, and offline queueing
│   │   └── mdnsService.ts      # Multicast DNS service initializer (dreamdental.local)
│   ├── locales/                # Internationalization translation files
│   │   └── translations.js     # English (en) and Arabic (ar) dictionary
│   └── utils/                  # Utility functions
│       ├── cache.js            # In-memory client query caching with TTL
│       ├── license-file.js     # License key and offline cache file I/O operations
│       ├── machine-id.js       # Windows MachineGuid hardware identifier extractor
│       ├── offlineQueue.js     # Offline mutation queue storage and sync dispatcher
│       ├── useKeyboardShortcuts.js # Global keyboard listener (Ctrl+N, Esc)
│       └── useLanguage.js      # React Context for Language, RTL direction, and translation helper
├── package.json                # Project dependencies and npm scripts
├── tailwind.config.js          # Tailwind CSS theme extensions and font mappings
├── tsconfig.json               # TypeScript compiler configuration
└── vite.config.ts              # Vite build setup, Hono plugins, and path aliases
```

---

## 3. Desktop Launchers (`apps/launcher`) Structure

```
apps/launcher/
├── DreamDentalLauncher.cs      # Primary launcher: process management, Job Objects, port handling
├── DreamDentalLauncher.csproj  # .NET project configuration for DreamDental.exe
├── DreamDentalSetup.cs         # Windows Forms setup GUI for database configuration and Bun installation
├── DreamDentalSetup.csproj     # .NET project configuration for DreamDentalSetup.exe
├── StopDreamDental.cs          # Emergency process termination tool for port 4000
├── StopDreamDental.csproj      # .NET project configuration for StopDreamDental.exe
├── KillPort4000.cs             # Standalone port 4000 netstat killer utility
├── KillPort4000.csproj         # .NET project configuration for KillPort4000.exe
└── app.manifest                # Windows UAC execution level manifest (asInvoker / requireAdministrator)
```

---

## 4. Module Relationship & Dependency Graph

| Module | Depends On | Dependent Modules |
|---|---|---|
| `__create/index.ts` | Hono, Node `http`, `mdnsService`, `route-builder` | Browser clients, LAN network |
| `route-builder.ts` | Vite `import.meta.glob`, Hono, `src/app/api/**` | `__create/index.ts` |
| `src/app/api/utils/sql.js` | `@neondatabase/serverless`, `data/database.json` | All API routes |
| `src/app/api/utils/auth-helper.js` | `sql.js`, `dental_sessions`, `dental_users` | All protected API routes |
| `src/lib/auth.js` | `src/utils/offlineQueue.js`, `sessionStorage` | All frontend API calls |
| `src/components/AppLayout.jsx` | `Sidebar.jsx`, `TopAppBar.jsx`, `useLicenseHeartbeat` | All UI pages (`src/app/**/page.jsx`) |
| `ToothMap.jsx` | Lucide icons, FDI tooth numbers | `dental-chart/page.jsx`, `patients/[id]/page.jsx` |
| `DreamDentalLauncher.cs` | Win32 API (`kernel32.dll`), `bun.exe`, `apps/web` | End-user desktop execution |
