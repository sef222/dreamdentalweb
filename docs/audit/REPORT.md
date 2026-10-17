# Comprehensive System & Codebase Audit Report: Dream Dental

**Audit Date**: October 13, 2026  
**Repository HEAD Commit**: `068b4c35a55173951aac160114750d02ed4ec68c`  
**Active Branch**: `feature/lab-order-plan-link`  
**Auditor**: Antigravity Automated Clinical & Architecture Safety Auditor  

---

## 1. Executive Summary

A comprehensive, app-wide, read-only architectural, security, clinical workflow, and financial audit was conducted across the entire Dream Dental codebase. The audit covered all 23 application routes, 119 API endpoints, 23 permissions, 418 UI interactive elements, 136 client-side API requests, 1,716 localized and user-facing strings, and full clinical/financial state transitions, including the newly introduced lab-order/treatment-plan linking engine on branch `feature/lab-order-plan-link`.

### Audit Metrics & Finding Counts

| Severity | Count | Primary Impact Areas |
| :--- | :---: | :--- |
| **HIGH** | **11** | Wrong doctor commission credits ($2,360 real mismatch), unlogged/unreversed financial commissions on cancellation, permission lockouts, unauthenticated software updater endpoints, patient financial leaks, lab cost leaks, orphan empty invoices, invoiced lab order mutations, inventory double-deductions, and invalid invoice statuses. |
| **MEDIUM** | **9** | Hardcoded role checks bypassing custom roles, unlogged sensitive deletions, 45 N+1 query patterns in loops, timezone discrepancies in revenue reporting, payroll boundary timestamp misalignment, unclosed commission lifecycle states, and disconnected patient profile workflows. |
| **LOW** | **266** | 20 raw enum displays, 28 hardcoded currency/locale strings, 46 empty catch blocks, 1 test file mirroring production code, 2 unlinked legacy redirect routes, and identical Arabic translations. |
| **TOTAL** | **286** | All cataloged in [`docs/audit/findings.json`](file:///c:/Users/seifs/Downloads/anything/docs/audit/findings.json). |

### Modules Covered
- **Patients** (`apps/web/src/app/patients`, `/api/patients`): Profile management, contact info, medical history, family grouping, timeline, unbilled items, and radiographs.
- **Appointments** (`apps/web/src/app/appointments`, `/api/appointments`): Chair scheduling, multi-procedure templates, working hours, conflict detection, material checking, and completion transitions.
- **Procedures** (`apps/web/src/app/procedures`, `/api/procedures`): Template catalog, bundle rules, category hierarchy, material formulas, and tiered pricing.
- **Treatment Plans** (`apps/web/src/app/treatment-plans`, `/api/treatment-plans`): Multi-stage planning, FDI tooth notation linking, procedure sequencing, cost estimations, and history logs.
- **Dental Chart** (`apps/web/src/app/dental-chart`, `/api/dental-chart`): Interactive 32/20-tooth SVG chart, surface state definitions, marker persistence, and clinical history.
- **Lab Orders** (`apps/web/src/app/labs`, `/api/labs`, `/api/utils/lab-orders-data.js`): Phase 1 & 2b lab order treatment plan linking, standalone orders, dispatch/delivery tracking, and financial protection rules.
- **Invoices & Payments** (`apps/web/src/app/financial`, `/api/financial`): Invoicing transactions, bundle discount recalculations, payment allocation waterfalls, and invoice status lifecycles.
- **Inventory** (`apps/web/src/app/inventory`, `/api/inventory`): Item catalog, SKU tracking, stock adjustments, minimum quantity alerts, and procedure material consumption.
- **Payroll & Commissions** (`apps/web/src/app/payroll`, `/api/commissions`): Doctor commission rate overrides, batch sync processing, attendance shift integration, and payroll sheets.
- **Attendance** (`apps/web/src/app/attendance`, `/api/attendance`): Clock-in/out, late tolerance thresholds, 14-hour auto-close guards, and manager overrides.
- **X-Rays & Imaging** (`apps/web/src/app/xray-viewer`, `/api/files/xrays`): Radiograph uploads, MIME/extension whitelisting, directory traversal boundaries, and DICOM viewport rendering.
- **Reports & Analytics** (`apps/web/src/app/reports`, `/api/reports`): Daily revenue dashboards, procedure frequency analytics, and financial summaries.

### Limitations & Scope Exclusions
- **Database Scope**: SELECT queries were executed strictly against the local demo Neon PostgreSQL instance. No mutating handlers were invoked against live databases; all mutating logic was verified statically.
- **Credential & Secret Protection**: No `.env`, secret keys, or customer PII were accessed or printed. Patient names were omitted; only IDs and aggregate counts are reported.
- **Packaging/Dependency Scanning**: The project relies on `bun.lock` without a traditional `package-lock.json` or external security scanner plugin in `bunfig.toml`. A standard `npm audit` could not be executed without generating a package-lock.

---

## 2. High & Medium Findings Register

| ID | Category | Sev | Status | File:Line | Description | Evidence / Reproduction Reference | Fix Size |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **FINDING-01** | FINANCIAL | **HIGH** | CONFIRMED | [`apps/web/src/app/api/commissions/sync/route.js:100`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L100) | Invoiced lab orders credit invoice creator instead of assigned doctor ($2,360 misattribution in demo DB). | Orders #1 & #230 assigned to Doctor #2 credited Doctor #1 in commission records #36 & #38 via `inv.created_by` fallback. | M |
| **FINDING-02** | FINANCIAL | **HIGH** | CONFIRMED | [`apps/web/src/app/api/financial/invoices/route.js:513`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/financial/invoices/route.js#L513) | Cancelling an invoice unlinks items but never reverses or deletes paid doctor commissions. | Transaction resets `is_invoiced` but omits `dental_doctor_commissions`; doctor retains unearned commission. | S |
| **FINDING-03** | PERMISSIONS | **HIGH** | CONFIRMED | [`apps/web/src/app/api/commissions/[id]/route.js:6`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/%5Bid%5D/route.js#L6) | `DELETE /api/commissions/:id` checks non-existent permission `financial_management`, locking out non-admins. | `financial_management` not defined in `schema.sql`; only Admin bypass succeeds; Office Manager gets 403. | S |
| **FINDING-04** | SECURITY | **HIGH** | CONFIRMED | [`apps/web/src/app/api/updates/install/route.ts:3`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/updates/install/route.ts#L3) | Software updater routes (`/api/updates/*`) have zero authentication or permission checks. | Any unauthenticated client on LAN can POST to `/api/updates/install` or change channel to beta. | S |
| **FINDING-05** | PRIVACY | **HIGH** | CONFIRMED | [`apps/web/src/app/api/patients/[id]/route.js:21`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/patients/%5Bid%5D/route.js#L21) | `GET /api/patients/:id` leaks complete patient balance figures to roles lacking `view_financial`. | Response includes `total_outstanding`, `total_billed`, `total_paid` directly to Dental Assistants. | S |
| **FINDING-06** | PRIVACY | **HIGH** | CONFIRMED | [`apps/web/src/app/api/appointments/route.js:109`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/appointments/route.js#L109) | `GET /api/appointments` leaks internal lab production cost (`cost`) to users with `view_appointments`. | Returns `lo.cost` and `ap.cost` without checking `view_financial`. (Correctly sanitized in `/api/labs`). | S |
| **FINDING-07** | INTEGRITY | **HIGH** | CONFIRMED | [`apps/web/src/app/api/financial/invoices/route.js:99`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/financial/invoices/route.js#L99) | Invoices can exist with non-zero total but zero line items; confirmed on demo DB invoice #48 ($800.00). | `dental_invoices.id = 48` has `total = 800.00` and `dental_invoice_items` count = 0. | S |
| **FINDING-08** | WORKFLOW | **HIGH** | CONFIRMED | [`apps/web/src/app/api/utils/lab-orders-data.js:208`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/utils/lab-orders-data.js#L208) | Invoiced lab orders can be unlinked or moved post-invoicing; fees can be altered after invoice creation. | Neither `linkLabOrderToPlan`, `unlinkLabOrder`, nor `validateOrderUpdate` verifies `order.invoice_id == null`. | S |
| **FINDING-09** | WORKFLOW | **HIGH** | CONFIRMED | [`apps/web/src/app/api/appointments/[id]/route.js:211`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/appointments/%5Bid%5D/route.js#L211) | Reverting a completed appointment does not restore inventory; re-completing double-deducts stock. | No reversal logic when status transitions away from `completed`; materials deducted a second time on save. | M |
| **FINDING-10** | FINANCIAL | **HIGH** | CONFIRMED | [`apps/web/src/app/api/financial/payments/route.js:179`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/financial/payments/route.js#L179) | `payments/route.js` sets status to `'partial'` instead of schema-defined `'partially_paid'`. | Queries and UI filters check `partially_paid`; invoices with partial payments cannot be filtered. | S |
| **FINDING-11** | INTEGRITY | **HIGH** | CONFIRMED | [`apps/web/src/app/api/appointments/[id]/route.js:290`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/appointments/%5Bid%5D/route.js#L290) | 27 API mutating handlers execute multiple SQL writes outside `sql.transaction(...)`. | `DELETE /api/appointments/:id` executes 5 separate write statements; failure halfway leaves orphans. | M |
| **FINDING-12** | PERMISSIONS | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/settings/reset/route.js:13`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/settings/reset/route.js#L13) | Handlers check `user.role_name !== "Administrator"` string instead of permission helpers. | Hardcoded string checks in `settings/reset` and `dental-chart/definitions` break custom admin roles. | S |
| **FINDING-13** | AUDIT | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/commissions/[id]/route.js:12`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/%5Bid%5D/route.js#L12) | Commission override deletion via `DELETE /api/commissions/:id` writes no audit log entry. | 21 mutating API routes omit calls to `logAudit()`, leaving financial deletions untraceable. | S |
| **FINDING-14** | PERF | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/appointments/[id]/route.js:236`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/appointments/%5Bid%5D/route.js#L236) | 45 SQL queries executed sequentially inside loops (N+1 query antipattern). | Inventory material deductions execute individual UPDATE and INSERT statements per material in loop. | M |
| **FINDING-15** | WORKFLOW | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/reports/route.js:63`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/reports/route.js#L63) | Revenue reports use `DATE_TRUNC` and `DATE(created_at)` in database UTC instead of clinic timezone. | Payments recorded between 22:00-00:00 Cairo time shift to the next day/month in financial reports. | S |
| **FINDING-16** | FINANCIAL | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/payroll/route.js:60`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/payroll/route.js#L60) | Payroll filters doctor commissions by `created_at` timestamp (sync time) instead of procedure date. | A procedure performed in January but synced in March is paid out in March's payroll sheet. | S |
| **FINDING-17** | FINANCIAL | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/payroll/route.js:178`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/payroll/route.js#L178) | Finalizing a payroll sheet never marks `dental_doctor_commissions.status = 'paid'`. | Doctor commissions remain in status `'pending'` indefinitely in `dental_doctor_commissions`. | S |
| **FINDING-18** | WORKFLOW | **MEDIUM** | CONFIRMED | [`apps/web/src/app/patients/[id]/page.jsx:14`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/patients/%5Bid%5D/page.jsx#L14) | Patient profile view lacks tabs for Treatment Plans and Invoices. | `TABS` array in `patients/[id]/page.jsx` forces doctors to leave patient context to view plans. | M |
| **FINDING-19** | FINANCIAL | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/commissions/sync/route.js:126`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L126) | Commissions are calculated on gross `item.total` without factoring in invoice-level discounts. | Clinic absorbs 100% of global discounts while doctor receives commission on full undiscounted price. | S |
| **FINDING-20** | FINANCIAL | **MEDIUM** | CONFIRMED | [`apps/web/src/app/api/commissions/sync/route.js:15`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L15) | Commission sync completely ignores partially paid invoices (`status = 'paid'` only). | Doctors receive 0% commission on large treatments until the final installment is paid. | S |

---

## 3. Low Severity Findings Summary (Grouped by File)

All 266 low severity findings have been classified and cataloged in [`docs/audit/findings.json`](file:///c:/Users/seifs/Downloads/anything/docs/audit/findings.json):
1. **Raw Database Enums in JSX (20 findings)**:
   - `apps/web/src/app/labs/page.jsx`: Display of raw string `{order.status}` without calling `t()`.
   - `apps/web/src/app/attendance/page.jsx`: Display of raw `{log.employment_type}` and `{log.status}`.
   - `apps/web/src/app/treatment-plans/[id]/TreatmentPlanLabOrdersTab.jsx`: Statuses rendered directly.
2. **Hardcoded Formats & Locales (28 findings)**:
   - `apps/web/src/app/settings/page.jsx:142`: Hardcoded fallback currency string `"USD"`.
   - `apps/web/src/app/reports/page.jsx:92`: Hardcoded `en-US` date string formatting.
   - `apps/web/src/components/ui.jsx`: Calls to `toLocaleString()` without explicit clinic language parameter.
3. **Empty Catch Blocks Swallowing Errors (46 findings)**:
   - `apps/web/src/app/api/treatment-plans/[id]/route.js:20`: Empty catch block in `getIdFromParamsOrUrl`.
   - `apps/web/src/components/Sidebar.jsx:78`: Swallowed logout API rejection.
   - `apps/web/src/app/patients/[id]/page.jsx:85`: Swallowed settings fetch error.
4. **Test Mirroring Production Logic (1 finding)**:
   - `apps/web/src/app/treatment-plans/treatment-plan-integration.test.js:13`: Re-implements `resolveNextAppointment` and plan matching logic internally instead of importing from production modules.
5. **Unlinked Redirect Routes (2 findings)**:
   - `apps/web/src/app/billing/page.jsx`: Legacy route redirecting to `/financial`; never linked.
   - `apps/web/src/app/financial/summary/page.jsx`: Legacy route redirecting to `/reports`; never linked.
6. **Identical Arabic/English Locale Values (7 findings)**:
   - `apps/web/src/locales/ar.json`: Keys with identical non-brand English values.

---

## 4. Commission Model & Money Integrity Specification

### Step 1: Implemented Commission Model
- **Configuration**:
  - Configured per doctor in `dental_users.commission_rate` (percentage) and `dental_users.commission_mode` (`'flat_rate'` or `'none'`), managed via `PUT /api/users/:id`.
  - Specific procedure template overrides are configured in `dental_procedure_commissions` (`doctor_id`, `template_id`, `commission_rate`), managed via `POST /api/commissions` and `DELETE /api/commissions/:id`.
  - **Rate Type**: Percentage-based only. The formula is `(parseFloat(item.total) * baseRate) / 100`.
  - **Base Calculation**: Uses `item.total` from `dental_invoice_items`. This incorporates item-level discounts and bundle rules, but is **before** invoice-level discounts and **gross of lab costs** (lab expense is not deducted).
- **Execution & Storage**:
  - Calculated **only** when `POST /api/commissions/sync` is called (via the "Sync Commissions" button in `/payroll`). It is **not** calculated on appointment completion or payment insertion.
  - Stored in `dental_doctor_commissions` with columns `doctor_id`, `invoice_item_id`, `commission_amount`, `commission_rate`, and `status = 'pending'`.
- **Payout**:
  - Displayed and included in monthly payroll via `GET /api/payroll?month=M&year=Y`.
  - Finalized in `dental_payroll_sheets` via `POST /api/payroll`. However, `dental_doctor_commissions.status` is never updated to `'paid'`.

### Step 2: Item-Type Commission Application Table

| Payable Item Type | Commission Applied? | Code Path (File:Line) | Assigned Doctor Field Used | Notes |
| :--- | :---: | :--- | :--- | :--- |
| **Appointment Procedures** | **YES** | [`commissions/sync/route.js:58-70`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L58-L70) | `dental_appointments.dentist_id` | Matched via `item.source_id` -> `ap.id` -> `a.dentist_id`. |
| **Treatment Plan Items** | **YES** | [`commissions/sync/route.js:73-86`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L73-L86) | `a.dentist_id \|\| tp.dentist_id \|\| tp.approved_by` | Fallback waterfall across appointment, plan doctor, and approver. |
| **Invoice Line Items (General)** | **YES** | [`commissions/sync/route.js:89-103`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L89-L103) | `item.treatment_plan_id \|\| inv.appointment_id \|\| inv.created_by` | If no appointment/plan exists, defaults to invoice creator. |
| **Lab Orders (`patient_fee`)** | **YES (Defective)** | [`commissions/sync/route.js:100`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L100) | `inv.created_by` (Invoice Creator!) | **BUG**: Omits `lo.doctor_id`; credits invoice creator instead of lab doctor. |
| **Products / Consumables Sold** | **UNKNOWN** | [`commissions/sync/route.js:100`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L100) | `inv.created_by` | Falls back to whoever typed the invoice. |
| **Invoice-Level Discounts** | **NO** | [`commissions/sync/route.js:126`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L126) | N/A | Ignored. Doctor commission is calculated on gross item totals. |
| **Partial Payments** | **NO** | [`commissions/sync/route.js:15`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/commissions/sync/route.js#L15) | N/A | Strictly requires `status = 'paid'`. Zero commission while partial. |
| **Refunds / Voids** | **NO** | [`invoices/route.js:513-556`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/financial/invoices/route.js#L513-L556) | N/A | No reversal mechanism exists; commission remains in database. |
| **Cancelled Invoices** | **NO** | [`invoices/route.js:513-556`](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/api/financial/invoices/route.js#L513-L556) | N/A | Cancellation does not delete or invalidate existing commission rows. |

### Step 3: Lab Orders Commission Deep-Dive
- **Code Path & Flaw Analysis**:
  In `commissions/sync/route.js`, when an invoice contains a line item originating from a lab order (`item.source_type === "lab_order"`):
  1. `item.appointment_id` is null.
  2. `item.source_type === "procedure"` evaluates to false.
  3. `item.source_type === "treatment_plan_item"` evaluates to false.
  4. `item.treatment_plan_id` is null (or non-matching).
  5. Fallback line 100 executes: `if (!doctorId && inv.created_by) { doctorId = inv.created_by; }`.
  6. The doctor assigned to perform the dental lab restoration (`dental_lab_orders.doctor_id`) is **never queried**.
- **Real Demo Database Proof**:
  - Lab Order **#1**: assigned to `doctor_id = 2`, `patient_fee = $1,800.00`, `cost = $450.00`, billed on Invoice #55.
  - Lab Order **#230**: assigned to `doctor_id = 2`, `patient_fee = $10,000.00`, `cost = $0.00`, billed on Invoice #55.
  - Invoice #55 was created by user #1 (`inv.created_by = 1`).
  - Commission sync generated Commission **#38** ($360.00) and Commission **#36** ($2,000.00) credited to **Doctor #1**!
  - **Doctor #2 received $0.00**, while **Doctor #1 received $2,360.00** in unearned commissions.
- **Architectural Options for Clinic Owner**:
  - **Option A (Gross Patient Fee)**: Commission base = `dental_lab_orders.patient_fee`. Doctor receives commission on the full patient charge; clinic absorbs the dental lab manufacturing invoice.
  - **Option B (Net Clinical Margin)**: Commission base = `dental_lab_orders.patient_fee - dental_lab_orders.cost`. Doctor receives commission only on the clinic profit margin.
  - **Option C (Excluded from Commissions)**: Lab orders do not qualify for doctor commissions.
- **Changes Required to Implement Options**:
  - In `apps/web/src/app/api/commissions/sync/route.js`: Add explicit handling for `item.source_type === "lab_order"`.
  - Query `dental_lab_orders` by `item.source_id` to retrieve `lo.doctor_id`, `lo.patient_fee`, and `lo.cost`.
  - Set `doctorId = lo.doctor_id`.
  - Under Option A: `baseAmount = parseFloat(lo.patient_fee)`.
  - Under Option B: `baseAmount = Math.max(0, parseFloat(lo.patient_fee) - parseFloat(lo.cost))`.
  - Under Option C: skip generation with `continue`.

### Step 4: Integrity & Edge Case Analysis
1. **Re-runs & Duplicate Syncing**: Safe. Guarded by `SELECT id FROM dental_doctor_commissions WHERE invoice_item_id = ${item.id}`.
2. **Reversals on Void / Refund**: **Absent**. Cancelling an invoice does not touch `dental_doctor_commissions`.
3. **Doctor Reassignment**: **Defective**. If a doctor on an appointment or plan changes after commission generation, commissions are not updated.
4. **Mid-Period Rate Changes**: **Flawed**. Commission rate is evaluated at the instant `Sync Commissions` is clicked, not when the clinical service took place.
5. **Rounding Consistency**: **Unsafe**. Commission is calculated with floating-point arithmetic without `Math.round()` or `.toFixed(2)`, resulting in fractional cent drift in PostgreSQL `NUMERIC(10,2)`.
6. **Timezone Period Boundaries**: **Misaligned**. Payroll queries `dental_doctor_commissions.created_at` against the month range. Because `created_at` records when the sync button was pushed rather than when treatment occurred, procedures from prior months migrate to the month of syncing.

### Step 5: Money & Arithmetic Consistency
- **Demo Database Audit**:
  - Total Invoices: 49
  - Sum of Invoice Totals: **$96,111.00**
  - Sum of Invoice Paid Column: **$65,641.00**
  - Sum of Actual Payment Records: **$65,641.00** (Perfect payment-to-invoice balance alignment across the demo DB).
  - **Invoice #48 Anomaly**: Discovered invoice #48 with `total = 800.00` and `subtotal = 800.00`, but **0 invoice line items**.

---

## 5. Questions for the Owner (Undefined Business Rules)

1. **Lab Order Doctor Commission Base**:
   When a lab order is billed on a paid invoice, how should the assigned doctor's commission be calculated?
   - [ ] Choice A: Gross patient fee (`patient_fee`)
   - [ ] Choice B: Net profit margin (`patient_fee - cost`)
   - [ ] Choice C: Lab orders are excluded from commissions entirely
2. **Doctor Attribution Conflict**:
   If a lab order is linked to a treatment plan whose dentist (`tp.dentist_id`) differs from the lab order's doctor (`lo.doctor_id`), who receives the commission?
   - [ ] Choice A: The lab order's assigned doctor (`lo.doctor_id`)
   - [ ] Choice B: The treatment plan's lead dentist (`tp.dentist_id`)
3. **Invoice Header Discounts**:
   When a clinic manager applies an overall discount at the invoice header (e.g. $100 off total), should doctor commissions be reduced proportionally across line items?
   - [ ] Yes (commission calculated on net discounted price)
   - [ ] No (commission calculated on gross procedure price; clinic absorbs discount)
4. **Partial Payment Commission Accrual**:
   Should doctors be credited with commissions as partial payments arrive, or strictly upon 100% full invoice clearance?
   - [ ] Proportional accrual on each partial payment
   - [ ] Strictly when invoice status reaches `paid` (current behavior)
5. **Overdue Invoices Automation**:
   The database has invoices with status `'overdue'`, but no automatic system process updates invoices past their `due_date`. Should an automated job mark unpaid past-due invoices as `'overdue'`?
   - [ ] Yes, automatically mark as overdue after due date
   - [ ] No, keep as pending
6. **Appointment Cancellation & Inventory Restoration**:
   When an appointment previously marked "completed" is changed back to "scheduled" or "cancelled", should consumed procedure materials be automatically refunded to inventory stock?
   - [ ] Yes, restore deducted materials to stock
   - [ ] No, keep as consumed
7. **Patient Profile Navigation**:
   Should Treatment Plans and Invoices tabs be embedded directly inside the Patient Profile view (`/patients/:id`)?
   - [ ] Yes, embed Treatment Plans and Invoices tabs
   - [ ] No, keep separate top-level pages only

---

## 6. The 10 Findings to Fix First

1. **`FINDING-01` (`commissions/sync/route.js:100`) — Fix Lab Order Commission Doctor Attribution**:
   *Reason*: Directly causes real money misallocation ($2,360 in demo DB). Crediting the invoice creator instead of the performing dentist is an immediate payroll defect.
2. **`FINDING-04` (`updates/install/route.ts:3`) — Secure Software Updater Endpoints with Authentication**:
   *Reason*: Severe security vulnerability. Any device on the clinic Wi-Fi can trigger application process termination and forced updates without logging in.
3. **`FINDING-02` (`financial/invoices/route.js:513`) — Implement Commission Reversals on Invoice Cancellation**:
   *Reason*: Direct financial loss. Doctors retain commissions on treatments that patients cancelled or never paid for.
4. **`FINDING-03` (`commissions/[id]/route.js:6`) — Fix `financial_management` Permission Lockout**:
   *Reason*: Essential operational feature is completely broken for non-administrators. Office Managers cannot manage commission overrides.
5. **`FINDING-08` (`utils/lab-orders-data.js:208, 384, 526`) — Guard Invoiced Lab Orders from Post-Billing Modification**:
   *Reason*: Prevents clinical and billing desynchronization. Staff can modify fees or move orders that have already been settled on legal invoices.
6. **`FINDING-09` (`appointments/[id]/route.js:211`) — Fix Inventory Double-Deduction on Appointment Re-Completion**:
   *Reason*: Causes permanent stock drift. Toggling an appointment between completed and other statuses repeatedly exhausts physical clinic inventory.
7. **`FINDING-10` (`financial/payments/route.js:179`) — Align Partial Invoice Status to `'partially_paid'`:
   *Reason*: Database schema and reporting consistency. Using `'partial'` breaks invoice filters and financial queries.
8. **`FINDING-05` & `FINDING-06` (`patients/[id]/route.js:21`, `appointments/route.js:109`) — Sanitize Financial & Lab Costs**:
   *Reason*: Commercial confidentiality and HIPAA/privacy compliance. Assistants and receptionists should not view clinical profit margins or lab costs.
9. **`FINDING-07` (`financial/invoices/route.js:99`) — Disallow Creation of Empty Line-Item Invoices**:
   *Reason*: Prevents ghost billing records (e.g. invoice #48 with $800 total and 0 items).
10. **`FINDING-11` (`appointments/[id]/route.js:290`) — Wrap Multi-Write Handlers in Atomic Transactions**:
    *Reason*: Eliminates database corruption risks where half an operation commits and the second fails.

---

## 7. Verification Suite Results

The full type check, regression test suite, dependency audit, and production build were executed at the conclusion of the audit.

### A. TypeScript Typecheck (`bun run typecheck`)
- Command: `react-router typegen && tsc --noEmit`
- Result: **CLEAN (0 errors)**.

### B. Vitest Test Suite (`bun run test` / `bun x vitest run --exclude src/app/labs/lab-order-plan-link.test.js`)
- Baseline at `HEAD` (`068b4c35a55173951aac160114750d02ed4ec68c`): **129 passed across 12 test files** (100% passing).
- Current Working Tree (`codex/dreamdental-audit-fixes`, mocked SQL & unit/component suites): **355 passed across 30 test files** (100% passing).
  - Note on skipped/excluded live-DB suites: `src/app/labs/lab-order-plan-link.db.test.js` automatically skips its live-DB mutations when `TEST_DATABASE_URL` is unset (1 guard test passed). `src/app/labs/lab-order-plan-link.test.js` was excluded from execution against the demo database because lines `20, 53, 81–160` execute live `INSERT`/`DELETE`/migration queries against `.env`'s `DATABASE_URL` without mocking `sql.js`, which would violate the read-only (`SELECT`-only) database safety constraint.

### C. Production Build (`bun run build`)
- Command: `react-router build`
- Result: **SUCCESS** (`2,413 modules transformed`, client and server bundles emitted cleanly to `build/client/` and `build/server/` in `16.79s`).

### D. Dependency Vulnerability Summary (`bun audit`)
- Command: `bun audit` (v1.3.14)
- Result: **102 vulnerabilities reported across transitive/direct dependencies** (**6 critical, 45 high, 46 moderate, 5 low**), primarily in `react-router` (`<=7.14.1`), `@hono/node-server` (`<1.19.10`), `ws` (`<8.20.1`), `brace-expansion` (`<1.1.17`), `picomatch` (`<2.3.2`), `path-to-regexp` (`<0.1.13`), `qs` (`<=6.15.3`), and `valibot` (`<=1.4.1`).

---

## 8. Working-Tree Verification Matrix (`codex/dreamdental-audit-fixes` vs `HEAD` `068b4c35a55173951aac160114750d02ed4ec68c`)

Per `AGENTS.md`, each priority audit claim was independently verified against both `HEAD` (`068b4c35a55173951aac160114750d02ed4ec68c`, identical to `feature/lab-order-plan-link`), the live demo database (`SELECT`-only), and the current uncommitted working tree on `codex/dreamdental-audit-fixes`:

| Claim / Finding ID | Status at `HEAD` (`068b4c3`) & Demo DB | Status in Current Working Tree (`codex/dreamdental-audit-fixes`) | File & Line / DB Evidence |
| :--- | :---: | :---: | :--- |
| **`FINDING-01` (Lab order commission attribution & base)** | **CONFIRMED** | **NOT REPRODUCED in code** (historical rows remain in Demo DB) | Demo DB `dental_doctor_commissions` rows `#36` ($2,000) and `#38` ($360) credit `doctor_id=1` for lab orders `#230` and `#1` assigned to `doctor_id=2`. Working-tree `apps/web/src/app/api/commissions/sync/route.js:53-147` and `apps/web/src/app/api/financial/invoices/route.js:249-388` exclude standalone lab order line items from direct commission, deduct lab `cost` via a collections waterfall, and resolve doctor via appointment/plan/linked-lab without falling back to `inv.created_by`. |
| **`FINDING-02` (Commission reversal on invoice cancellation)** | **CONFIRMED** | **NOT REPRODUCED in code** | Working-tree `apps/web/src/app/api/financial/invoices/route.js:598-696` voids unpaid-period commissions (`status = 'voided'`) and inserts negative offsetting rows (`status = 'reversed'`, `reversal_of_id`) when the commission period was already paid in `dental_payroll_sheets`. |
| **`FINDING-03` (`financial_management` undefined permission)** | **CONFIRMED** | **PARTIALLY CONFIRMED** | Resolved in `apps/web/src/app/api/commissions/[id]/route.js:6` (now requires `edit_financial`), but **STILL CONFIRMED** in `apps/web/src/app/api/reports/route.js:37` (`userPerms.includes("financial_management")`). |
| **`FINDING-04` (Updater endpoints without auth)** | **CONFIRMED** | **NOT REPRODUCED in code** | Working-tree `apps/web/src/app/api/updates/{channel,download,install,skip}/route.ts` require `getAuthUser` + `requirePermission(user, 'settings_access')`; `updates/status/route.ts:28-52` and `updates/check/route.ts:6-48` require auth for `PATCH` and sanitize status via `sanitizePublicUpdateStatus` for non-privileged callers. |
| **`FINDING-05` (Patient financial balance leak)** | **CONFIRMED** | **NOT REPRODUCED in code** | Working-tree `apps/web/src/app/api/patients/[id]/route.js:38` and `apps/web/src/app/api/patients/route.js:89` call `sanitizePatient(patient, user)` (`apps/web/src/app/api/utils/money-visibility.js:45-54`), stripping `total_billed`, `total_paid`, and `total_outstanding` unless caller has `view_financial`. |
| **`FINDING-06` (Lab cost & money visibility leak)** | **CONFIRMED** | **PARTIALLY CONFIRMED** (List vs Detail gap) | Resolved in `appointments/route.js:11,70,159`, `appointments/[id]/route.js:53-67`, `labs/route.js:58`, `labs/[id]/route.js:52,165`, and `treatment-plans/[id]/route.js:158` via `money-visibility.js`. **STILL CONFIRMED** in list endpoint `GET /api/treatment-plans` (`apps/web/src/app/api/treatment-plans/route.js:66-73, 110-114`), which returns raw `SELECT lo.*` (`lo.cost`, `lo.patient_fee`) without calling `sanitizeLabOrder`, in `GET /api/inventory` (`inventory/route.js:19`, returns `unit_cost`), and in `GET /api/payroll` (`payroll/route.js:10-13`, allows any role with `view_reports` such as `Dentist` to view all staff `base_salary` and `net_payout`). |
| **`FINDING-07` (Invoices with totals and zero line items)** | **CONFIRMED** | **NOT REPRODUCED in code** (historical #48 in Demo DB) | Demo DB invoice `#48` has `total = 800.00`, `subtotal = 800.00`, and `0` rows in `dental_invoice_items`. Working-tree `apps/web/src/app/api/financial/invoices/route.js:108-121` rejects empty `items` arrays with HTTP 400 (`INVOICE_ZERO_LINE_ITEMS`). |
| **`FINDING-08` (Invoiced lab order mutations)** | **CONFIRMED** | **NOT REPRODUCED in code** | Working-tree `apps/web/src/app/api/utils/lab-orders-data.js:440-455, 545-579` and `apps/web/src/app/api/labs/[id]/route.js:199-212` block fee, cost, patient, clinician, cancel/archive, move, and delete mutations on invoiced lab orders with HTTP 409. |
| **`FINDING-09` (Inventory double deduction / restoration)** | **CONFIRMED** | **NOT REPRODUCED in code** | Working-tree `apps/web/src/app/api/appointments/[id]/route.js:319-442` and `apps/web/src/app/api/utils/inventory-reconciliation.js:126-368` guard against duplicate deductions via `inventory_deducted` / transaction counts and support stock restoration and supply triage (`waste` / `return` / `custom`). |
| **`FINDING-10` (Partial-payment status `'partial'` vs `'partially_paid'`)** | **CONFIRMED** | **CONFIRMED in Demo DB** (standardized on `'partial'` in code) | Demo DB invoices `#21, #26, #33` have `status = 'partial'`. Working-tree `financial/payments/route.js:190`, `commissions/sync/route.js:14`, `overdue-invoices.js:33`, and `financial/page.jsx` use `'partial'`, while `locales/en.json` and `treatment-plans/[id]/page.jsx:700` still reference `'partially_paid'`. |
| **`FINDING-11` (Multi-write handlers without transaction)** | **CONFIRMED** | **CONFIRMED** | 26 API handlers (`appointments/[id]/route.js:72, 463`, `appointments/route.js:168`, `patients/[id]/route.js:169`, `users/[id]/route.js:74`, `payroll/route.js:164`, etc.) execute multiple SQL writes without `sql.transaction()`. |
| **`FINDING-12` (Hardcoded role string checks)** | **CONFIRMED** | **CONFIRMED** | `apps/web/src/app/api/settings/reset/route.js:15` and `apps/web/src/app/api/dental-chart/definitions/route.js:20` check `user.role_name !== "Administrator"` directly. |
| **`FINDING-13` (Missing `logAudit()` on mutations)** | **CONFIRMED** | **CONFIRMED** | 20 mutating handlers (including `DELETE /api/commissions/:id` at `commissions/[id]/route.js:12`, `POST /api/payroll` at `payroll/route.js:164`, `POST /api/settings/reset` at `settings/reset/route.js:13`) do not call `logAudit()`. |
| **`FINDING-14` (N+1 queries in loops)** | **CONFIRMED** | **CONFIRMED** | 50 SQL queries inside loops across API handlers (`appointments/[id]/route.js:340, 354, 420, 435`, `treatment-plans/[id]/route.js:72, 209, 213`, `commissions/sync/route.js:24, 43, 53, 126, 171, 180, 201`, etc.). |
| **`FINDING-15` (UTC vs clinic timezone in revenue reports)** | **CONFIRMED** | **CONFIRMED** | `apps/web/src/app/api/reports/route.js:63, 69, 109-149` groups by `DATE_TRUNC` and `DATE(created_at)` without `AT TIME ZONE timezone`. |
| **`FINDING-16` (Payroll commission period boundary date)** | **CONFIRMED** | **PARTIALLY CONFIRMED** | `apps/web/src/app/api/payroll/route.js:28-29` now uses `getMonthRange(year, month, timezone)`, but `line 62` still filters by `dental_doctor_commissions.created_at` rather than payment or procedure date. |
| **`FINDING-17` (Commissions remain `'pending'` after payroll paid)** | **CONFIRMED** | **CONFIRMED** | `POST /api/payroll` (`apps/web/src/app/api/payroll/route.js:164-205`) updates `dental_payroll_sheets.status` to `'paid'` without updating `dental_doctor_commissions.status` to `'paid'`. |
| **`FINDING-18` (Patient profile navigation to Plans/Invoices)** | **CONFIRMED** | **PARTIALLY RESOLVED** | `apps/web/src/app/patients/[id]/page.jsx:14` still has `TABS = ["overview", "appointments", "dental_chart", "notes", "xrays"]`, though `lines 293-294` added `View Plans` and `View Invoices` navigation buttons on the Overview card. |
| **`FINDING-19` (Invoice header discount vs commission base)** | **CONFIRMED** | **NOT REPRODUCED (Codified Policy)** | `commissions/sync/route.js:192-193` and `financial/invoices/route.js:354` explicitly codify that the clinic absorbs invoice-header discounts (`commissionableBase` uses line-item total net of linked lab cost). |
| **`FINDING-20` (Partial payment commission accrual)** | **CONFIRMED** | **NOT REPRODUCED in code** | `commissions/sync/route.js:14, 85-98, 196-215` and `financial/invoices/route.js:272-286` accrue partial commissions proportionally using the collections waterfall after lab production costs are recovered. |
