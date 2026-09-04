# Technical Debt & Architecture Modernization Register

This document provides a prioritized inventory of identified technical debt, duplicate logic, and modernization tasks across the Dream Dental codebase.

---

## 1. Technical Debt Prioritization Matrix

```mermaid
quadrantChart
    title Technical Debt Priority
    x-axis Low Effort --> High Effort
    y-axis Low Impact --> High Impact
    quadrant-1 Strategic Refactoring
    quadrant-2 Immediate Quick Wins
    quadrant-3 Low Priority Housekeeping
    quadrant-4 Long-Term Architectural Evolution
    "LAN HTTPS / TLS": [0.65, 0.90]
    "Remove Legacy Auth.js Dev Shims": [0.20, 0.70]
    "API Rate Limiting": [0.35, 0.80]
    "Centralize Translation Engine": [0.30, 0.60]
    "Keyset Pagination for Patients": [0.70, 0.75]
    "Consolidate Duplicate License Paths": [0.15, 0.40]
```

---

## 2. Priority 1: High Priority (Security & Architecture)

| ID | Module | Issue Description | Impact | Proposed Remediation |
|---|---|---|---|---|
| **DEBT-01** | `apps/web/__create` | **Legacy Auth.js & Create.xyz Development Shims**: The codebase contains boilerplate files (`apps/web/src/__create/@auth`, `apps/web/src/app/__create/social-dev-shim`, `check-social-secrets`) from early development scaffolding that are no longer used by the active custom session system. | Increases attack surface and bundle clutter | Remove legacy shim directories and simplify `route-builder.ts` route registration. |
| **DEBT-02** | `api/auth/login` | **Missing Brute-Force Rate Limiting**: The login endpoint lacks IP or user rate limiting, making it vulnerable to brute-force attempts on local clinic networks. | Security risk | Introduce in-memory or Redis-based rate limiting middleware (e.g. `express-rate-limit` / Hono rate limiter). |
| **DEBT-03** | Server Transport | **Unencrypted LAN HTTP Communication**: Communication on port 4000/80 across the clinic Wi-Fi is plaintext HTTP. | Security risk | Provide automated self-signed TLS or local CA certificate support in the launcher. |

---

## 3. Priority 2: Medium Priority (Maintainability & Code Quality)

| ID | Module | Issue Description | Impact | Proposed Remediation |
|---|---|---|---|---|
| **DEBT-04** | `apps/web/src/app/api` | **Redundant Dynamic Schema Checks**: Multiple API routes invoke `ensureInvoiceItemSchema()` or `ensureBundleWorkflowSchema()` on every single request. | Minor latency penalty per request | Execute schema validation once on server startup rather than on every HTTP request. |
| **DEBT-05** | `apps/web/src/locales` | **Hardcoded Strings in Deep Components**: While 300+ strings are translated in `translations.js`, some newer modals contain inline English strings. | Incomplete Arabic localization in edge dialogs | Audit all components and ensure 100% of user-facing text passes through `t("key")`. |
| **DEBT-06** | `apps/web/src/app/utils` | **Duplicate License File Paths**: License path candidate definitions are repeated in `license-file.js` across multiple functions. | Code duplication | Centralize candidate path resolution into a single helper function. |

---

## 4. Priority 3: Low Priority (Optimization & Housekeeping)

| ID | Module | Issue Description | Impact | Proposed Remediation |
|---|---|---|---|---|
| **DEBT-07** | `xray-viewer` | **Full-Resolution X-Ray Transfers**: High-resolution 40MB radiographs are loaded directly in list thumbnails. | Higher LAN network utilization | Generate 500px thumbnail previews on upload and load full-resolution images only on canvas zoom. |
| **DEBT-08** | `patients/page.jsx` | **Offset SQL Pagination**: Patient list uses `LIMIT ... OFFSET ...`, which degrades on databases with >100,000 records. | Query latency on large historical archives | Refactor to cursor-based / keyset pagination (`WHERE id < :last_id`). |
