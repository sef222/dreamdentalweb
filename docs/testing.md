# Testing Strategy & Test Suites

This document outlines the testing infrastructure of Dream Dental, existing unit tests, and the comprehensive regression test matrix required for clinical reliability.

---

## 1. Test Infrastructure Overview

- **Test Runner**: [Vitest](https://vitest.dev/) (`vitest` v3.2.4)
- **DOM Simulation**: `jsdom` (v26.1.0)
- **Testing Library**: `@testing-library/react` (v16.3.0) & `@testing-library/jest-dom` (v6.6.4)
- **Configuration File**: `apps/web/vitest.config.ts`

### Running Existing Tests
```bash
cd apps/web
bun run test
# Alternatively: npx vitest run
```

---

## 2. Existing Test Coverage

Current automated test suites in `apps/web/test/` focus primarily on:
- Procedure pricing calculations and bundle discounting algorithms (`procedure-pricing.test.js`).
- Working hours and attendance grace period calculations (`working-hours.test.js`).
- Database health connection mocks.

---

## 3. Recommended Regression Test Suite Matrix

Due to the critical nature of clinical healthcare records and billing accuracy, the following 12 regression test suites are recommended:

### Suite 1: Authentication & Token Lifecycle
- [ ] Valid credentials issue a 64-character token and set `dental_session` cookie.
- [ ] Invalid password returns HTTP 401 with generic error message.
- [ ] Inactive user (`is_active = false`) cannot log in and has existing sessions rejected.
- [ ] Expired token (`expires_at < NOW()`) triggers automatic redirect to `/login`.
- [ ] Logout deletes token row from `dental_sessions` and clears client cookie.

### Suite 2: RBAC & Permission Enforcement
- [ ] Administrator bypasses all permission checks.
- [ ] Receptionist cannot access `/api/dental-chart` or `/api/users` (HTTP 403).
- [ ] Dentist cannot access `/api/settings/database` or `/api/settings/reset` (HTTP 403).
- [ ] Office Manager can view financial data and lab orders but cannot edit dental charts.
- [ ] Modifying role permissions in database takes effect on subsequent API requests.

### Suite 3: Multi-Device & Concurrent Sessions
- [ ] User A logging in on Device 1 creates Session Token 1.
- [ ] User A logging in on Device 2 creates Session Token 2.
- [ ] User A logging out on Device 1 invalidates only Session Token 1; Device 2 remains active.
- [ ] Two distinct staff members operating concurrently on the same LAN server maintain completely isolated `sessionStorage` profiles.

### Suite 4: Hardware Licensing & Offline Grace Period
- [ ] First-time activation binds code to host `MachineGuid` and writes `%APPDATA%\DreamDental\license.txt`.
- [ ] Attempting to activate an already-claimed code on a different machine fails (HTTP 400).
- [ ] Offline simulation: when database is unreachable, server verifies local SHA-256 cache (`license_cache.json`) and permits operation within 7 days.
- [ ] Expired offline cache (> 7 days) triggers `LicenseLockModal`.
- [ ] Manipulating `license_cache.json` signature triggers validation failure and lock.

### Suite 5: Patient Creation & Unique File Numbers
- [ ] Sequential file numbers allocate atomically (`PAT-0001`, `PAT-0002`).
- [ ] Concurrent patient creation requests do not collide on unique constraint `idx_dental_patients_file_number`.
- [ ] Creating patient initializes empty `dental_medical_history` with array defaults.
- [ ] Soft deletion (`DELETE /api/patients/:id`) flags `is_active = false` without cascading deletions to invoices.

### Suite 6: Interactive Dental Charting
- [ ] Adding a condition to Tooth 16 (MOD) creates row in `dental_chart_entries`.
- [ ] Deleting a charted condition deletes the specific entry without affecting other teeth.
- [ ] Chart supports both permanent (11–48) and primary teeth (51–85).

### Suite 7: Procedure Bundling & Discount Calculations
- [ ] Percentage bundle discount calculates correctly across all itemized procedures.
- [ ] Fixed bundle discount prorates accurately by line item proportion.
- [ ] Manual price override on line item 1 preserves custom rate while discounting line item 2.
- [ ] Deleting a bundle item recalculates total and taxes.

### Suite 8: Invoicing, Partial Payments & Old Balances
- [ ] Creating invoice marks unbilled procedures `is_invoiced = true`.
- [ ] Recording partial payment updates invoice `paid_amount` and sets status `partial`.
- [ ] Paying remaining balance sets invoice status `paid`.
- [ ] Patient outstanding balance accurately aggregates all unpaid invoices while excluding `cancelled` invoices.

### Suite 9: Staff Attendance & Overtime Grace Engine
- [ ] Clocking in within 15 minutes of `shift_start` sets `is_late = false`.
- [ ] Clocking in after 15 minutes of `shift_start` sets `is_late = true`.
- [ ] Clocking out after `shift_end` calculates accurate `overtime_minutes`.
- [ ] Manager override records `overridden_by` and audit log entry.

### Suite 10: Radiograph Uploads & File Security
- [ ] Uploading `.jpg`, `.png`, and `.dcm` files under 50MB succeeds and stores file in `DreamDentalData/Patients/<id>/xrays/`.
- [ ] Uploading forbidden extension (e.g. `.exe`, `.js`) is rejected with HTTP 400.
- [ ] Path traversal query `GET /api/files?path=../../windows/system.ini` is rejected with HTTP 403 Forbidden.
- [ ] Deleting X-ray removes database row and physically unlinks file from disk.

### Suite 11: Offline Mutation Queue & Network Sync
- [ ] Mutating API request during offline state queues action in `localStorage`.
- [ ] Reconnecting fires automatic replay queue and displays Sonner toast notification.
- [ ] Optimistic responses prevent frontend UI form lockup.

### Suite 12: Mobile & Tablet Responsiveness
- [ ] Viewport at 375px displays TopAppBar and collapsible navigation drawer.
- [ ] Tables at <768px convert to card stack view via `.responsive-table`.
- [ ] Touch targets on buttons and inputs measure at least 44px on mobile devices.
