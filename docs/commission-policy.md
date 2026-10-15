# DreamDental Commission Policy & Payroll Breakdown Specification

This document specifies the approved clinical commission model, source attribution rules, partial-payment cash waterfall, non-destructive voiding and reversal lifecycle, payroll period aggregation, and the in-app **Employee Commission Breakdown** interface.

---

## 1. Architecture & Source of Truth

All commission calculations, waterfall allocations, voiding, and reversals are computed on the server and persisted in PostgreSQL (`dental_doctor_commissions`). The frontend UI (`apps/web/src/app/payroll/page.jsx`) renders the server-computed breakdown and summary fields directly without implementing a second formula.

### Core Code, Schema & Test References
- **Commission Sync & Accrual Engine**: `apps/web/src/app/api/commissions/sync/route.js` (`POST /api/commissions/sync` and `syncCommissionsForInvoices`, aliased at `apps/web/src/app/api/payroll/sync/route.js`)
- **Procedure Override Management**: `apps/web/src/app/api/commissions/route.js` (`GET/POST /api/commissions`) and `apps/web/src/app/api/commissions/[id]/route.js` (`DELETE /api/commissions/:id`)
- **Payment Recording & Auto-Sync Trigger**: `apps/web/src/app/api/financial/payments/route.js` (`POST /api/financial/payments`)
- **Invoice Creation & Cancellation Reversals**: `apps/web/src/app/api/financial/invoices/route.js` (`POST/PUT /api/financial/invoices`)
- **Payroll Aggregation, Breakdown & Payout Finalization**: `apps/web/src/app/api/payroll/route.js` (`GET/POST /api/payroll`)
- **In-App Payroll & Breakdown UI**: `apps/web/src/app/payroll/page.jsx`
- **Database Schema & Migrations**:
  - `apps/web/db/schema.sql` (`dental_users`, `dental_procedure_commissions`, `dental_doctor_commissions`, `dental_payroll_sheets`)
  - `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql`
- **Regression Test Suites**:
  - `apps/web/src/app/api/commissions-hardening.test.ts`
  - `apps/web/src/app/api/business-integrity-hardening.test.ts`
  - `apps/web/src/app/api/owner-decisions-hardening.test.ts`

---

## 2. Commission Configuration & Rate Selection

### Per-Employee Configuration (`dental_users`)
Each clinician account in `dental_users` (`apps/web/db/schema.sql:51-53`) stores:
- `commission_mode`: `'none'` (default, salary-only) or `'flat_rate'` / `'percentage'` (eligible for percentage commissions).
- `commission_rate`: `NUMERIC(5,2)` default percentage (`0.00` to `100.00`).

### Per-Procedure Template Overrides (`dental_procedure_commissions`)
- Keyed uniquely by `(doctor_id, template_id)` with `commission_rate NUMERIC(5,2)`.
- **Rate Selection Precedence** (`apps/web/src/app/api/commissions/sync/route.js:187-205`):
  1. If `commission_mode === 'none'`, the clinician receives `0` commission regardless of rate.
  2. If the invoice item resolves to a `template_id` and a matching row exists in `dental_procedure_commissions` with `commission_rate > 0`, that procedure-specific override rate is applied.
  3. Otherwise, the clinician's default `dental_users.commission_rate` is applied. If the effective rate is `<= 0`, no commission row is created.

### Rounding Policy
- All intermediate bases, full line-item commissions, and waterfall-proportioned accruals are rounded to 2 decimal places using `parseFloat(((value).toFixed(2)))` (`commissions/sync/route.js:208, 212`).

---

## 3. Supported, Unsupported, and Unresolved Commission Sources

| Source Type | Persisted `source_type` | Commission Eligible? | Credited Clinician Attribution | Commissionable Base Formula | Status / Policy Basis |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **Appointment Procedures** | `'procedure'` | **YES** | 1. `dental_appointments.dentist_id` via `item.appointment_id`<br>2. `dental_appointment_procedures` -> `dental_appointments.dentist_id` via `item.source_id`<br>3. `inv.appointment_id` -> `dental_appointments.dentist_id` | `item.total` (reflects any bundle discount) | **Approved & Verified** (`commissions/sync/route.js:121-155`) |
| **Treatment Plan Items** | `'treatment_plan_item'` / `'treatment_plan'` | **YES** | 1. Linked appointment dentist (`a.dentist_id`)<br>2. Plan lead dentist (`tp.dentist_id`)<br>3. Plan approver (`tp.approved_by`) | `item.total` (agreed plan price) | **Approved & Verified** (`commissions/sync/route.js:157-180`) |
| **Lab Orders (Standalone or Plan-Linked)** | `'lab_order'` (or `item.lab_order_id`) | **YES (Net Margin Only)** | **Strictly `dental_lab_orders.doctor_id`**. Treatment-plan lead (`tp.dentist_id`) receives **no** commission for lab work. Never falls back to `inv.created_by`. | `Math.max(0, patient_fee - cost)` (`lo.patient_fee - lo.cost`) | **Approved Policy** (`commissions/sync/route.js:102-120`). If `doctor_id` is null or `patient_fee <= cost`, no commission accrues. |
| **General / Custom Invoice Line Items** | `'custom'` or `NULL` | **YES (if linked to visit/plan)** | `item.appointment_id` -> `dentist_id`, or `item.treatment_plan_id` -> `dentist_id`, or `inv.appointment_id` -> `dentist_id`. Never falls back to `inv.created_by`. | `item.total` | **Verified Behavior** (`commissions/sync/route.js:121-183`). Unattributed custom items without a clinical doctor are skipped. |
| **Inventory Products / Materials Sold** | N/A | **NO (Unsupported)** | None | N/A | Inventory items (`dental_inventory_items`) are clinical supplies deducted on appointment completion; direct retail product sales are not a distinct invoice source type. |
| **Bundle Discounts** | Stored on `dental_invoice_items` | **Reduces Base** | Same as procedure | Already reflected in `item.total` (`discounted_unit_price * quantity`) | **Verified Behavior** (`procedure-pricing.js`) |
| **Invoice Header Discounts** | `dental_invoices.discount` | **Does NOT Reduce Base** | Clinic absorbs 100% of header discount | Line-item `commissionableBase` is not reduced by header `discount` | **Approved Policy** (`commissions/sync/route.js:207`) |

---

## 4. Partial-Payment Cash Waterfall & Accrual Timing

Commissions accrue only as cash is collected on an invoice (`status IN ('paid', 'partial', 'partially_paid')`):

1. **Lab Production Cost Recovery First (Waterfall Step 1)**:
   - Total lab production cost across all lab orders on the invoice is summed:
     `totalLabCosts = SUM(lo.cost)`.
   - Collected cash (`totalPaid = SUM(dental_payments.amount)`) is applied **first** to recover `totalLabCosts` in full:
     `cashForCommissions = Math.max(0, totalPaid - totalLabCosts)`.
   - While `totalPaid <= totalLabCosts`, `cashForCommissions === 0` and **zero** doctor commissions accrue.
2. **Proportional Allocation Across Eligible Line Items (Waterfall Step 2)**:
   - Once `totalPaid > totalLabCosts`, the non-lab revenue pool is `totalNonLabPool = Math.max(0, invoiceTotal - totalLabCosts)`.
   - The collection ratio is:
     - `fractionCollected = 1.0` when `inv.status === 'paid'` or `totalPaid >= invoiceTotal`.
     - `fractionCollected = Math.min(1.0, cashForCommissions / totalNonLabPool)` on partial payments.
   - Each eligible line item accrues:
     `fullCommission = round(commissionableBase * baseRate / 100, 2)`
     `accruedAmount = round(fullCommission * fractionCollected, 2)`.
3. **Subsequent Payments & Multi-Period Incremental Accrual**:
   - Recording a payment via `POST /api/financial/payments` (`apps/web/src/app/api/financial/payments/route.js:194-217`) resets `commissions_processed = false` and automatically invokes `syncCommissionsForInvoices([invoiceId])`.
   - If an existing commission row for `invoice_item_id` is still `'pending'`, its `commission_amount` is updated upward to `accruedAmount` with the payment allocation timestamp.
   - If the prior partial commission row was already finalized as `'paid'` in a closed payroll sheet, the historical `'paid'` row is preserved and a new `'pending'` row is inserted for the incremental delta (`accruedAmount - totalRecorded`).

---

## 5. Non-Destructive Voids, Reversals & Payroll Lifecycle

### Commission Status Lifecycle (`dental_doctor_commissions.status`)
- `'pending'`: Accrued from a paid or partially paid invoice in an open payroll period; included in payable commission totals.
- `'paid'`: Disbursed/finalized when the employee's monthly payroll sheet (`POST /api/payroll`) is saved with `status = 'paid'`; included in historical payable totals for that period.
- `'voided'`: Unpaid commission cancelled before payroll payout (e.g., when an invoice is cancelled while its commission period is still open/unpaid). Preserves the row in `dental_doctor_commissions` with `voided_at = NOW()` and `void_reason = 'Invoice cancelled'`, and **excludes** it from payable totals (`payable_amount = 0`).
- `'reversed'`: Negative offsetting entry (`commission_amount = -Math.abs(original.commission_amount)`, `reversal_of_id = original.id`, `void_reason = 'Reversal: invoice cancelled after payroll payout'`) created in the current open payroll period when an invoice is cancelled after its original commission was already paid/approved in payroll (`apps/web/src/app/api/financial/invoices/route.js:703-732`). Guarded against duplicates by `uq_dental_doctor_commissions_reversal_of` and pre-insert checks.

### Payroll Period Boundaries & Reconciliation
- `GET /api/payroll` and `POST /api/payroll` (`apps/web/src/app/api/payroll/route.js`) compute `[startDate, endDate)` in the clinic's configured timezone (`getClinicTimezone()` + `getMonthRange(year, month, timezone)`).
- Payable commissions for an employee in `[startDate, endDate)` equal the sum of `payable_amount` across all breakdown entries in that period (`'pending'` + `'paid'` + negative `'reversed'`, excluding `'voided'` and `'cancelled'`).

---

## 6. How to Open and Interpret the In-App Breakdown

1. Sign in as an authorized user with `view_financial` or `edit_financial` (or `Administrator`) and navigate to **Payroll** (`/payroll`).
2. Select the target **Month** and **Year** in the top filter bar.
3. Click **Employee Commission Split** in the header to toggle the period-wide split summary table showing each employee's:
   - **Entries**: Total commission rows recorded in the period.
   - **Gross Accrued**: Sum of positive `'pending'` and `'paid'` accruals.
   - **Reversals**: Sum of negative `'reversed'` entries linked to prior-period cancelled invoices.
   - **Voided (Excluded)**: Total of `'voided'` entries excluded from payable totals.
   - **Payable Commission** & **Period Share (%)**: Exact amount added to `Net Payout` and percentage of clinic-wide commissions.
4. Click **Breakdown** (or the `({count})` chevron next to any employee's commission total) to expand the traceable line-item table showing:
   - **Source**: Procedure/lab/plan item name, `source_type`, and `#source_id`.
   - **Invoice / Payment Context**: Invoice number, invoice status (`paid`, `partial`, `cancelled`), and `Paid / Total` cash collected.
   - **Gross Item**, **Lab Cost Deduction** (`-cost` for lab orders), **Commissionable Base**, **Applied Rate (%)**, **Waterfall Allocation (%)**, **Commission Amount**, and **Status** (including `void_reason` and `Reversal of #id` links).

---

## 7. Unresolved Edge Cases & Historical Demo Database Discrepancies

- **Historical Demo DB Rows (`#36, #37, #38`)**: In the demo database, pre-fix commission rows `#36` ($2,000 for lab order `#230`), `#37` ($2,000 for lab order `#229`), and `#38` ($360 for lab order `#1`) were created under the legacy code that credited `inv.created_by` (`doctor_id = 1`) on gross `patient_fee` instead of `lo.doctor_id` (`doctor_id = 2`) on `patient_fee - cost`. Per safety rules, historical rows in the shared/demo database were not silently mutated and should be handled via an owner-approved reconciliation script.
- **Unresolved Policy Areas Kept Unchanged Pending Owner Decision**:
  - *Retroactive rate changes*: Changing `dental_users.commission_rate` does not retroactively alter already-recorded rows in `dental_doctor_commissions`.
  - *Dentist reassignment after accrual*: Reassigning `dentist_id` on an appointment after commission accrual does not mutate historical commission rows.
  - *Standalone payment refunds*: Payment refunds are currently handled through full invoice cancellation (`action: "cancel"`).