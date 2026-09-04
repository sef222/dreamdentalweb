# Performance Profile & Optimization Guide

This document details the performance characteristics, database indexing, caching strategies, and optimization recommendations for Dream Dental.

---

## 1. Performance Architecture & Benchmarks

```mermaid
flowchart LR
    subgraph Client_Optimization ["Client-Side Performance"]
        QueryCache["TanStack Query & In-Memory TTL Cache (5 min)"]
        DebouncedSearch["Debounced Input (300ms)"]
        SVGMap["Optimized SVG Tooth Charting (React.memo)"]
    end

    subgraph Backend_Optimization ["Server & Gateway Performance"]
        FastHono["Hono Edge Router (<1ms dispatch)"]
        AsyncALS["AsyncLocalStorage Request Tracing"]
        GzipStatic["Static Asset Caching (max-age=1yr)"]
    end

    subgraph Database_Optimization ["PostgreSQL & Driver Performance"]
        NeonPool["Serverless Connection Pool"]
        BTreeIndex["Composite B-Tree Performance Indexes"]
        AggregateSubqueries["Single-Query Aggregations (COALESCE/SUM)"]
    end

    Client_Optimization --> Backend_Optimization
    Backend_Optimization --> Database_Optimization
```

---

## 2. Database Performance & Indexing Analysis

### Composite Index Design
The schema in `apps/web/db/schema.sql` establishes 40+ indexes specifically targeting high-frequency operational lookups:
- `idx_dental_patients_active_updated`: `(is_active, updated_at DESC)` allows instantaneous sorting of active patient lists without full table scans.
- `idx_dental_appointments_dentist_sched`: `(dentist_id, scheduled_at)` accelerates daily calendar rendering for individual providers.
- `idx_dental_invoices_patient_status`: `(patient_id, status)` optimizes patient ledger and balance computations.
- `idx_dental_audit_logs_entity_lookup`: `(entity_type, entity_id, created_at DESC)` ensures audit history on patient and invoice dossiers loads in sub-10ms.

### Elimination of N+1 Query Antipatterns
In `GET /api/financial/invoices` and `GET /api/patients`, aggregate patient balances and payment totals are calculated in a **single SQL query** using correlated subqueries rather than iterating over rows in Node.js:
```sql
SELECT i.*,
  COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0) as paid_amount,
  p.first_name || ' ' || p.last_name as patient_name,
  u.first_name || ' ' || u.last_name as created_by_name
FROM dental_invoices i
LEFT JOIN dental_patients p ON i.patient_id = p.id
LEFT JOIN dental_users u ON i.created_by = u.id;
```

---

## 3. Frontend Rendering & Caching Profile

### 1. In-Memory Client Cache (`apps/web/src/utils/cache.js`)
- `cachedFetch(url, ttlMs)` caches non-mutating read responses in memory (e.g. `/api/auth/me` has a 5-minute TTL).
- Mutating operations invoke `clearCache()` to immediately invalidate stale data across all UI components.

### 2. Search Debouncing
Global search in `AppLayout.jsx` uses a **300ms debounce timer**, preventing unnecessary API requests while typing patient names or file numbers.

### 3. Component Memoization
Key UI components (`Card`, `Button`, `Badge`, `Input`, `Select`, `SearchableSelect` in `ui.jsx`) are wrapped in `React.memo` to prevent re-renders when sibling state updates.

---

## 4. Performance Audit & Optimization Opportunities

| Component / Area | Current State | Potential Bottleneck | Recommended Optimization |
|---|---|---|---|
| **License Heartbeat** | Ping every 5 minutes (reduced from 20s) | Minor network overhead | Maintained at 5 min with 7-day local cache fallback. |
| **DICOM / High-Res X-Rays** | Served directly via Node stream | Large 40MB+ uncompressed scans can slow LAN transfers | Pre-generate downscaled JPEG thumbnails (e.g. 500px) for rapid list rendering. |
| **Patient List Pagination** | SQL `LIMIT 20 OFFSET X` | Offset degradation on 100,000+ patient records | Implement keyset cursor pagination (`WHERE id < last_id ORDER BY id DESC`) for massive clinic archives. |
| **Bundle Size** | React Router v7 bundled with Tree-shaking | Initial client bundle includes full chart assets | Enable dynamic route chunking and lazy-loading for heavier views (`xray-viewer`, `reports`). |
