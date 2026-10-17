# DreamDental Commissions: Current Workflow Analysis (As-Built Today)

## 1. Summary

Today in DreamDental, doctor commissions are percentage-based earnings recorded per invoice line item (`dental_invoice_items`) in the `dental_doctor_commissions` table whenever a patient payment is recorded or a user clicks **Sync Commissions** `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:6-348, apps/web/src/app/api/financial/payments/route.js:211-217]`. Invoices created without payment do not generate commissions at creation time `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:465-561]`. When cash is collected on an invoice, the sync engine first reserves cash to cover all laboratory vendor costs (`dental_lab_orders.cost`) on that invoice and then allocates the remaining collected cash proportionally across commissionable lines `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:127-139]`. Lab order lines credit only the lab order's assigned doctor (`lo.doctor_id`) on net margin (`patient_fee - cost`), while clinical procedure and treatment plan lines credit the performing appointment dentist or treatment plan dentist on the full line-item total (`item.total`), with the clinic absorbing any invoice-header discount `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:152-221, 254-260]`. Payroll (`GET /api/payroll` and `POST /api/payroll`) groups commission rows into monthly periods using each commission row's timestamp (`dental_doctor_commissions.created_at`) in the clinic timezone, overlays live commission totals onto saved payroll sheets, and marks `'pending'` commissions as `'paid'` when a payroll sheet is saved with status `'paid'` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:22-23, 51-58, 207-224, 319-335]`. Cancelling an unpaid invoice (`PUT /api/financial/invoices`) marks open `'pending'` commissions as `'voided'` or inserts a negative `'reversed'` commission row if the original commission was already paid in payroll, but the cancellation endpoint blocks cancelling any invoice that still has `paid_amount > 0` in `dental_payments`, and no endpoint exists to delete or refund a payment `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:625-641, 724-753] [NOT FOUND: searched apps/web/src/app/api/financial/payments/ for PUT, PATCH, DELETE, or refund handlers]`.

- **Repository Branch**: `main` `[CONFIRMED: git rev-parse --abbrev-ref HEAD]`
- **Git HEAD Commit Hash**: `df26fe66be4791de3156bd36236fc962c4e9250e` (initial analysis at `e9f481207039276e0820146266071cba10c5e916`) `[CONFIRMED: git rev-parse HEAD]`
- **Analysis Date**: `2026-10-17` `[CONFIRMED: environment date 10/17/2026]`

### Plain-Language Terms Explained Once
- **Table / Row / Column**: A database table is like a spreadsheet; each **row** is one record (such as one commission entry) and each **column** is one field (such as `commission_amount`).
- **Primary Key (`SERIAL PRIMARY KEY`)**: A unique ID number (`1, 2, 3...`) automatically assigned by the database to each row.
- **Foreign Key (`REFERENCES`)**: A link from one table's ID column to a record in another table. `ON DELETE CASCADE` means deleting the parent record automatically deletes the linked child rows; `ON DELETE SET NULL` means deleting the parent clears the link to blank (`NULL`).
- **Unique Constraint / Unique Index (`UNIQUE`)**: A database rule that prevents two rows from having the same combination of values.
- **API Endpoint (`GET`, `POST`, `PUT`, `DELETE`)**: A server address the screen calls to read (`GET`), create/run (`POST`), update (`PUT`), or remove (`DELETE`) data.
- **Transaction (`sql.transaction`)**: A group of database writes that either all succeed together or all roll back if any step fails.
- **Idempotency**: A safeguard ensuring that running the same operation twice in a row does not create duplicate financial records.
- **Waterfall Allocation**: A payment rule where incoming patient cash pays off lab vendor costs first before any remaining cash is shared as doctor commission.


### Core Files Making Up the Commission Flow
| File Path | Role in Commission Flow | Evidence Tag |
| :--- | :--- | :--- |
| `apps/web/db/schema.sql` | Defines tables, columns, constraints, and indexes for users, commissions, and payroll sheets. | `[CONFIRMED: apps/web/db/schema.sql:27-54, 779-835, 1047-1052]` |
| `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql` | Adds `voided_at`, `void_reason`, `reversal_of_id` columns and unique partial indexes on `dental_doctor_commissions`. | `[CONFIRMED: apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql:22-41]` |
| `apps/web/src/app/api/utils/migration.js` | Runs runtime `ALTER TABLE dental_doctor_commissions` before `GET /api/payroll`. | `[CONFIRMED: apps/web/src/app/api/utils/migration.js:294-317]` |
| `apps/web/src/app/api/commissions/sync/route.js` | Core commission accrual and sync engine (`syncCommissionsForInvoices` and `POST /api/commissions/sync`). | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:6-386]` |
| `apps/web/src/app/api/payroll/sync/route.js` | Alias route that forwards `POST /api/payroll/sync` directly to `POST /api/commissions/sync`. | `[CONFIRMED: apps/web/src/app/api/payroll/sync/route.js:1-5]` |
| `apps/web/src/app/api/commissions/route.js` | `GET` and `POST` endpoints for per-procedure commission overrides (`dental_procedure_commissions`). | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:4-59]` |
| `apps/web/src/app/api/commissions/[id]/route.js` | `DELETE` endpoint to remove a per-procedure commission override row. | `[CONFIRMED: apps/web/src/app/api/commissions/[id]/route.js:4-27]` |
| `apps/web/src/app/api/financial/payments/route.js` | Records patient payments, resets `commissions_processed = false`, and auto-triggers `syncCommissionsForInvoices`. | `[CONFIRMED: apps/web/src/app/api/financial/payments/route.js:194-217]` |
| `apps/web/src/app/api/financial/invoices/route.js` | Creates invoices (`POST`) and cancels unpaid invoices (`PUT`), voiding or reversing linked commissions. | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:465-561, 625-756]` |
| `apps/web/src/app/api/payroll/route.js` | Aggregates monthly commissions, builds line-item breakdowns (`GET`), saves payroll sheets and marks commissions `'paid'` (`POST`). | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:6-357]` |
| `apps/web/src/app/api/financial/summary/route.js` | Computes monthly clinic financial summary including `totalCommissions` from `dental_doctor_commissions`. | `[CONFIRMED: apps/web/src/app/api/financial/summary/route.js:31-53]` |
| `apps/web/src/app/api/users/route.js` & `apps/web/src/app/api/users/[id]/route.js` | Reads, initializes (`'none'`), and updates `commission_mode` and `commission_rate` on `dental_users`. | `[CONFIRMED: apps/web/src/app/api/users/route.js:27-30, 72-76, apps/web/src/app/api/users/[id]/route.js:94-95, 143-144]` |
| `apps/web/src/app/payroll/page.jsx` | Payroll & Commissions screen (`/payroll`) with Sync button, Employee Commission Split, and per-employee Breakdown. | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:12-540]` |
| `apps/web/src/app/users/page.jsx` | User Management screen (`/users`) with "Commissions" tab for setting doctor mode and default rate. | `[CONFIRMED: apps/web/src/app/users/page.jsx:41-46, 254-334, 409, 818-898]` |
| `apps/web/src/app/reports/page.jsx` | Reports screen (`/reports`) showing Financial Summary and Payroll & Commissions summary tabs. | `[CONFIRMED: apps/web/src/app/reports/page.jsx:58-70, 251-450]` |
| `apps/web/src/app/financial/page.jsx` | Financial / Invoicing screen (`/financial`) with "Payroll Management" navigation tab, invoice creation, payment recording, and invoice cancellation. | `[CONFIRMED: apps/web/src/app/financial/page.jsx:581-608]` |
| `apps/web/scripts/seed-demo.mjs` & `apps/web/scripts/seed-payroll.mjs` | Demo seed scripts that insert sample rows into `dental_doctor_commissions` and `dental_payroll_sheets`. | `[CONFIRMED: apps/web/scripts/seed-demo.mjs:571-711, apps/web/scripts/seed-payroll.mjs:10-122]` |
| `apps/web/src/app/api/settings/reset/route.js` | System reset endpoint that truncates commission and payroll tables when confirmed. | `[CONFIRMED: apps/web/src/app/api/settings/reset/route.js:26-30, 83]` |


---

## 2. Data Model

There are three dedicated commission/payroll tables in the database (`dental_doctor_commissions`, `dental_procedure_commissions`, and `dental_payroll_sheets`), plus commission configuration columns on `dental_users` and a processing flag on `dental_invoices` `[CONFIRMED: apps/web/db/schema.sql:43-53, 324, 779-835; scripts/audit/commission-trace/demo-db-observations.json:2-12]`. There is **no** separate payroll-sheet line-items table (`dental_payroll_items` or `dental_payroll_sheet_items`), and there is **no** `payroll_sheet_id` foreign-key column on `dental_doctor_commissions` `[NOT FOUND: searched apps/web/db/schema.sql and information_schema.tables for %payroll% and %commission%; scripts/audit/commission-trace/demo-db-observations.json:2-123]`.

### 2.1 `dental_doctor_commissions` (Recorded Commission Accruals & Reversals)
Defined in `apps/web/db/schema.sql:804-835` and `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql:23-41` `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:14-123]`.

```sql
-- apps/web/db/schema.sql:804-816
CREATE TABLE IF NOT EXISTS dental_doctor_commissions (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  invoice_item_id INTEGER NOT NULL REFERENCES dental_invoice_items(id) ON DELETE CASCADE,
  commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  voided_at TIMESTAMPTZ,
  void_reason TEXT,
  reversal_of_id INTEGER REFERENCES dental_doctor_commissions(id) ON DELETE SET NULL,
```

| Column | Type | Nullable | Default | Constraints / Foreign Keys | Evidence |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` (`SERIAL`) | NO | `nextval(...)` | Primary Key (`dental_doctor_commissions_pkey`) | `[CONFIRMED: apps/web/db/schema.sql:805, demo-db-observations.json:15-23, 452-456]` |
| `doctor_id` | `INTEGER` | NO | — | `REFERENCES dental_users(id) ON DELETE CASCADE` | `[CONFIRMED: apps/web/db/schema.sql:806, demo-db-observations.json:25-33, 434-438]` |
| `invoice_item_id` | `INTEGER` | NO | — | `REFERENCES dental_invoice_items(id) ON DELETE CASCADE` | `[CONFIRMED: apps/web/db/schema.sql:807, demo-db-observations.json:35-43, 440-444]` |
| `commission_amount` | `NUMERIC(12,2)` | NO | `0` | Stores positive accrual or negative reversal amount | `[CONFIRMED: apps/web/db/schema.sql:808, demo-db-observations.json:45-53]` |
| `commission_rate` | `NUMERIC(5,2)` | NO | `0` | Percentage rate applied (`0.00`–`100.00`) | `[CONFIRMED: apps/web/db/schema.sql:809, demo-db-observations.json:55-63]` |
| `status` | `TEXT` | NO | `'pending'` | No `CHECK` constraint; values used: `'pending'`, `'paid'`, `'voided'`, `'reversed'`, `'approved'` (seed) | `[CONFIRMED: apps/web/db/schema.sql:810, demo-db-observations.json:65-73, 433-456]` |
| `voided_at` | `TIMESTAMPTZ` | YES | `NULL` | Timestamp when row was marked `'voided'` | `[CONFIRMED: apps/web/db/schema.sql:811, demo-db-observations.json:95-103]` |
| `void_reason` | `TEXT` | YES | `NULL` | Reason string for void or reversal | `[CONFIRMED: apps/web/db/schema.sql:812, demo-db-observations.json:105-113]` |
| `reversal_of_id` | `INTEGER` | YES | `NULL` | Self-FK `REFERENCES dental_doctor_commissions(id) ON DELETE SET NULL` | `[CONFIRMED: apps/web/db/schema.sql:813, demo-db-observations.json:115-123, 446-450]` |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | Accrual timestamp used for payroll month/year filtering | `[CONFIRMED: apps/web/db/schema.sql:814, apps/web/src/app/api/payroll/route.js:56]` |
| `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | Last update timestamp | `[CONFIRMED: apps/web/db/schema.sql:815, demo-db-observations.json:85-93]` |

**Indexes on `dental_doctor_commissions`**:
- **In `apps/web/db/schema.sql:823-835, 1051-1052`**:
  - `dental_doctor_commissions_pkey`: `UNIQUE (id)` `[CONFIRMED: apps/web/db/schema.sql:805, demo-db-observations.json:505-509]`
  - `idx_dental_doctor_commissions_doc`: `(doctor_id, status)` `[CONFIRMED: apps/web/db/schema.sql:1051, demo-db-observations.json:510-514]`
  - `idx_dental_doctor_commissions_invoice_item`: `(invoice_item_id)` `[CONFIRMED: apps/web/db/schema.sql:1052, demo-db-observations.json:515-519]`
  - `idx_dental_doctor_commissions_doctor_created`: `(doctor_id, created_at)` `[CONFIRMED: apps/web/db/schema.sql:823-824]`
  - `idx_dental_doctor_commissions_item_status`: `(invoice_item_id, status)` `[CONFIRMED: apps/web/db/schema.sql:826-827]`
  - `uq_dental_doctor_commissions_reversal_of`: `UNIQUE (reversal_of_id) WHERE reversal_of_id IS NOT NULL` `[CONFIRMED: apps/web/db/schema.sql:829-831]`
  - `uq_dental_doctor_commissions_pending_item`: `UNIQUE (invoice_item_id) WHERE status = 'pending'` `[CONFIRMED: apps/web/db/schema.sql:833-835]`
- **Runtime Migration & Preflight (`apps/web/src/app/api/utils/migration.js:294-452`)**: `runCommissionsHardeningMigration()` and `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql` define the exact same schema objects (`voided_at`, `void_reason`, `reversal_of_id`, the 4 indexes above, advisory lock `71429403`, and version `'20261015_commission_integrity_and_reversals_v1'`). Before creating the unique indexes, `preflightCommissionsHardeningMigration()` lists any duplicate `'pending'` `invoice_item_id` or duplicate `reversal_of_id` row IDs and aborts without changing anything if violations exist, allowing the app to continue operating safely `[CONFIRMED: apps/web/src/app/api/utils/migration.js:299-452, apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql:15-84]`.


### 2.2 `dental_procedure_commissions` (Per-Procedure Rate Overrides)
Defined in `apps/web/db/schema.sql:779-786, 1047-1048` `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:324-373, 476-502, 535-548]`.

```sql
-- apps/web/db/schema.sql:779-786
CREATE TABLE IF NOT EXISTS dental_procedure_commissions (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doctor_id, template_id)
);
```

| Column | Type | Nullable | Default | Constraints / Foreign Keys | Evidence |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` (`SERIAL`) | NO | `nextval(...)` | Primary Key (`dental_procedure_commissions_pkey`) | `[CONFIRMED: apps/web/db/schema.sql:780, demo-db-observations.json:325-333, 496-501]` |
| `doctor_id` | `INTEGER` | NO | — | `REFERENCES dental_users(id) ON DELETE CASCADE` | `[CONFIRMED: apps/web/db/schema.sql:781, demo-db-observations.json:335-343, 476-481]` |
| `template_id` | `INTEGER` | NO | — | `REFERENCES dental_procedure_templates(id) ON DELETE CASCADE` | `[CONFIRMED: apps/web/db/schema.sql:782, demo-db-observations.json:345-353, 489-494]` |
| `commission_rate` | `NUMERIC(5,2)` | NO | `0` | Override percentage rate for `(doctor_id, template_id)` | `[CONFIRMED: apps/web/db/schema.sql:783, demo-db-observations.json:355-363]` |
| `created_at` | `TIMESTAMPTZ` | NO | `NOW()` | Creation timestamp | `[CONFIRMED: apps/web/db/schema.sql:784, demo-db-observations.json:365-373]` |

**Constraints & Indexes**:
- `dental_procedure_commissions_doctor_id_template_id_key`: `UNIQUE (doctor_id, template_id)` `[CONFIRMED: apps/web/db/schema.sql:785, demo-db-observations.json:482-487, 530-534]`
- `idx_dental_procedure_commissions_doc`: `(doctor_id)` `[CONFIRMED: apps/web/db/schema.sql:1047, demo-db-observations.json:540-544]`
- `idx_dental_procedure_commissions_tpl`: `(template_id)` `[CONFIRMED: apps/web/db/schema.sql:1048, demo-db-observations.json:545-548]`

### 2.3 `dental_payroll_sheets` (Monthly Employee Payroll Sheets)
Defined in `apps/web/db/schema.sql:788-802, 1049-1050` `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:204-323, 458-475, 520-529]`.

```sql
-- apps/web/db/schema.sql:788-802
CREATE TABLE IF NOT EXISTS dental_payroll_sheets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  base_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_hours NUMERIC(12,2) NOT NULL DEFAULT 0,
  late_deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
  overtime_bonus NUMERIC(12,2) NOT NULL DEFAULT 0,
```

| Column | Type | Nullable | Default | Constraints / Notes | Evidence |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `id` | `INTEGER` (`SERIAL`) | NO | `nextval(...)` | Primary Key (`dental_payroll_sheets_pkey`) | `[CONFIRMED: apps/web/db/schema.sql:789, demo-db-observations.json:205-213, 458-462]` |
| `user_id` | `INTEGER` | NO | — | `REFERENCES dental_users(id) ON DELETE CASCADE`; `UNIQUE(user_id, month, year)` | `[CONFIRMED: apps/web/db/schema.sql:790, 801, demo-db-observations.json:464-475]` |
| `month` / `year` | `INTEGER` | NO | — | Calendar month (`1`–`12`) and 4-digit year | `[CONFIRMED: apps/web/db/schema.sql:791-792, demo-db-observations.json:225-243]` |
| `base_salary` | `NUMERIC(12,2)` | NO | `0` | Saved monthly base salary | `[CONFIRMED: apps/web/db/schema.sql:793, demo-db-observations.json:245-253]` |
| `total_hours` | `NUMERIC(12,2)` | NO | `0` | Hours worked (note: `POST /api/payroll` does not write this column) | `[CONFIRMED: apps/web/db/schema.sql:794, apps/web/src/app/api/payroll/route.js:301-316]` |
| `late_deductions` | `NUMERIC(12,2)` | NO | `0` | Tardiness deductions | `[CONFIRMED: apps/web/db/schema.sql:795, demo-db-observations.json:265-273]` |
| `overtime_bonus` | `NUMERIC(12,2)` | NO | `0` | Overtime bonus | `[CONFIRMED: apps/web/db/schema.sql:796, demo-db-observations.json:275-283]` |
| `net_payout` | `NUMERIC(12,2)` | NO | `0` | Persisted net payout (`base + commissions + overtime - deductions`) | `[CONFIRMED: apps/web/db/schema.sql:797, demo-db-observations.json:285-293]` |
| `status` | `TEXT` | NO | `'draft'` | Values used: `'draft'`, `'approved'`, `'paid'` | `[CONFIRMED: apps/web/db/schema.sql:798, apps/web/src/app/payroll/page.jsx:523-525]` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NO | `NOW()` | Audit timestamps | `[CONFIRMED: apps/web/db/schema.sql:799-800, demo-db-observations.json:305-323]` |
| *(commissions column)* | — | — | — | **No `commissions` column exists** in `dental_payroll_sheets`; `GET /api/payroll` computes `commissions` dynamically on every read | `[NOT FOUND: searched dental_payroll_sheets columns in apps/web/db/schema.sql:788-802 and demo-db-observations.json:204-323]` |

### 2.4 Commission Columns on `dental_users` and `dental_invoices`
| Table.Column | Type | Nullable | Default | Purpose | Evidence |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `dental_users.commission_rate` | `NUMERIC(5,2)` | YES | `0` | Doctor's default commission percentage (`0.00`–`100.00`) | `[CONFIRMED: apps/web/db/schema.sql:51, demo-db-observations.json:395-403]` |
| `dental_users.commission_mode` | `VARCHAR(20)` | YES | `'none'` | `'none'` (no commission) or `'flat_rate'` (UI) / `'percentage'` (tests) | `[CONFIRMED: apps/web/db/schema.sql:52, demo-db-observations.json:405-413]` |
| `dental_users.base_salary` | `NUMERIC(10,2)` | YES | `0` | Employee monthly base salary used in `GET /api/payroll` | `[CONFIRMED: apps/web/db/schema.sql:53, demo-db-observations.json:415-423]` |
| `dental_users.hourly_rate` | `NUMERIC(12,2)` | YES | `NULL` | Defined in schema and seed scripts; **never read** by `payroll/route.js` | `[CONFIRMED: apps/web/db/schema.sql:36, 45, apps/web/src/app/api/payroll/route.js:25-39]` |
| `dental_users.employment_type` | `TEXT` | NO | `'FULL_TIME'` | `'FULL_TIME'`, `'VISITING_SPECIALIST'`, or `'PART_TIME'` (seed) | `[CONFIRMED: apps/web/db/schema.sql:35, 44, demo-db-observations.json:375-383]` |
| `dental_invoices.commissions_processed` | `BOOLEAN` | YES | `false` | Set to `true` when invoice is fully paid & synced; reset to `false` on new payment | `[CONFIRMED: apps/web/db/schema.sql:324, apps/web/src/app/api/commissions/sync/route.js:328-332, apps/web/src/app/api/financial/payments/route.js:198]` |

### 2.5 Relational Text Diagram
Notice that `dental_invoice_items` does **not** have a `template_id` column in `schema.sql` (`apps/web/db/schema.sql:326-364`); instead, `source_type` and `source_id` soft-link each invoice item to `dental_appointment_procedures`, `dental_treatment_plan_items`, or `dental_lab_orders` `[CONFIRMED: apps/web/db/schema.sql:329-332, apps/web/src/app/api/commissions/sync/route.js:149-221]`. Likewise, `dental_payroll_sheets` links to `dental_users(id)` and `(month, year)` rather than via a foreign key on `dental_doctor_commissions` `[CONFIRMED: apps/web/db/schema.sql:788-816]`.

```text
dental_users (id, commission_mode, commission_rate, base_salary)
  ├──< dental_procedure_commissions (doctor_id, template_id, commission_rate) >── dental_procedure_templates (id)
  ├──< dental_payroll_sheets (user_id, month, year, net_payout, status)  [matched by doctor_id + created_at month/year]
  └──< dental_doctor_commissions (id, doctor_id, invoice_item_id, commission_amount, commission_rate, status, reversal_of_id, created_at)
         │  └──< self-FK: reversal_of_id ──> dental_doctor_commissions (id) [ON DELETE SET NULL]
         ▼
       dental_invoice_items (id, invoice_id, source_type, source_id, appointment_id, treatment_plan_id, total) [ON DELETE CASCADE]
         │
         ├──> dental_invoices (id, status, total, paid_amount, discount, tax_amount, appointment_id, treatment_plan_id, commissions_processed)
         │      └──< dental_payments (id, invoice_id, amount, created_at) [ON DELETE SET NULL]
         │
         ├──> [when source_type = 'procedure'] ──> dental_appointment_procedures (id = source_id, appointment_id, template_id)
         │                                            └──> dental_appointments (id, dentist_id, treatment_plan_id)
         ├──> [when source_type IN ('treatment_plan_item','treatment_plan')] ──> dental_treatment_plan_items (id = source_id, plan_id, template_id, appointment_id)
         │                                                                          ├──> dental_treatment_plans (id, dentist_id, approved_by)
         │                                                                          └──> dental_appointments (id, dentist_id)
         └──> [when source_type = 'lab_order'] ──> dental_lab_orders (id = source_id OR invoice_id, doctor_id, patient_fee, cost, treatment_plan_id, procedure_id)
```



---

## 3. Configuration

### 3.1 Where Commission Mode and Default Rate Are Set
- **Screen**: `/users` (`apps/web/src/app/users/page.jsx`) under the **Commissions** tab (`tab === "commissions"`, `line 409`) `[CONFIRMED: apps/web/src/app/users/page.jsx:409, 818-898]`.
- **Who Appears in the Sidebar List**: The left sidebar titled `t("Doctors")` renders **every user returned by `/api/users` (`users.map(u => ...)`) regardless of role** (including Administrators, Dentists, Receptionists, etc.) `[CONFIRMED: apps/web/src/app/users/page.jsx:821-839]`.
- **Mode Selector**: Dropdown (`<select>`) offering two options:
  - `value="none"` (`t("None (No Commission)")`) `[CONFIRMED: apps/web/src/app/users/page.jsx:872]`
  - `value="flat_rate"` (`t("Flat Percentage on Total")`) `[CONFIRMED: apps/web/src/app/users/page.jsx:873]`
  - Changing the dropdown immediately sends `PUT /api/users/:id` with `{ commission_mode: val }` `[CONFIRMED: apps/web/src/app/users/page.jsx:857-869]`.
  - Note: The sync engine checks only `if (mode === 'none' || baseRate <= 0) continue;` (`apps/web/src/app/api/commissions/sync/route.js:252`), and `GET /api/payroll` checks `if (emp.commission_mode && emp.commission_mode !== 'none')` (`apps/web/src/app/api/payroll/route.js:175`). Therefore, any non-`'none'` string (such as `'flat_rate'` or `'percentage'`) behaves identically as a percentage commission mode `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:233, 252; apps/web/src/app/api/payroll/route.js:175]`.
- **Default Rate Input**: Numeric input (`<input type="number">`) labeled `t("Default Commission Rate (%):")`, disabled when `commission_mode === "none"` (`line 885`). On blur (`onBlur`), it calls `updateBaseCommission(activeDoctor.commission_rate)`, which sends `PUT /api/users/:id` with `{ commission_rate: val }` `[CONFIRMED: apps/web/src/app/users/page.jsx:314-334, 878-887]`.
- **API Endpoint**: `PUT /api/users/:id` (`apps/web/src/app/api/users/[id]/route.js:77-182`) updates `commission_rate` and `commission_mode` in `dental_users` (`lines 143-144`) `[CONFIRMED: apps/web/src/app/api/users/[id]/route.js:94-95, 133-148]`.

### 3.2 Defaults for a New Doctor
- **Database Schema Defaults**: `commission_rate NUMERIC(5,2) DEFAULT 0`, `commission_mode VARCHAR(20) DEFAULT 'none'`, `base_salary NUMERIC(10,2) DEFAULT 0` `[CONFIRMED: apps/web/db/schema.sql:51-53]`.
- **User Creation Endpoint (`POST /api/users`)**: Although a code comment at `apps/web/src/app/api/users/route.js:70-71` says *"Visiting specialists default to per_procedure, normal to none"*, the SQL `INSERT` hard-codes `'none'` for every new user regardless of role and omits `commission_rate` (which defaults to `0.00`) `[CONFIRMED: apps/web/src/app/api/users/route.js:70-76]`:
```javascript
// apps/web/src/app/api/users/route.js:70-76
      // Determine default commission mode based on role (visiting vs normal)
      // Visiting specialists default to per_procedure, normal to none
      const newUser = await sql`
        INSERT INTO dental_users (email, password_hash, first_name, last_name, role_id, phone, commission_mode)
        VALUES (${email.toLowerCase()}, ${hash}, ${first_name}, ${last_name}, ${role_id}, ${phone || null}, 'none')
        RETURNING id, email, first_name, last_name, role_id, phone, is_active, created_at
      `;
```

**Indexes on `dental_payroll_sheets`**: `dental_payroll_sheets_pkey (id)`, `dental_payroll_sheets_user_id_month_year_key UNIQUE (user_id, month, year)`, `idx_dental_payroll_sheets_user (user_id)`, `idx_dental_payroll_sheets_status (status)` `[CONFIRMED: apps/web/db/schema.sql:801, 1049-1050, demo-db-observations.json:520-534]`.


### 3.3 Per-Procedure Overrides (Screen, Endpoint, Precedence)
- **API Endpoints**:
  - `GET /api/commissions?doctor_id=:id` (`apps/web/src/app/api/commissions/route.js:4-25`) reads `id, doctor_id, template_id as procedure_id, commission_rate` from `dental_procedure_commissions` `[CONFIRMED: apps/web/src/app/api/commissions/route.js:14-18]`.
  - `POST /api/commissions` (`apps/web/src/app/api/commissions/route.js:27-59`) upserts `(doctor_id, template_id, commission_rate)` into `dental_procedure_commissions` using `ON CONFLICT (doctor_id, template_id) DO UPDATE SET commission_rate = EXCLUDED.commission_rate` `[CONFIRMED: apps/web/src/app/api/commissions/route.js:36-42]`.
  - `DELETE /api/commissions/:id` (`apps/web/src/app/api/commissions/[id]/route.js:4-27`) deletes a row by `id` from `dental_procedure_commissions` `[CONFIRMED: apps/web/src/app/api/commissions/[id]/route.js:12]`.
- **Screen Status (Dead UI Handlers, No Rendered Form)**:
  - `apps/web/src/app/users/page.jsx` defines state variables `procedures`, `doctorCommissions`, `commissionForm` (`lines 43-45`) and handler functions `loadCommissions` (`lines 254-266`), `handleSaveCommission` (`lines 272-293`), and `deleteCommission` (`lines 295-312`) `[CONFIRMED: apps/web/src/app/users/page.jsx:43-45, 254-312]`.
  - Selecting a doctor in the Commissions tab calls `loadCommissions(activeDoctor.id)` (`GET /api/commissions?doctor_id=...`) `[CONFIRMED: apps/web/src/app/users/page.jsx:268-270]`.
  - However, **no JSX in `apps/web/src/app/users/page.jsx` (or any other file in `apps/web/src/`) renders `doctorCommissions`, `commissionForm`, `handleSaveCommission`, or `deleteCommission`** `[NOT FOUND: searched apps/web/src/ for handleSaveCommission, deleteCommission, doctorCommissions, commissionForm; apps/web/src/app/users/page.jsx:844-895 ends the Commissions card immediately after the Default Commission Rate input]`.
- **Precedence in Calculation (`apps/web/src/app/api/commissions/sync/route.js:232-252`)**:
  1. Start with `baseRate = parseFloat(doctor[0].commission_rate) || 0` and `mode = doctor[0].commission_mode || 'none'` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:232-233]`.
  2. If `templateId` was resolved for the line item, query `dental_procedure_commissions` for `(doctor_id, template_id)`. If a row exists **and** `parseFloat(specRate[0].commission_rate) > 0`, replace `baseRate` with that override rate `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:236-250]`. (Note: an override rate of `0` is ignored because of `> 0`, falling back to `dental_users.commission_rate` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:247]`.)
  3. After checking the override, if `mode === 'none' || baseRate <= 0`, skip the item (`continue`) — meaning `mode === 'none'` blocks commission even if a per-procedure override exists `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:252]`.

### 3.4 Permissions Needed to Change Each Setting
| Configuration Action | Endpoint | Permission Checked | Evidence |
| :--- | :--- | :--- | :--- |
| View users & their `commission_mode` / `commission_rate` | `GET /api/users` | `user_management` (without it, returns sanitized active staff list without commission fields) | `[CONFIRMED: apps/web/src/app/api/users/route.js:13-30]` |
| Change doctor `commission_mode` or `commission_rate` | `PUT /api/users/:id` | `user_management` (or `Administrator` role) | `[CONFIRMED: apps/web/src/app/api/users/[id]/route.js:80]` |
| Change doctor `base_salary` (via Payroll save) | `POST /api/payroll` | `edit_financial` (or `Administrator` role) | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:284, 296]` |
| View per-procedure overrides | `GET /api/commissions` | `view_financial` (or `Administrator` role) | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:6]` |
| Create/update per-procedure override | `POST /api/commissions` | `edit_financial` (or `Administrator` role) | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:29]` |
| Delete per-procedure override | `DELETE /api/commissions/:id` | `edit_financial` (or `Administrator` role) | `[CONFIRMED: apps/web/src/app/api/commissions/[id]/route.js:6]` |


---

## 4. End-to-End Flow

The Mermaid diagram below traces the exact code path today from performing a clinical procedure or lab order through invoicing, payment collection, commission sync, payroll sheet finalization, and invoice cancellation `[CONFIRMED: apps/web/src/app/api/patients/[id]/unbilled/route.js:14-233, apps/web/src/app/api/financial/invoices/route.js:465-756, apps/web/src/app/api/financial/payments/route.js:169-217, apps/web/src/app/api/commissions/sync/route.js:6-348, apps/web/src/app/api/payroll/route.js:6-357]`.

```mermaid
flowchart TD
  subgraph Clinical["1. Clinical Work & Lab Orders"]
    A1["Appointment Completed (status = 'completed')<br/>Procedures in dental_appointment_procedures"]
    A2["Approved Treatment Plan Item<br/>linked to completed Appointment"]
    A3["Lab Order in dental_lab_orders<br/>(status NOT IN 'cancelled','archived', invoice_id IS NULL)"]
  end

  subgraph Invoicing["2. Invoice Creation (POST /api/financial/invoices)"]
    B1["GET /api/patients/:id/unbilled<br/>loads unbilled procedures, plan items, lab orders"]
    B2["POST /api/financial/invoices<br/>Inserts dental_invoices (status='pending', commissions_processed=false)<br/>Inserts dental_invoice_items (source_type, source_id, total)<br/>Marks procedures/appointments/plan items is_invoiced=true<br/>Sets dental_lab_orders.invoice_id = invoiceId<br/>NO commission rows created yet"]
  end

  subgraph Payment["3. Payment Recording (POST /api/financial/payments)"]
    C1["Allocates payment to target invoice<br/>(and oldest unpaid patient invoices if excess)"]
    C2["Inserts dental_payments row(s)<br/>Updates dental_invoices: paid_amount, status ('partial' or 'paid'),<br/>commissions_processed = false"]
    C3["Automatically calls syncCommissionsForInvoices(allocatedInvoiceIds)"]
  end

  subgraph Sync["4. Commission Sync Engine (syncCommissionsForInvoices)"]
    D0["Also triggered manually via POST /api/commissions/sync<br/>(or alias POST /api/payroll/sync)"]
    D1["Loads invoice items, payments (SUM(amount), MAX(created_at)),<br/>and linked lab orders"]
    D2["Cash Waterfall:<br/>cashForCommissions = max(0, totalPaid - totalLabCosts)<br/>fractionCollected = min(1, cashForCommissions / (invoiceTotal - totalLabCosts))"]
    D3["Per-Line Routing & Base:<br/>• Lab order: lo.doctor_id on max(0, patient_fee - cost)<br/>• Non-lab: appt/plan dentist on item.total<br/>• Rate: procedure override (>0) else user commission_rate"]
    D4["Accrual Write (atomic transaction):<br/>• No existing row: INSERT status='pending', created_at=latestPaymentAt<br/>• Existing 'pending' row & delta > 0.005: UPDATE commission_amount<br/>• Existing 'paid' row & delta > 0.005: INSERT new 'pending' row for delta<br/>• If paid in full: UPDATE dental_invoices SET commissions_processed=true"]
  end

  subgraph Payroll["5. Monthly Payroll (GET & POST /api/payroll)"]
    E1["GET /api/payroll?month=M&year=Y<br/>Filters commissions WHERE created_at IN [startDate, endDate)<br/>in clinic timezone AND status NOT IN ('voided','cancelled')<br/>Overlays live commission total onto saved sheet if one exists"]
    E2["POST /api/payroll (Save Payroll modal)<br/>Upserts dental_payroll_sheets & updates dental_users.base_salary<br/>• If status === 'paid': marks period 'pending' commissions as 'paid'<br/>• If status changed from 'paid' to non-'paid': reverts period 'paid' commissions to 'pending'"]
  end

  subgraph Cancel["6. Invoice Cancellation (PUT /api/financial/invoices, action='cancel')"]
    F1{"SUM(dental_payments.amount) > 0?"}
    F2["HTTP 400 Blocked:<br/>'Cannot cancel invoice with recorded payments'"]
    F3{"Was commission 'paid' or in an<br/>'approved'/'paid' payroll sheet?"}
    F4["INSERT negative row:<br/>status='reversed', reversal_of_id=comm.id,<br/>commission_amount = -abs(amount)"]
    F5["UPDATE existing row:<br/>status='voided', voided_at=NOW(),<br/>void_reason='Invoice cancelled'"]
  end

  A1 & A2 & A3 --> B1 --> B2 --> C1 --> C2 --> C3 --> D1
  D0 --> D1 --> D2 --> D3 --> D4 --> E1 --> E2
  B2 -. "Unpaid invoice cancelled" .-> F1
  D4 -. "If commission existed on unpaid invoice" .-> F1
  F1 -- "Yes" --> F2
  F1 -- "No (paid == 0)" --> F3
  F3 -- "Yes" --> F4
  F3 -- "No" --> F5
```


---

## 5. Trigger Points

Every place in the codebase that creates, updates, or deletes rows in `dental_doctor_commissions` or `dental_procedure_commissions` is listed below. No scheduled cron job or background timer touches commissions (`processOverdueInvoices` in `apps/web/src/app/api/utils/overdue-invoices.js:11-15` explicitly states commissions are not touched when marking invoices overdue) `[CONFIRMED: apps/web/src/app/api/utils/overdue-invoices.js:11-15] [NOT FOUND: searched codebase for setInterval, cron, and schedule references to commissions]`.

### 5.1 Server-Side Code Paths That Create, Update, or Delete Commission Rows
| # | Operation | Table Written | File & Lines | Trigger Condition | Evidence |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Insert new `'pending'` commission row** | `dental_doctor_commissions` (`INSERT`) | `apps/web/src/app/api/commissions/sync/route.js:285-320` | Inside `syncCommissionsForInvoices()` when an invoice item has no prior active commission row, or when prior row(s) are already `'paid'` and `accruedAmount > totalRecorded + 0.005`. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:274-320]` |
| 2 | **Update `'pending'` commission amount upward** | `dental_doctor_commissions` (`UPDATE`) | `apps/web/src/app/api/commissions/sync/route.js:278-283, 321-327` | Inside `syncCommissionsForInvoices()` when an additional payment increases `accruedAmount` above `totalRecorded + 0.005` and an existing row with `status = 'pending'` exists for that `invoice_item_id`. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:274-283, 321-327]` |
| 3 | **Auto-sync after payment creation** | `dental_doctor_commissions` (`INSERT` / `UPDATE`) | `apps/web/src/app/api/financial/payments/route.js:198, 208-217` | `POST /api/financial/payments` sets `commissions_processed = false` on every allocated invoice and calls `await syncCommissionsForInvoices(allocatedInvoiceIds)`. Errors are caught and logged without failing the payment response. | `[CONFIRMED: apps/web/src/app/api/financial/payments/route.js:194-217]` |
| 4 | **Manual sync endpoint** | `dental_doctor_commissions` (`INSERT` / `UPDATE`) | `apps/web/src/app/api/commissions/sync/route.js:350-386` (and alias `apps/web/src/app/api/payroll/sync/route.js:1-5`) | `POST /api/commissions/sync` (or `POST /api/payroll/sync`) calls `syncCommissionsForInvoices(targetInvoiceIds, { month, year, force })`. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:350-386, apps/web/src/app/api/payroll/sync/route.js:3-5]` |
| 5 | **Mark `'pending'` commissions as `'paid'` on payroll payout** | `dental_doctor_commissions` (`UPDATE`) | `apps/web/src/app/api/payroll/route.js:319-326` | `POST /api/payroll` with `status === "paid"` updates rows for `doctor_id = user_id` where `status = 'pending'` and `created_at >= startDate AND created_at < endDate`. | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:319-326]` |
| 6 | **Revert `'paid'` commissions back to `'pending'`** | `dental_doctor_commissions` (`UPDATE`) | `apps/web/src/app/api/payroll/route.js:327-335` | `POST /api/payroll` when an existing payroll sheet had `status === "paid"` and is saved with `status !== "paid"` (`'draft'` or `'approved'`), reverting rows with `status = 'paid'` in `[startDate, endDate)` back to `'pending'`. | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:327-335]` |
| 7 | **Void commission on invoice cancellation** | `dental_doctor_commissions` (`UPDATE`) | `apps/web/src/app/api/financial/invoices/route.js:746-752` | `PUT /api/financial/invoices` (`action: "cancel"` or `status: "cancelled"`) when `paid_amount == 0` and the commission row is not `'paid'` and not in an `'approved'`/`'paid'` payroll sheet: sets `status = 'voided'`, `voided_at = NOW()`, `void_reason = 'Invoice cancelled'`. | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:730-752]` |
| 8 | **Insert negative reversal row on invoice cancellation** | `dental_doctor_commissions` (`INSERT`) | `apps/web/src/app/api/financial/invoices/route.js:734-745` | `PUT /api/financial/invoices` (`action: "cancel"`) when `paid_amount == 0` and the commission row has `status === 'paid'` or falls in an `'approved'`/`'paid'` payroll sheet: inserts row with `commission_amount = -Math.abs(amount)`, `status = 'reversed'`, `reversal_of_id = comm.id`. | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:730-745]` |
| 9 | **Upsert or delete per-procedure override** | `dental_procedure_commissions` (`INSERT ... ON CONFLICT`, `DELETE`) | `apps/web/src/app/api/commissions/route.js:36-42`, `apps/web/src/app/api/commissions/[id]/route.js:12` | `POST /api/commissions` upserts an override; `DELETE /api/commissions/:id` deletes an override. | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:36-42, apps/web/src/app/api/commissions/[id]/route.js:12]` |
| 10 | **Truncate all tables on full database reset** | `dental_doctor_commissions`, `dental_procedure_commissions`, `dental_payroll_sheets` (`TRUNCATE ... CASCADE`) | `apps/web/src/app/api/settings/reset/route.js:27-29, 83` | `POST /api/settings/reset` with `{ confirmation: "DELETE EVERYTHING" }`. | `[CONFIRMED: apps/web/src/app/api/settings/reset/route.js:18-29, 83]` |
| 11 | **CLI Seed Scripts** | `dental_doctor_commissions` (`INSERT`) | `apps/web/scripts/seed-demo.mjs:677-684`, `apps/web/scripts/seed-payroll.mjs:88-94` | Running `seed-demo.mjs` (inserts alternating `'approved'` and `'pending'` rows) or `seed-payroll.mjs` (inserts `'pending'` rows). | `[CONFIRMED: apps/web/scripts/seed-demo.mjs:677-684, apps/web/scripts/seed-payroll.mjs:88-94]` |


### 5.2 Every UI Button That Starts a Commission Creation, Update, or Void/Reversal
| Screen (`Route`) | Button Label | Component File & Lines | API Called | Commission Effect | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Payroll (`/payroll`) | **Sync Commissions** | `apps/web/src/app/payroll/page.jsx:82-101, 141-160` | `POST /api/commissions/sync` with `{ month, year }` | Runs `syncCommissionsForInvoices(null, { month, year })` to insert/update `'pending'` commission rows. | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:86-90, 142-160]` |
| Financial (`/financial`) | **Record Payment** (submit button inside Record Payment modal) | `apps/web/src/app/financial/page.jsx:310-338, 1737-1752` | `POST /api/financial/payments` | Records payment, resets `commissions_processed = false`, and auto-runs `syncCommissionsForInvoices(allocatedInvoiceIds)`. | `[CONFIRMED: apps/web/src/app/financial/page.jsx:315, apps/web/src/app/api/financial/payments/route.js:211-217]` |
| Payroll (`/payroll`) | **Edit / Pay** → **Save Payroll** (inside Review Payroll modal) | `apps/web/src/app/payroll/page.jsx:58-79, 376-381, 532` | `POST /api/payroll` | Upserts `dental_payroll_sheets`; if `status === 'paid'`, marks `'pending'` commissions in that month as `'paid'`; if changed away from `'paid'`, reverts `'paid'` commissions in that month to `'pending'`. | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:63-67, 532; apps/web/src/app/api/payroll/route.js:319-335]` |
| Financial (`/financial`) | **Cancel** (on an invoice row with `paid == 0`) | `apps/web/src/app/financial/page.jsx:339-360, 916-933` | `PUT /api/financial/invoices` with `{ id, action: "cancel" }` | If any commission rows exist for that unpaid invoice, marks open rows `'voided'` or inserts negative `'reversed'` rows. | `[CONFIRMED: apps/web/src/app/financial/page.jsx:343-348, 917-932; apps/web/src/app/api/financial/invoices/route.js:724-753]` |
| Settings (`/settings`) | **Reset Database** (with `"DELETE EVERYTHING"`) | `apps/web/src/app/settings/page.jsx:567-598` | `POST /api/settings/reset` | Truncates `dental_doctor_commissions`, `dental_procedure_commissions`, and `dental_payroll_sheets`. | `[CONFIRMED: apps/web/src/app/api/settings/reset/route.js:27-29, 83]` |

---

## 6. Calculation

All commission calculations happen inside `syncCommissionsForInvoices()` in `apps/web/src/app/api/commissions/sync/route.js:88-303` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:88-303]`.

### 6.1 Exact Formula, Base, Order of Operations, Rounding, and Number Types
1. **Cash Collected & Invoice Total (`lines 89-97`)**:
   - `recordedPaid = parseFloat(payRows[0]?.paid_amount || 0)` where `payRows` sums `dental_payments.amount` for `invoice_id` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:89-94]`.
   - `invoiceTotal = parseFloat(inv.total || 0)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:96]`.
   - `totalPaid = inv.status === "paid" ? Math.max(invoiceTotal, recordedPaid) : recordedPaid` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:97]`.
2. **Lab Cost Pool & Cash Waterfall Ratio (`lines 127-139`)**:
   - `totalLabCosts`: sum of `parseFloat(lo.cost || 0)` across all lab orders linked to the invoice (`WHERE invoice_id = ${invoice_id}` or referenced by `item.source_id`/`item.lab_order_id`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:100-130]`.
   - `cashForCommissions = Math.max(0, totalPaid - totalLabCosts)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:133]`.
   - `totalNonLabPool = Math.max(0, invoiceTotal - totalLabCosts)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:134]`.
   - `fractionCollected`: if `inv.status === "paid"` or `totalPaid >= invoiceTotal`, `fractionCollected = 1.0`; otherwise `totalNonLabPool > 0 ? Math.min(1.0, cashForCommissions / totalNonLabPool) : 0` (not rounded before multiplying) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:136-139]`.
3. **Line-Item Commissionable Base (`lines 147, 161-165`)**:
   - For non-lab lines: `commissionableBase = parseFloat(item.total || 0)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:147]`.
   - For lab order lines (`source_type === "lab_order"` or `Boolean(item.lab_order_id)`): `pFee = parseFloat(lo.patient_fee != null ? lo.patient_fee : item.total || 0)`, `lCost = parseFloat(lo.cost || 0)`, `commissionableBase = Math.max(0, pFee - lCost)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:149-165]`.
4. **Full Line Commission & Proportioned Accrual (`lines 254-260`)**:
```javascript
// apps/web/src/app/api/commissions/sync/route.js:254-260
        // Calculate doctor's line-item commission (clinic absorbs header discount)
        const fullCommission = parseFloat(((commissionableBase * baseRate) / 100).toFixed(2));
        if (fullCommission <= 0) continue;

        // Apply waterfall collection proportion
        const accruedAmount = parseFloat((fullCommission * fractionCollected).toFixed(2));
        if (accruedAmount <= 0) continue;
```
5. **Incremental Delta & Rounding (`lines 269-293`)**:
   - All arithmetic in JavaScript uses IEEE-754 double-precision floats (`parseFloat(...)`) rounded at each step with `.toFixed(2)` and persisted into PostgreSQL `NUMERIC(12,2)` (`commission_amount`) and `NUMERIC(5,2)` (`commission_rate`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:255, 259, 277, 281; apps/web/db/schema.sql:808-809]`.
   - When prior active (`status NOT IN ('voided', 'cancelled')`) rows exist for `item.id`, `totalRecorded` is their sum. If `accruedAmount > totalRecorded + 0.005`, `delta = parseFloat((accruedAmount - totalRecorded).toFixed(2))` is added to the existing `'pending'` row or inserted as a new `'pending'` row `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:263-293]`.


### 6.2 Treatment of Discounts, Taxes, Partial Payments, and Lab Costs
- **Bundle / Line-Level Discounts**: When an invoice is created (`POST /api/financial/invoices`), `item.total = quantity * discountedUnitPrice`, so any procedure bundle discount or per-line price override is already baked into `dental_invoice_items.total` and reduces `commissionableBase` `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:432-435, apps/web/src/app/api/commissions/sync/route.js:147]`.
- **Invoice-Header Discounts (`dental_invoices.discount`)**:
  - When an invoice is **fully paid** (`inv.status === "paid"` or `totalPaid >= invoiceTotal`), `fractionCollected = 1.0` and `commissionableBase = item.total`. The clinic absorbs 100% of the invoice-header discount (`apps/web/src/app/api/commissions/sync/route.js:254`, behavior trace `e`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:136-139, 147, 254; scripts/audit/commission-trace/behavior-traces-output.json:88-117]`.
  - When an invoice is **partially paid**, `fractionCollected` divides `cashForCommissions` by `totalNonLabPool = invoiceTotal - totalLabCosts` (where `invoiceTotal` is already net of the header discount), so once cumulative payments reach the discounted `invoiceTotal`, `fractionCollected` reaches `1.0` and the doctor still receives 100% of `fullCommission` based on pre-header-discount `item.total` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:134-139]`.
- **Taxes (`dental_invoices.tax_rate`, `tax_amount`)**:
  - `dental_invoice_items.total` is pre-tax (`quantity * discountedUnitPrice`), so `fullCommission` on a fully paid invoice does **not** include tax `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:435, apps/web/src/app/api/commissions/sync/route.js:147]`.
  - However, on a **partially paid** invoice with `tax_amount > 0`, `invoiceTotal` in the denominator of `fractionCollected = cashForCommissions / (invoiceTotal - totalLabCosts)` includes `tax_amount` (`apps/web/src/app/api/commissions/sync/route.js:96, 134, 138`), which slightly lowers `fractionCollected` during partial payment until the full tax-inclusive `invoiceTotal` is paid `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:96, 134, 138]`.
- **Partial Payments**:
  - Handled via the cash waterfall: `cashForCommissions = Math.max(0, totalPaid - totalLabCosts)`. Until `totalPaid > totalLabCosts`, `cashForCommissions = 0` and zero commission accrues on any line of the invoice `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:133-139, 259-260]`.
  - Once `totalPaid > totalLabCosts`, every eligible line on the invoice accrues `round(fullCommission * fractionCollected, 2)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:258-260]`.
- **Lab Vendor Costs (`dental_lab_orders.cost`)**:
  - Deducted in **two** places: (1) from the lab order's own `commissionableBase = Math.max(0, pFee - lCost)` (`lines 161-165`), and (2) from collected cash first in the invoice-wide waterfall `cashForCommissions = Math.max(0, totalPaid - totalLabCosts)` (`lines 127-135`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:127-135, 161-165]`.


### 6.3 Calculation by Line Type
| Line Type (`dental_invoice_items.source_type`) | Commissionable Base | Rate Used | Discounts / Taxes / Lab Cost Effect | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **1. Appointment Procedure** (`source_type = 'procedure'`) | `parseFloat(item.total \|\| 0)` (`quantity * discounted_unit_price`) | Override in `dental_procedure_commissions` for `(doctor_id, ap.template_id)` if `> 0`; else `dental_users.commission_rate` | Bundle/line discount reduces `item.total`; clinic absorbs invoice-header discount; pre-tax base | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:147, 168-180, 236-255]` |
| **2. Treatment Plan Item** (`source_type = 'treatment_plan_item'` or `'treatment_plan'`) | `parseFloat(item.total \|\| 0)` | Override in `dental_procedure_commissions` for `(doctor_id, tpi.template_id)` if `> 0`; else `dental_users.commission_rate` | Bundle/plan item discount reduces `item.total`; clinic absorbs invoice-header discount; pre-tax base | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:147, 183-196, 236-255]` |
| **3. Lab Order** (`source_type = 'lab_order'` or `item.lab_order_id` set) | `Math.max(0, pFee - lCost)` where `pFee = lo.patient_fee ?? item.total` and `lCost = lo.cost` | `dental_users.commission_rate` only (`templateId` is `null` on `dental_invoice_items`, and `lo.procedure_id` is not queried for template overrides) | Lab cost (`lo.cost`) is subtracted from `patient_fee`; if `patient_fee <= cost`, base is `0` and no row is created | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:149-166, 236]` |
| **4. Other / Custom Manual Invoice Line** (`source_type = 'appointment'` or `NULL`) | `parseFloat(item.total \|\| 0)` **if** the invoice itself has `inv.treatment_plan_id` or `inv.appointment_id` so a doctor can be resolved; otherwise skipped (`!doctorId`) | `dental_users.commission_rate` (`templateId` is `null`) | If created on a standalone invoice with no appointment or treatment plan link, `doctorId` is `null` and **zero commission** is generated | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:199-223]` |
| **5. Product / Inventory Sale Line** | **No product invoice line type exists** in the codebase (`dental_inventory_items` cannot be added as a `source_type` in `/api/patients/:id/unbilled` or `financial/page.jsx`). If typed manually as a custom line on an appointment-linked invoice, it is treated identically to an "Other / Custom" line and pays commission if the invoice has `appointment_id` or `treatment_plan_id`. | `dental_users.commission_rate` (if invoice-level fallback matches a doctor) | No code distinguishes product lines from service lines on an invoice | `[NOT FOUND: searched apps/web/src/app/api/commissions/ and apps/web/src/app/api/financial/ for product or inventory_item source_type]` |

---

## 7. Routing (Who Is Credited)

Routing is evaluated per line item inside `syncCommissionsForInvoices()` (`apps/web/src/app/api/commissions/sync/route.js:149-223`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:149-223]`.

### 7.1 Precedence List, Fallbacks, and SQL Joins by Line Type

#### A. Lab Order Lines (`item.source_type === "lab_order"` or `Boolean(item.lab_order_id)`)
1. **Sole Source (`lo.doctor_id`)**: Looks up `lo` in `labOrdersById` (populated from `SELECT id, doctor_id, patient_fee, cost FROM dental_lab_orders WHERE invoice_id = ${invoice_id}` and `WHERE id = ANY(${missingLabIds}::int[])`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:100-124, 152-160]`.
2. **No Fallbacks**: If `!lo || !lo.doctor_id`, the loop executes `continue` (`line 158`) — it **never** falls back to the appointment dentist, treatment plan dentist, or `inv.created_by` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:157-160]`.
```javascript
// apps/web/src/app/api/commissions/sync/route.js:157-160
          const lo = labOrdersById.get(labOrderId);
          if (!lo || !lo.doctor_id) continue;
          doctorId = lo.doctor_id;
```

#### B. Appointment Procedure Lines (`item.source_type === "procedure"`)
Evaluated in strict order (`apps/web/src/app/api/commissions/sync/route.js:168-221`):
1. **Procedure's Joined Appointment Dentist (`a.dentist_id`)**:
```sql
-- apps/web/src/app/api/commissions/sync/route.js:170-174
SELECT ap.appointment_id, ap.template_id, a.dentist_id
FROM dental_appointment_procedures ap
JOIN dental_appointments a ON ap.appointment_id = a.id
WHERE ap.id = ${item.source_id} LIMIT 1
```
2. **Fallback 1 (`item.appointment_id`)**: `appointmentDoctors[item.appointment_id]` from `SELECT id, dentist_id FROM dental_appointments WHERE id = ANY(...)` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:82, 199-201]`.
3. **Fallback 2 (`item.treatment_plan_id`)**: `plan[0].dentist_id || plan[0].approved_by` from `SELECT dentist_id, approved_by FROM dental_treatment_plans WHERE id = ${item.treatment_plan_id} LIMIT 1` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:204-207]`.
4. **Fallback 3 (`inv.treatment_plan_id`)**: `plan[0].dentist_id || plan[0].approved_by` from `dental_treatment_plans` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:210-213]`.
5. **Fallback 4 (`inv.appointment_id`)**: `appointmentDoctors[inv.appointment_id]` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:216-218]`.
6. **If Nothing Matches**: `if (!doctorId) continue;` (`line 223`). It does **not** fall back to `inv.created_by` (`line 220`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:220-223]`.


#### C. Treatment Plan Item Lines (`item.source_type === "treatment_plan_item"` or `"treatment_plan"`)
Evaluated in strict order (`apps/web/src/app/api/commissions/sync/route.js:183-221`):
1. **Joined Plan Item Query (`tpiRows[0].appt_dentist_id || tpiRows[0].plan_dentist_id || tpiRows[0].approved_by`)**:
```sql
-- apps/web/src/app/api/commissions/sync/route.js:185-190
SELECT tpi.template_id, tpi.appointment_id, tp.dentist_id as plan_dentist_id, tp.approved_by, a.dentist_id as appt_dentist_id
FROM dental_treatment_plan_items tpi
LEFT JOIN dental_treatment_plans tp ON tpi.plan_id = tp.id
LEFT JOIN dental_appointments a ON tpi.appointment_id = a.id
WHERE tpi.id = ${item.source_id} LIMIT 1
```
2. **Fallbacks**: Same Fallbacks 1–4 as above (`item.appointment_id` → `item.treatment_plan_id` → `inv.treatment_plan_id` → `inv.appointment_id`), then `if (!doctorId) continue;` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:193-223]`.

#### D. Other / Custom Lines (`item.source_type === "appointment"` or `null`)
Skips steps 1 and 2 and evaluates Fallbacks 1–4 (`item.appointment_id` → `item.treatment_plan_id` → `inv.treatment_plan_id` → `inv.appointment_id`). If none resolves a `doctorId`, skips the line (`continue`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:199-223]`.

### 7.2 What Happens When the Dentist Differs Between Appointment, Plan, and Lab Order
- **Appointment Dentist vs. Treatment Plan Dentist**:
  - For an **Appointment Procedure** (`source_type = 'procedure'`), the **appointment dentist** (`a.dentist_id`) wins (`line 177`). The treatment plan dentist is only consulted if the appointment has no `dentist_id` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:170-180, 204-213]`.
  - For a **Treatment Plan Item** (`source_type = 'treatment_plan_item'`), `line 193` evaluates `tpiRows[0].appt_dentist_id || tpiRows[0].plan_dentist_id || tpiRows[0].approved_by`. Because `POST /api/financial/invoices` (`apps/web/src/app/api/financial/invoices/route.js:316-335`) requires every invoiced treatment plan item to have a completed linked appointment (`tpi.appointment_id`), **`appt_dentist_id` (the performing appointment dentist) always wins over `plan_dentist_id` (the plan owner)** whenever the appointment has a `dentist_id` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:185-193, scripts/audit/commission-trace/behavior-traces-output.json:39-70]`.
- **Lab Order Doctor vs. Appointment / Treatment Plan Dentist**:
  - For a **Lab Order** (`source_type = 'lab_order'`), **only `dental_lab_orders.doctor_id` is credited** (`lines 157-160`). Even if the lab order is linked to a treatment plan (`lo.treatment_plan_id`) or appointment (`lo.appointment_id`) with a different dentist, the plan/appointment dentist receives nothing; and if `lo.doctor_id` is `NULL`, **nobody** receives commission on that lab order `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:152-160, scripts/audit/commission-trace/behavior-traces-output.json:265-282]`.
  - *(Note on lab order creation)*: When creating a lab order via `createLabOrder()` (`apps/web/src/app/api/utils/lab-orders-data.js:158`), if the caller does not pass `doctor_id` (`doctor_id === undefined`), `effDoctorId` defaults to `planDentistId` (`plan.dentist_id`) at creation time `[CONFIRMED: apps/web/src/app/api/utils/lab-orders-data.js:91, 158]`.


---

## 8. Status Lifecycle

### 8.1 `dental_doctor_commissions.status` Values, Writers, and Transitions
| Status Value | Who Sets It | File & Lines | Included in Payroll Payable Total? | Transitions Out of This Status | Evidence |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `'pending'` | Default on `INSERT` in `syncCommissionsForInvoices()`; also set when reverting a `'paid'` payroll sheet to non-`'paid'`; also seeded by `seed-demo.mjs` and `seed-payroll.mjs` | `apps/web/src/app/api/commissions/sync/route.js:312, 317`; `apps/web/src/app/api/payroll/route.js:330`; `apps/web/scripts/seed-demo.mjs:681`; `apps/web/scripts/seed-payroll.mjs:92` | **YES** (`payable_amount = commission_amount`) | → `'paid'` (via `POST /api/payroll` with `status === 'paid'`)<br/>→ `'voided'` (via `PUT /api/financial/invoices` cancel when unpaid & not in approved/paid payroll) | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:312, apps/web/src/app/api/payroll/route.js:55, 123-124, 321-334, apps/web/src/app/api/financial/invoices/route.js:748-750]` |
| `'paid'` | `POST /api/payroll` when saving a payroll sheet with `status === 'paid'` | `apps/web/src/app/api/payroll/route.js:321-326` | **YES** (`payable_amount = commission_amount`) | → `'pending'` (via `POST /api/payroll` if an existing `'paid'` sheet is saved with `status !== 'paid'`)<br/>*(On invoice cancel, the `'paid'` row stays `'paid'` and a separate negative `'reversed'` row is inserted)* | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:321-335, apps/web/src/app/api/financial/invoices/route.js:730-745]` |
| `'voided'` | `PUT /api/financial/invoices` (`action: "cancel"` or `status: "cancelled"`) when `paid_amount == 0` and commission was not yet paid in payroll | `apps/web/src/app/api/financial/invoices/route.js:748-750` | **NO** (`payable_amount = 0`; excluded by `status NOT IN ('voided', 'cancelled')`) | Terminal state (no code transitions a `'voided'` row) | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:748-750, apps/web/src/app/api/payroll/route.js:55, 123-124]` |
| `'reversed'` | `PUT /api/financial/invoices` (`action: "cancel"`) when `paid_amount == 0` and original commission was `'paid'` or in an `'approved'`/`'paid'` payroll sheet | `apps/web/src/app/api/financial/invoices/route.js:737-743` | **YES (as negative offset)** (`commission_amount = -Math.abs(orig)`) | Terminal state (no code transitions a `'reversed'` row) | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:737-743, apps/web/src/app/api/payroll/route.js:55, 123-124]` |
| `'approved'` | **CLI seed script only** (`apps/web/scripts/seed-demo.mjs:681` sets `i % 2 === 0 ? 'approved' : 'pending'`). **No application API ever writes `'approved'` to `dental_doctor_commissions`.** | `apps/web/scripts/seed-demo.mjs:681` | **YES** (`status NOT IN ('voided', 'cancelled')` includes `'approved'`) | → `'voided'` (if unpaid invoice cancelled before payroll approval/payment)<br/>**Never transitions to `'paid'`** when `POST /api/payroll` is saved with `status === 'paid'`, because `payroll/route.js:324` filters `WHERE status = 'pending'`! | `[CONFIRMED: apps/web/scripts/seed-demo.mjs:681, apps/web/src/app/api/payroll/route.js:324, scripts/audit/commission-trace/demo-db-observations.json:716, 3220]` |
| `'cancelled'` | Checked in `WHERE status NOT IN ('voided', 'cancelled')` and `row.status === "cancelled"`, **but no code or seed script ever writes `status = 'cancelled'` to `dental_doctor_commissions`** | Read checks at `sync/route.js:34, 56, 266`, `payroll/route.js:55, 123, 188, 200`, `invoices/route.js:649` | **NO** (excluded if present) | Never written by any code path | `[NOT FOUND: searched codebase for SET status = 'cancelled' or VALUES (...'cancelled') on dental_doctor_commissions]` |

### 8.2 `dental_payroll_sheets.status` Values
- `'draft'`, `'approved'`, `'paid'`: Set via `POST /api/payroll` (`apps/web/src/app/api/payroll/route.js:306, 314`) from the `<select>` in `apps/web/src/app/payroll/page.jsx:522-526` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:306, 314; apps/web/src/app/payroll/page.jsx:522-526]`.

---

## 9. Payroll

### 9.1 How the Period Is Chosen
- The user selects `month` (`1`–`12`) and `year` in `/payroll` (`apps/web/src/app/payroll/page.jsx:21-22, 162-172`), which calls `GET /api/payroll?month=${month}&year=${year}` `[CONFIRMED: apps/web/src/app/payroll/page.jsx:37-39]`.
- `GET /api/payroll` and `POST /api/payroll` (`apps/web/src/app/api/payroll/route.js:22-23, 289-290`) call `getClinicTimezone()` (`apps/web/src/app/api/utils/time-service.js:39-63`, defaulting to `'Africa/Cairo'` if not configured in `dental_clinic_settings`) and `getMonthRange(year, month, timezone)` (`time-service.js:173-190`) `[CONFIRMED: apps/web/src/app/api/payroll/route.js:22-23, apps/web/src/app/api/utils/time-service.js:3, 39-63, 173-190]`.
- `getMonthRange` returns `[startDate, endDate)` as UTC ISO timestamps corresponding to `YYYY-MM-01 00:00:00` in the clinic timezone through the first instant of the next month `[CONFIRMED: apps/web/src/app/api/utils/time-service.js:173-190]`.

### 9.2 How Commissions Are Selected for a Sheet
1. **Timestamp Used (`dental_doctor_commissions.created_at`)**:
   - Both the summary query (`payroll/route.js:51-58`) and the breakdown query (`payroll/route.js:70-87`) filter by `c.created_at >= ${startDate} AND c.created_at < ${endDate}` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:56, 85]`:
```sql
-- apps/web/src/app/api/payroll/route.js:52-57
SELECT doctor_id, SUM(commission_amount) as total 
FROM dental_doctor_commissions 
WHERE doctor_id = ANY(${empIds}::int[]) 
  AND status NOT IN ('voided', 'cancelled')
  AND created_at >= ${startDate} AND created_at < ${endDate}
GROUP BY doctor_id
```
   - When `syncCommissionsForInvoices()` inserts a **new** commission row (`sync/route.js:309-313`), it sets `created_at = latestPaymentAt` (`MAX(created_at)` from `dental_payments` for that invoice, falling back to `inv.created_at` or `new Date()`) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:90-95, 309-313]`.
   - However, when `syncCommissionsForInvoices()` **updates** an existing `'pending'` row after a second partial payment (`sync/route.js:321-326`), it updates `commission_amount` and `updated_at = NOW()` **without** changing `created_at` — so the entire increased amount remains in the month of the first payment's `created_at` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:278-283, 321-326]`.
2. **Inclusion of Both `'pending'` and `'paid'` (and `'approved'` / `'reversed'`) Rows**:
   - `GET /api/payroll` selects all rows where `status NOT IN ('voided', 'cancelled')` (`line 55`) and sets `payableAmount = isVoided ? 0 : commAmount` (`lines 123-124`). Thus `'pending'`, `'paid'`, `'approved'`, and negative `'reversed'` rows in `[startDate, endDate)` are summed into `totalCommission` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:55, 123-124, 171-183]`.
3. **Overlaying Live Commissions onto Saved Payroll Sheets (`lines 207-224`)**:
   - Even if a row in `dental_payroll_sheets` was already saved (with status `'draft'`, `'approved'`, or `'paid'`), `GET /api/payroll` **ignores** the saved `sheet.net_payout` and recomputes `netPayout = baseSalary + totalCommission + overtimeBonus - lateDeductions` using the live `totalCommission` from `dental_doctor_commissions` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:207-224]`:
```javascript
// apps/web/src/app/api/payroll/route.js:207-214
      if (sheetsMap[emp.id]) {
        // We have a saved sheet — use it but overlay live commissions
        const sheet = sheetsMap[emp.id];
        const baseSalary = parseFloat(sheet.base_salary) || 0;
        const lateDeductions = parseFloat(sheet.late_deductions) || 0;
        const overtimeBonus = parseFloat(sheet.overtime_bonus) || 0;
        const netPayout = baseSalary + totalCommission + overtimeBonus - lateDeductions;
```

- Note: Saving a payroll sheet with `status = 'approved'` does **not** change `dental_doctor_commissions.status` (`payroll/route.js:319` only checks `if (status === "paid")`), yet `PUT /api/financial/invoices` (`invoices/route.js:656, 730-733`) treats any commission falling in a month with an `'approved'` payroll sheet as `isPaidInPayroll = true` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:319-335, apps/web/src/app/api/financial/invoices/route.js:656, 730-733]`.


### 9.3 What Changes in the Commission Rows Afterwards (`POST /api/payroll`)
When the user clicks **Save Payroll** (`POST /api/payroll`, `apps/web/src/app/api/payroll/route.js:282-357`), a single transaction executes:
1. Updates `dental_users.base_salary = ${base_salary}` for `user_id` (`line 296`) `[CONFIRMED: apps/web/src/app/api/payroll/route.js:296]`.
2. Updates existing row in `dental_payroll_sheets` (if one exists for `user_id, month, year`) or inserts a new row (`lines 299-317`) `[CONFIRMED: apps/web/src/app/api/payroll/route.js:299-317]`.
3. If `status === "paid"`, updates `dental_doctor_commissions SET status = 'paid', updated_at = NOW()` for `doctor_id = ${user_id} AND status = 'pending' AND created_at >= ${startDate} AND created_at < ${endDate}` (`lines 319-326`) `[CONFIRMED: apps/web/src/app/api/payroll/route.js:319-326]`.
4. If the existing sheet had `status === "paid"` and the new `status !== "paid"`, updates `dental_doctor_commissions SET status = 'pending', updated_at = NOW() ... RETURNING id, commission_amount` (`lines 336-344`) and writes a `"REOPEN_PAID_PAYROLL_SHEET"` audit log entry recording `doctor_id`, `month`, `year`, `commissions_flipped_count`, and `commissions_flipped_sum` (`lines 351-372`) `[CONFIRMED: apps/web/src/app/api/payroll/route.js:336-372]`.

### 9.4 Can the Same Commission Be Included Twice?
- **Running / Saving the Same Period Twice (`POST /api/payroll`)**:
  - `dental_payroll_sheets` has a `UNIQUE(user_id, month, year)` constraint (`apps/web/db/schema.sql:801`), and `POST /api/payroll` updates the existing sheet in place (`lines 292, 299-310`). Because `GET /api/payroll` includes both `'pending'` and `'paid'` commission rows in `totalCommission`, saving the same period twice updates the single sheet with the same `totalCommission` rather than creating a second sheet or doubling the amount (behavior trace `k`) `[CONFIRMED: apps/web/src/app/api/payroll/route.js:292-335, scripts/audit/commission-trace/behavior-traces-output.json:283-396]`.
- **Overlapping Periods**:
  - Payroll periods are strictly non-overlapping calendar months `(month, year)` bounded by `[startDate, endDate)` from `getMonthRange(year, month, timezone)` (`time-service.js:173-190`). Arbitrary date-range payroll sheets cannot be created `[CONFIRMED: apps/web/src/app/api/payroll/route.js:12-18, 23]`.
- **Cross-Month Partial Payment Mutation (Same Row Mutated Across Periods)**:
  - If a partial payment in Month 1 creates a `'pending'` commission row (`created_at` in Month 1), and the Month 1 payroll sheet is saved as `'draft'` or `'approved'` (not `'paid'`), the commission row stays `status = 'pending'`. If the patient pays the remaining balance in Month 2, `syncCommissionsForInvoices()` (`sync/route.js:278-283, 321-326`) **updates the Month 1 `'pending'` row's `commission_amount` in place** without changing `created_at`. As a result, Month 2's payroll sees `$0` for the second payment, while Month 1's already-approved payroll sheet dynamically changes its `commissions` and `net_payout` on `GET /api/payroll` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:274-283, 321-326; apps/web/src/app/api/payroll/route.js:207-224]`.
- **Financial Summary Endpoint (`/api/financial/summary`)**:
  - `GET /api/financial/summary` (`apps/web/src/app/api/financial/summary/route.js:31-58`) filters `AND status NOT IN ('voided', 'cancelled')` so voided/cancelled commissions are excluded while negative `'reversed'` rows still count. Furthermore, callers with `view_reports` who lack `view_financial` receive **only** `totalRevenue` and `paymentRevenue`, with all payroll, commission, expense, lab, and net profit fields omitted `[CONFIRMED: apps/web/src/app/api/financial/summary/route.js:31-58]`.


---

## 10. Events After a Commission Exists

The table below describes what happens to existing rows in `dental_doctor_commissions` for each post-accrual event today.

| Event After Commission Exists | What Happens to Existing Commission Rows Today | Evidence |
| :--- | :--- | :--- |
| **1. Invoice cancelled or voided** (`PUT /api/financial/invoices` with `action: "cancel"` or `status: "cancelled"`) | **Two cases**:<br/>• **If `SUM(dental_payments.amount) > 0` for the invoice**: The API **blocks cancellation with HTTP 400** (`"Cannot cancel invoice with recorded payments (... already paid). Please void or refund the payments first."`, `invoices/route.js:627-641`). Because commissions are only synced on paid/partially-paid invoices, any invoice that earned commissions via `dental_payments` **cannot be cancelled** through the API unless its `dental_payments` rows are absent.<br/>• **If `SUM(dental_payments.amount) == 0`** (e.g., an invoice marked `status = 'paid'` without `dental_payments` rows, or seeded commissions): `invoices/route.js:644-753` checks each linked commission row (`status NOT IN ('voided','cancelled','reversed')`). If `comm.status === 'paid'` or a `dental_payroll_sheets` row exists for `(doctor_id, commMonth, commYear)` with `status IN ('approved', 'paid')`, it **inserts a negative offsetting row** (`commission_amount = -Math.abs(comm.commission_amount)`, `status = 'reversed'`, `reversal_of_id = comm.id`, `created_at = NOW()`). Otherwise, it **updates the existing row in place** to `status = 'voided'`, `voided_at = NOW()`, `void_reason = 'Invoice cancelled'`. | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:625-756, scripts/audit/commission-trace/behavior-traces-output.json:215-259]` |
| **2. Payment edited, deleted, or refunded** | **Not implemented.** `apps/web/src/app/api/financial/payments/route.js` exports only `GET` and `POST`. There is no `PUT`, `PATCH`, `DELETE`, or `/refund` endpoint for `dental_payments` anywhere in the codebase. Even if a payment row were deleted directly in SQL, `syncCommissionsForInvoices()` (`sync/route.js:276`) only checks `if (accruedAmount > totalRecorded + 0.005)` and has no code branch for `accruedAmount < totalRecorded`. Existing commission rows remain unchanged. | `[NOT FOUND: searched apps/web/src/app/api/financial/payments/ and entire codebase for UPDATE/DELETE on dental_payments or downward commission adjustment; CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:276]` |
| **3. Invoice items edited** | **Not implemented.** `PUT /api/financial/invoices` (`apps/web/src/app/api/financial/invoices/route.js:604-774`) supports only `action === "cancel" || status === "cancelled"` and returns HTTP 400 `"Unsupported action"` (`line 773`) for any other edit. If a `dental_invoice_items` row were deleted directly in PostgreSQL, `invoice_item_id REFERENCES dental_invoice_items(id) ON DELETE CASCADE` (`schema.sql:807`) would hard-delete the commission row. | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:625, 773; apps/web/db/schema.sql:807]` |
| **4. Dentist changed (appointment, treatment plan, or lab order)** | • **Appointment (`PUT /api/appointments/:id`) & Treatment Plan (`PUT /api/treatment-plans/:id`)**: Changing `dentist_id` does not mutate existing commission rows. When `syncCommissionsForInvoices()` runs on subsequent payment deltas for an invoice item that already has non-voided commission rows, `sync/route.js:224-244` **freezes `doctorId` and `baseRate` to the earliest non-voided row (`ORDER BY created_at ASC, id ASC`)**—even if that first row is already `'paid'`—so later deltas never move to a different doctor.<br/>• **Lab Order (`PUT/PATCH /api/labs/:id`)**: If `invoice_id` is set and the invoice is not `'cancelled'`, `validateOrderUpdate()` (`apps/web/src/app/api/utils/lab-orders-data.js:566-571`) **blocks changing `doctor_id`, `patient_fee`, or `cost` with HTTP 409**. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:224-244, apps/web/src/app/api/utils/lab-orders-data.js:545-579]` |
| **5. Commission rate changed** (`PUT /api/users/:id` or `POST /api/commissions` or `DELETE /api/commissions/:id`) | Existing rows in `dental_doctor_commissions` are **unchanged**, and when an invoice item already has a non-voided commission row, subsequent payment deltas freeze `baseRate` to the earliest non-voided row's `commission_rate` (`sync/route.js:231-244`). | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:231-244]` |
| **6. Commission mode switched to `'none'`** (`PUT /api/users/:id`) | Existing rows in `dental_doctor_commissions` remain in the database unchanged. On `GET /api/payroll` (`apps/web/src/app/api/payroll/route.js:175-182`), `else if (breakdown.length > 0) { totalCommission = breakdownPayableSum; }` **still includes existing commission rows** in the doctor's payroll total even after `commission_mode` is switched to `'none'`. Future syncs skip new items (`if (mode === 'none' || baseRate <= 0) continue;`, `sync/route.js:273`). | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:175-182, apps/web/src/app/api/commissions/sync/route.js:273]` |
| **7. Doctor deactivated or deleted** (`PUT /api/users/:id` or `DELETE /api/users/:id`) | `DELETE /api/users/:id` (`apps/web/src/app/api/users/[id]/route.js:192`) performs a **soft delete** (`UPDATE dental_users SET is_active = false`). `GET /api/payroll` (`apps/web/src/app/api/payroll/route.js:25-42, 226-237, 270-287`) **includes inactive doctors who still have unpaid `'pending'` commissions or a `'draft'`/`'approved'` payroll sheet**, returning `is_active: false`, `is_inactive: true`, `status_label: "inactive"`, and displaying an `Inactive` badge on `/payroll` (`apps/web/src/app/payroll/page.jsx:270-274, 334-338`). | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:25-42, 226-237, 270-287; apps/web/src/app/payroll/page.jsx:270-274, 334-338]` |
| **8. Invoice paid twice (overpayment) or reopened** | • **Paid twice / Overpaid (`POST /api/financial/payments`)**: Any excess payment is recorded with note `"Credit / Overpayment"` (`payments/route.js:153-166`). In `syncCommissionsForInvoices()`, `fractionCollected` is capped at `1.0` (`Math.min(1.0, ...)` at `sync/route.js:136-138`), and `accruedAmount > totalRecorded + 0.005` (`line 276`) is false once 100% of `fullCommission` is recorded, so **overpaying an invoice never creates >100% commission**.<br/>• **Invoice reopened**: No API endpoint exists to reopen a `'paid'` or `'cancelled'` invoice. | `[CONFIRMED: apps/web/src/app/api/financial/payments/route.js:153-166, apps/web/src/app/api/commissions/sync/route.js:136-138, 276] [NOT FOUND: searched apps/web/src/app/api/financial/invoices/ for reopen action]` |

---

## 11. Permissions and Visibility

### 11.1 Who Can See Other Doctors' Commissions and Whether a Doctor Can See Their Own
- **Default Dentist Role Cannot See Any Commissions (Even Their Own)**:
  - In `apps/web/db/schema.sql:636-646`, the seeded `Dentist` role is granted `view_reports`, `view_patients`, `edit_patients`, `view_appointments`, `edit_appointments`, `dental_charting`, `xray_viewer`, `edit_xrays`, `view_labs`, `edit_labs`, `view_treatment_plans`, `edit_treatment_plans`, `view_procedures`, `edit_procedures`, and `view_inventory` — it does **not** have `view_financial`, `edit_financial`, or `user_management` `[CONFIRMED: apps/web/db/schema.sql:636-646]`.
  - `GET /api/payroll` requires `["view_financial", "edit_financial"]` (`apps/web/src/app/api/payroll/route.js:8`), and `GET /api/commissions` requires `"view_financial"` (`apps/web/src/app/api/commissions/route.js:6`). There is **no** "self-service" check allowing a logged-in Dentist (`user.id === doctor_id`) to read their own commissions or payroll without `view_financial` or `edit_financial` `[CONFIRMED: apps/web/src/app/api/payroll/route.js:8, apps/web/src/app/api/commissions/route.js:6, apps/web/src/app/api/stage1-role-endpoint-matrix.test.ts:519-534]`.
  - `GET /api/financial/summary` (`apps/web/src/app/api/financial/summary/route.js:7-9, 31-40`) allows callers with `view_reports` (such as `Dentist`), but when the caller lacks `view_financial`, it returns **only** `{ totalRevenue, paymentRevenue }` and omits `totalPayroll`, `totalBaseSalary`, `totalCommissions`, `totalOvertime`, `totalDeductions`, `totalExpenses`, `totalCosts`, `labCosts`, `labNetMargin`, `labPatientFees`, and `netProfit`. On `/reports?tab=summary` (`apps/web/src/app/reports/page.jsx:270-334`), restricted cards display `"-"` and the `Manage Payroll` shortcut card is hidden `[CONFIRMED: apps/web/src/app/api/financial/summary/route.js:31-40, apps/web/src/app/reports/page.jsx:270-334]`.
- **Any Caller With `view_financial` or `edit_financial` Sees ALL Doctors' Commissions**:
  - `GET /api/payroll` (`apps/web/src/app/api/payroll/route.js:25-42`) returns all active employees' (plus eligible inactive employees') salaries, commissions, and line-item commission breakdowns (`commission_breakdown`). Consequently, a **Receptionist** or **Office Manager** (both of whom have `view_financial` and `edit_financial` by default in `schema.sql:659-680`) can view and edit every doctor's commissions and payroll sheets, and can trigger `POST /api/commissions/sync` `[CONFIRMED: apps/web/db/schema.sql:659-680, apps/web/src/app/api/payroll/route.js:8, 25-42, 284]`.

### 11.2 Role × Endpoint & UI Element Permission Matrix
Default roles in `apps/web/db/schema.sql:594-680`:
- **Administrator**: Bypasses all permission checks (`if (user.role_name === "Administrator") return null;` at `apps/web/src/app/api/utils/auth-helper.js:71`) `[CONFIRMED: apps/web/src/app/api/utils/auth-helper.js:71]`.
- **Office Manager**: Has `view_financial`, `edit_financial`, `view_reports`, `settings_access` (lacks `user_management`) `[CONFIRMED: apps/web/db/schema.sql:670-680]`.
- **Receptionist**: Has `view_financial`, `edit_financial` (lacks `view_reports`, `user_management`) `[CONFIRMED: apps/web/db/schema.sql:659-668]`.
- **Dentist**: Has `view_reports` (lacks `view_financial`, `edit_financial`, `user_management`) `[CONFIRMED: apps/web/db/schema.sql:636-646]`.
- **Dental Assistant**: Lacks `view_financial`, `edit_financial`, `view_reports`, `user_management` `[CONFIRMED: apps/web/db/schema.sql:648-657]`.

| Endpoint / UI Element | Permission Checked | Admin | Office Manager | Receptionist | Dentist | Dental Assistant | Evidence |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `GET /api/commissions` | `view_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:6]` |
| `POST /api/commissions` | `edit_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:29]` |
| `DELETE /api/commissions/:id` | `edit_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/commissions/[id]/route.js:6]` |
| `POST /api/commissions/sync` (and `POST /api/payroll/sync`) | `edit_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:352, apps/web/src/app/api/payroll/sync/route.js:3]` |
| `GET /api/payroll` | `["view_financial", "edit_financial"]` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:8]` |
| `POST /api/payroll` | `edit_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:284]` |
| `GET /api/financial/summary` | `view_financial` OR `view_reports` | ALLOW | ALLOW | ALLOW | **ALLOW** | **403** | `[CONFIRMED: apps/web/src/app/api/financial/summary/route.js:7-9]` |
| `POST /api/financial/payments` | `edit_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/financial/payments/route.js:46]` |
| `PUT /api/financial/invoices` (`cancel`) | `edit_financial` | ALLOW | ALLOW | ALLOW | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:606]` |
| `GET /api/users` (full commission fields) | `user_management` | ALLOW | Sanitized (no rates) | Sanitized (no rates) | Sanitized (no rates) | Sanitized (no rates) | `[CONFIRMED: apps/web/src/app/api/users/route.js:13-30]` |
| `PUT /api/users/:id` (`commission_mode`, `commission_rate`) | `user_management` | ALLOW | **403** | **403** | **403** | **403** | `[CONFIRMED: apps/web/src/app/api/users/[id]/route.js:80]` |
| Sidebar link: **Payroll** (`/payroll`) | `view_financial` (`Sidebar.jsx:45`) | Shown | Shown | Shown | Hidden | Hidden | `[CONFIRMED: apps/web/src/components/Sidebar.jsx:45]` |
| Sidebar link: **Users** (`/users`) | `user_management` (`Sidebar.jsx:53`) | Shown | Hidden | Hidden | Hidden | Hidden | `[CONFIRMED: apps/web/src/components/Sidebar.jsx:53]` |
| Sidebar link: **Reports** (`/reports`) | `view_reports` (`Sidebar.jsx:47`) | Shown | Shown | Hidden | Shown | Hidden | `[CONFIRMED: apps/web/src/components/Sidebar.jsx:47]` |
| Buttons inside `/payroll` (**Sync Commissions**, **Edit / Pay**) | **No client-side `edit_financial` check** on `/payroll` (`payroll/page.jsx` renders both buttons to anyone who can view `/payroll`; server enforces `edit_financial` on `POST`) | Shown & Works | Shown & Works | Shown & Works | Page 403 | Page 403 | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:141-160, 376-381]` |

---

## 12. UI Map

Every screen, tab, modal, and button that shows or edits commissions or payroll is mapped below, along with its API calls and localization status (`apps/web/src/locales/en.json` and `apps/web/src/locales/ar.json`).

### 12.1 Screens, Tabs, Modals, and Buttons
| Screen & Route | Tab / Section / Modal | Buttons / Controls | What It Shows | API Called | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Payroll & Commissions** (`/payroll`)<br/>`apps/web/src/app/payroll/page.jsx` | **Top Header Bar** (`lines 119-174`) | • **Employee Commission Split** toggle button (`lines 122-140`)<br/>• **Sync Commissions** button (`lines 141-160`)<br/>• Month `<select>` & Year `<input>` (`lines 162-172`) | Page title `t("Payroll & Commissions")`, period selectors, split toggle, and sync action. | • `GET /api/payroll?month=M&year=Y` (on load/filter change)<br/>• `POST /api/commissions/sync` with `{ month, year }` (on Sync click) | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:32-56, 82-101, 119-174]` |
| **Payroll & Commissions** (`/payroll`) | **Navigation Sub-Tabs** (`lines 177-215`) | • `t("Invoices")` → navigates to `/financial`<br/>• `t("Payments")` → navigates to `/financial`<br/>• `t("Payroll & Commissions")` → stays on `/payroll` | Sub-navigation bar shared conceptually with `/financial`. | Client-side `navigate()` | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:186-214]` |
| **Payroll & Commissions** (`/payroll`) | **Employee Commission Split Panel** (`showSplitSummary`, `lines 223-290`) | • **View Breakdown** / **Hide Breakdown** button per employee (`lines 275-281`) | Period-wide summary table: `Employee`, `Entries` (`entry_count`), `Gross Accrued` (`accrued_gross`), `Reversals` (`reversals_total`), `Voided (Excluded)` (`voided_total`), `Payable Commission` (`p.commissions`), `Period Share` (`%`), and `Total Payable Commissions` across clinic. | Uses `payrolls` state from `GET /api/payroll` | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:223-290]` |
| **Payroll & Commissions** (`/payroll`) | **Main Employee Payroll Table** (`lines 292-384`) | • Inline `({breakdown.length})` chevron button next to commission amount (`lines 331-356`)<br/>• **Breakdown** / **Hide Breakdown** button (`lines 369-375`)<br/>• **Edit / Pay** button (`lines 376-381`) | Per-employee row: `Employee` (name, role, `Total Hours: Xh`), `Base Salary`, `Commissions` (`+amount`), `Late Deductions` (`-amount`), `Overtime Bonus` (`+amount`), `Net Payout`, `Status` badge (`draft`/`approved`/`paid`). | Uses `payrolls` state from `GET /api/payroll` | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:292-384]` |
| **Payroll & Commissions** (`/payroll`) | **Expandable Commission Breakdown Sub-Table** (`isExpanded`, `lines 385-478`) | Expanded by clicking **Breakdown**, **View Breakdown**, or the `({count})` pill | Traceable line-item table: `Source` (description, translated `source_type`, `#source_id`), `Invoice / Payment Context` (`invoice_number`, translated `invoice_status`, `Paid: X / Y`), `Gross Item`, `Lab Cost Deduction`, `Commissionable Base`, `Applied Rate`, `Waterfall Allocation` (`%`), `Commission Amount` (line-through if voided), `Status` (with `void_reason` and `Reversal of #id`). | Uses `p.commission_breakdown` from `GET /api/payroll` | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:385-478]` |
| **Payroll & Commissions** (`/payroll`) | **Review Payroll Modal** (`editPayroll`, `lines 488-537`) | • Inputs: `Base Salary`, `Commissions (Auto)` *(disabled)*, `Late Deductions`, `Overtime Bonus`<br/>• `Status` `<select>`: `Draft`, `Approved`, `Paid`<br/>• **Cancel** & **Save Payroll** buttons | Live recalculated `Total Net Payout:` (`handleRecalculateNet`, `lines 103-109`). | `POST /api/payroll` (`handleSave`, `lines 58-79`) | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:58-79, 103-109, 488-537]` |

| **User Management** (`/users`)<br/>`apps/web/src/app/users/page.jsx` | **Commissions Tab** (`tab === "commissions"`, `lines 409, 818-898`) | • Left sidebar doctor buttons (`lines 823-839`)<br/>• `Commission Mode:` `<select>` (`none` / `flat_rate`, `lines 855-874`)<br/>• `Default Commission Rate (%):` `<input type="number">` (`lines 879-886`) | Shows all users in sidebar; for selected user, shows mode dropdown and default rate input. *(Per-procedure override state/handlers at `lines 43-45, 254-312` are never rendered in JSX.)* | • `GET /api/users` (on load)<br/>• `GET /api/commissions?doctor_id=:id` (on select, unused in JSX)<br/>• `PUT /api/users/:id` (on mode change or rate blur) | `[CONFIRMED: apps/web/src/app/users/page.jsx:43-45, 254-334, 818-898]` |
| **Financial / Invoicing** (`/financial`)<br/>`apps/web/src/app/financial/page.jsx` | **Top Tabs Bar** (`lines 581-608`) | • `Invoices` tab<br/>• `Payments` tab<br/>• `Payroll Management` tab (`line 584`) | Clicking `Payroll Management` calls `navigate("/payroll")` (`line 589`). | Client-side `navigate("/payroll")` | `[CONFIRMED: apps/web/src/app/financial/page.jsx:581-608]` |
| **Financial Summary Redirect** (`/financial/summary`)<br/>`apps/web/src/app/financial/summary/page.jsx` | Redirect route (`lines 5-12`) | None (auto-redirects on mount) | Immediately redirects to `/reports?tab=summary`. | Client-side `navigate("/reports?tab=summary")` | `[CONFIRMED: apps/web/src/app/financial/summary/page.jsx:5-12]` |
| **Reports** (`/reports`)<br/>`apps/web/src/app/reports/page.jsx` | **Financial Summary Tab** (`tab === "summary"`, `lines 58-65, 251-334`) & **Payroll & Commissions Tab** (`tab === "payroll"`, `lines 65-70, 337-450`) | • Month/Year selectors (`lines 163-196`)<br/>• **Manage Payroll** button (`lines 316-330`)<br/>• **Manage Payroll & Payouts** button (`lines 379-393`) | • **Summary tab**: `Payroll & Expenses` card (`totalPayroll + totalExpenses`), `Net Profit`, and shortcut card to `/payroll`.<br/>• **Payroll tab**: KPI cards (`Base Salaries`, `Doctor Commissions`, `Late Deductions`, `Total Net Payout`) and read-only `Staff Payroll & Doctor Commissions` table. | • `GET /api/financial/summary?month=M&year=Y`<br/>• `GET /api/payroll?month=M&year=Y` | `[CONFIRMED: apps/web/src/app/reports/page.jsx:58-70, 251-450]` |

### 12.2 Hard-Coded UI Strings and Missing Translations
All strings in `apps/web/src/app/payroll/page.jsx` and the Commissions tab of `apps/web/src/app/users/page.jsx` are wrapped in `t(...)` and have verified Arabic translations in `apps/web/src/locales/ar.json` `[CONFIRMED: apps/web/src/app/payroll/page.jsx:120-533, apps/web/src/app/users/page.jsx:821-893, apps/web/src/locales/ar.json:778, 1300-1340]`. However, the following commission/payroll-related strings in adjacent UI screens and API error responses are **hard-coded in English** or **missing from `en.json` / `ar.json`**:

| File & Line | String | Issue Type | In `en.json`? | In `ar.json`? | Evidence |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `apps/web/src/app/financial/page.jsx:582-584, 606` | `"Invoices"`, `"Payments"`, `"Payroll Management"` | Rendered directly as `{l}` without `t(l)`; `"Payroll Management"` is also absent from `en.json` and `ar.json` | No | No | `[CONFIRMED: apps/web/src/app/financial/page.jsx:582-606]` |
| `apps/web/src/app/reports/page.jsx:110, 113` | `"Reports & Financials"`, `"Financial summary, insights, and performance metrics"` | Hard-coded JSX text not wrapped in `t(...)` and absent from locale files | No | No | `[CONFIRMED: apps/web/src/app/reports/page.jsx:110, 113]` |
| `apps/web/src/app/reports/page.jsx:212, 247` | `"to"`, `"Generating report..."` | Hard-coded JSX text not wrapped in `t(...)` | Yes (`"to"` only) | Yes (`"to"` only) | `[CONFIRMED: apps/web/src/app/reports/page.jsx:212, 247]` |
| `apps/web/src/app/reports/page.jsx:378` | `"Staff Payroll & Doctor Commissions"` | Hard-coded `<h3>` heading on the Payroll & Commissions report tab (not wrapped in `t(...)` and absent from `en.json`/`ar.json`) | No | No | `[CONFIRMED: apps/web/src/app/reports/page.jsx:378]` |
| `apps/web/src/app/reports/page.jsx:178` | `toLocaleString("default", { month: "long" })` | Uses browser `"default"` locale instead of `language === "ar" ? "ar-SA" : "en-US"` (unlike `payroll/page.jsx:164`) | N/A | N/A | `[CONFIRMED: apps/web/src/app/reports/page.jsx:178]` |
| `apps/web/src/app/payroll/page.jsx:42, 48, 73, 77` | `"Failed to load payroll"`, `"Failed to save payroll"` | `setError(...)` sets raw English string without `t(...)` (unlike `handleSyncCommissions` at `line 97` which wraps `setError(t(...))`) | No | No | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:42, 48, 73, 77]` |
| `apps/web/src/app/api/payroll/route.js:17, 278, 355` | `"Month and year are required"`, `"Failed to generate payroll"`, `"Failed to save payroll"` | Returned via `Response.json({ error: ... })` without `apiError()` localization; absent from `en.json`/`ar.json` | No | No | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:17, 278, 355]` |
| `apps/web/src/app/api/commissions/route.js:23, 57` & `[id]/route.js:25` | `"Failed to fetch commissions"`, `"Failed to save commission"`, `"Failed to delete commission"` | Returned via `Response.json({ error: ... })` without `apiError()`; absent from `en.json`/`ar.json` | No | No | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:23, 57; apps/web/src/app/api/commissions/[id]/route.js:25]` |
| `apps/web/src/app/api/financial/invoices/route.js:636` | `` `Cannot cancel invoice with recorded payments (${paid.toFixed(2)} already paid). Please void or refund the payments first.` `` | Returned via raw `Response.json` instead of `apiError()` | No | No | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:634-640]` |



---

## 13. Behavior Traces

All 11 scenarios (`a` through `k`) were executed by running the **real production functions** (`syncCommissionsForInvoices` from `apps/web/src/app/api/commissions/sync/route.js`, `PUT` from `apps/web/src/app/api/financial/invoices/route.js`, and `GET` / `POST` from `apps/web/src/app/api/payroll/route.js`) against the in-memory mocked SQL layer in `scripts/audit/commission-trace/mock-sql-harness.mjs` via `scripts/audit/commission-trace/run-behavior-traces.mjs` (raw JSON output recorded in `scripts/audit/commission-trace/behavior-traces-output.json`) `[CONFIRMED: scripts/audit/commission-trace/run-behavior-traces.mjs:1-405, scripts/audit/commission-trace/behavior-traces-output.json:1-397]`.

### Scenario `a`: Paid appointment procedure, doctor at a flat rate
| Inputs | Produced Rows (`dental_doctor_commissions`) & Invoice State | Evidence |
| :--- | :--- | :--- |
| • `dental_users`: `id=2, commission_mode='flat_rate', commission_rate='20.00'`<br/>• `dental_appointments`: `id=101, dentist_id=2`<br/>• `dental_appointment_procedures`: `id=301, appointment_id=101, template_id=10`<br/>• `dental_invoices`: `id=501, status='paid', total='500.00', paid_amount='500.00'`<br/>• `dental_invoice_items`: `id=701, invoice_id=501, source_type='procedure', source_id=301, appointment_id=101, total='500.00'`<br/>• `dental_payments`: `id=901, invoice_id=501, amount='500.00', created_at='2026-10-10T10:05:00.000Z'` | **1 row inserted**:<br/>`{ id: 1, doctor_id: 2, invoice_item_id: 701, commission_amount: "100.00", commission_rate: "20.00", status: "pending", reversal_of_id: null, voided_at: null, void_reason: null, created_at: "2026-10-10T10:05:00.000Z" }`<br/>• `invoice.commissions_processed` updated to `true`. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:168-180, 255-332; scripts/audit/commission-trace/behavior-traces-output.json:2-20]` |

### Scenario `b`: Same with a per-procedure override
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Same as Scenario `a`, plus:<br/>• `dental_procedure_commissions`: `id=1, doctor_id=2, template_id=10, commission_rate='35.00'` | **1 row inserted** (override rate `35.00%` supersedes default `20.00%`):<br/>`{ id: 1, doctor_id: 2, invoice_item_id: 701, commission_amount: "175.00", commission_rate: "35.00", status: "pending", created_at: "2026-10-10T10:05:00.000Z" }` | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:236-250; scripts/audit/commission-trace/behavior-traces-output.json:21-38]` |

### Scenario `c`: Treatment plan item (appointment dentist differs from plan dentist)
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Plan dentist: `id=2, commission_mode='flat_rate', commission_rate='20.00'`<br/>• Appointment dentist: `id=3, commission_mode='flat_rate', commission_rate='25.00'`<br/>• `dental_treatment_plans`: `id=201, dentist_id=2, approved_by=2`<br/>• `dental_appointments`: `id=102, dentist_id=3`<br/>• `dental_treatment_plan_items`: `id=401, plan_id=201, template_id=12, appointment_id=102`<br/>• `dental_invoice_items`: `id=702, invoice_id=502, source_type='treatment_plan_item', source_id=401, total='1000.00'` (tested with `item.appointment_id = null` and `item.appointment_id = 102`) | **In both cases, 1 row inserted crediting Appointment Dentist `#3` (`25.00%` = `250.00`)**, because `sync/route.js:193` evaluates `tpiRows[0].appt_dentist_id \|\| tpiRows[0].plan_dentist_id`:<br/>`{ id: 1, doctor_id: 3, invoice_item_id: 702, commission_amount: "250.00", commission_rate: "25.00", status: "pending", created_at: "2026-10-11T10:05:00.000Z" }` | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:183-196; scripts/audit/commission-trace/behavior-traces-output.json:39-70]` |

### Scenario `d`: Lab order whose doctor differs from the invoice creator
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Invoice creator: `id=1, commission_mode='flat_rate', commission_rate='20.00'`<br/>• Lab order doctor: `id=4, commission_mode='flat_rate', commission_rate='50.00'`<br/>• `dental_lab_orders`: `id=601, doctor_id=4, invoice_id=503, patient_fee='1800.00', cost='450.00'`<br/>• `dental_invoices`: `id=503, status='paid', created_by=1, total='1800.00'`<br/>• `dental_invoice_items`: `id=703, invoice_id=503, source_type='lab_order', source_id=601, total='1800.00'` | **1 row inserted crediting Lab Order Doctor `#4`** on net base `1800 - 450 = 1350` at `50%` = `675.00` (invoice creator `#1` receives nothing):<br/>`{ id: 1, doctor_id: 4, invoice_item_id: 703, commission_amount: "675.00", commission_rate: "50.00", status: "pending", created_at: "2026-10-12T10:05:00.000Z" }` | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:152-166; scripts/audit/commission-trace/behavior-traces-output.json:71-87]` |



### Scenario `e`: Invoice with a header discount and two lines
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Doctor: `id=2, commission_mode='flat_rate', commission_rate='20.00'`<br/>• `dental_invoices`: `id=505, status='paid', subtotal='1000.00', discount='200.00', discount_type='fixed', total='800.00', paid_amount='800.00'`<br/>• Line 1 (`id=705`): `source_type='procedure', total='600.00'`<br/>• Line 2 (`id=706`): `source_type='procedure', total='400.00'`<br/>• `dental_payments`: `amount='800.00'` | **2 rows inserted on full pre-header-discount `item.total`** (clinic absorbs the `200.00` header discount; total commissions = `200.00` instead of `160.00`):<br/>• Row 1: `{ id: 1, doctor_id: 2, invoice_item_id: 705, commission_amount: "120.00", commission_rate: "20.00", status: "pending" }`<br/>• Row 2: `{ id: 2, doctor_id: 2, invoice_item_id: 706, commission_amount: "80.00", commission_rate: "20.00", status: "pending" }` | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:136-139, 147, 254-255; scripts/audit/commission-trace/behavior-traces-output.json:88-117]` |

### Scenario `f`: Partially paid invoice, then fully paid
| Inputs | Produced Rows (`dental_doctor_commissions`) & Invoice State | Evidence |
| :--- | :--- | :--- |
| • Doctor: `id=2, commission_mode='flat_rate', commission_rate='20.00'`<br/>• `dental_invoices`: `id=506, total='1000.00'`<br/>• `dental_invoice_items`: `id=707, source_type='procedure', total='1000.00'` (full commission = `200.00`)<br/>• **Step 1**: Partial payment of `400.00` (`status='partial'`, `fractionCollected = 0.40`)<br/>• **Step 2a (same open period)**: Second payment of `600.00` arrives while Row `#1` is still `'pending'`<br/>• **Step 2b (cross-period)**: Second payment of `600.00` arrives after Row `#1` (`80.00`) was already marked `'paid'` in payroll | • **After Step 1 (40% paid)**: 1 row inserted: `{ id: 1, doctor_id: 2, invoice_item_id: 707, commission_amount: "80.00", commission_rate: "20.00", status: "pending", created_at: "2026-10-13T09:10:00.000Z" }`; `commissions_processed = false`.<br/>• **After Step 2a (while `'pending'`)**: Row `#1` updated in place to `commission_amount: "200.00"` (keeping original `created_at: "2026-10-13T09:10:00.000Z"`); `commissions_processed = true`.<br/>• **After Step 2b (when Row `#1` is `'paid'`)**: Row `#1` (`"80.00"`, `status: "paid"`) is preserved and a **2nd row is inserted** for the delta: `{ id: 2, doctor_id: 2, invoice_item_id: 707, commission_amount: "120.00", commission_rate: "20.00", status: "pending", created_at: "2026-10-14T09:10:00.000Z" }`. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:136-139, 263-293, 321-332; scripts/audit/commission-trace/behavior-traces-output.json:118-179]` |

### Scenario `g`: Sync run twice in a row
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Same paid invoice setup as Scenario `a` (`invoice_id=507, item_id=708, total='500.00', rate='20.00'`)<br/>• Run `syncCommissionsForInvoices()` once, then immediately run both global `syncCommissionsForInvoices()` and targeted `syncCommissionsForInvoices([507])` a second time | • **Run 1**: Inserts 1 row (`id=1, commission_amount="100.00", status="pending"`), sets `commissions_processed = true`, returns `1`.<br/>• **Run 2 (global & targeted)**: Returns `0` inserted rows; `dental_doctor_commissions` still has exactly **1 row** (`id=1, commission_amount="100.00"`), guarded by `accruedAmount > totalRecorded + 0.005` (`100.00 > 100.005` is false). | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:263-277; scripts/audit/commission-trace/behavior-traces-output.json:180-214]` |

### Scenario `h`: Invoice cancelled after commissions exist
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • `PUT /api/financial/invoices` with `{ id, action: "cancel" }` (with `SUM(dental_payments.amount) == 0`; note that if `dental_payments` has `SUM(amount) > 0`, `invoices/route.js:633` blocks cancellation with HTTP 400)<br/>• **Case h1 (Open period)**: Commission `#1` (`100.00`, `status='pending'`, not in any approved/paid payroll sheet)<br/>• **Case h2 (Closed/paid payroll)**: Commission `#10` (`100.00`, `status='paid'`, in paid payroll sheet `#1` for `9/2026`) | • **Case h1 (Open period)**: Row `#1` updated in place:<br/>`{ id: 1, doctor_id: 2, invoice_item_id: 709, commission_amount: "100.00", status: "voided", voided_at: "2026-10-16T12:00:00.000Z", void_reason: "Invoice cancelled" }`<br/>• **Case h2 (Already paid in payroll)**: Row `#10` (`"100.00"`, `status: "paid"`) is kept untouched and a **2nd negative row is inserted**:<br/>`{ id: 2, doctor_id: 2, invoice_item_id: 710, commission_amount: "-100.00", commission_rate: "20.00", status: "reversed", reversal_of_id: 10, void_reason: "Reversal: invoice cancelled after payroll payout" }` | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:627-641, 724-753; scripts/audit/commission-trace/behavior-traces-output.json:215-259]` |


### Scenario `i`: Doctor with mode `'none'`
| Inputs | Produced Rows (`dental_doctor_commissions`) & Invoice State | Evidence |
| :--- | :--- | :--- |
| • `dental_users`: `id=5, commission_mode='none', commission_rate='25.00'`<br/>• `dental_procedure_commissions`: `doctor_id=5, template_id=10, commission_rate='40.00'`<br/>• `dental_invoices`: `id=510, status='paid', total='500.00', paid_amount='500.00'`<br/>• `dental_invoice_items`: `id=711, source_type='procedure', source_id=311, appointment_id=110, total='500.00'` | **0 rows inserted (`commissions: []`)**, even though both `commission_rate` (`25%`) and a procedure override (`40%`) are positive, because `if (mode === 'none' \|\| baseRate <= 0) continue;` (`sync/route.js:252`) skips any doctor on `mode === 'none'`.<br/>• `invoice.commissions_processed` is still updated to `true` (`sync/route.js:328-332`). | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:252, 328-332; scripts/audit/commission-trace/behavior-traces-output.json:260-264]` |

### Scenario `j`: Lab order linked to a plan with a different dentist
| Inputs | Produced Rows (`dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Lab order doctor: `id=2, commission_mode='flat_rate', commission_rate='25.00'`<br/>• Treatment plan dentist: `id=4, commission_mode='flat_rate', commission_rate='50.00'`<br/>• `dental_treatment_plans`: `id=205, dentist_id=4, approved_by=4`<br/>• `dental_invoices`: `id=511, status='paid', treatment_plan_id=205, total='2000.00'`<br/>• `dental_invoice_items`: `id=712, source_type='lab_order', source_id=605, treatment_plan_id=205, total='2000.00'`<br/>• **Case j1**: `dental_lab_orders.doctor_id = 2` (`patient_fee='2000.00', cost='500.00', treatment_plan_id=205`)<br/>• **Case j2**: `dental_lab_orders.doctor_id = null` (`treatment_plan_id=205`) | • **Case j1 (`lo.doctor_id = 2`)**: **1 row inserted crediting Lab Order Doctor `#2`** (`25%` of `2000 - 500 = 1500` = `375.00`); Plan Dentist `#4` receives nothing:<br/>`{ id: 1, doctor_id: 2, invoice_item_id: 712, commission_amount: "375.00", commission_rate: "25.00", status: "pending" }`<br/>• **Case j2 (`lo.doctor_id = null`)**: **0 rows inserted (`[]`)**, because `sync/route.js:158` (`if (!lo \|\| !lo.doctor_id) continue;`) never falls back to `treatment_plan_id` for lab orders. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:152-160; scripts/audit/commission-trace/behavior-traces-output.json:265-282]` |

### Scenario `k`: Payroll run twice for the same period
| Inputs | Produced Rows (`dental_payroll_sheets` & `dental_doctor_commissions`) | Evidence |
| :--- | :--- | :--- |
| • Doctor: `id=2, base_salary='10000.00', commission_mode='flat_rate', commission_rate='20.00'`<br/>• `dental_doctor_commissions`: `id=1, doctor_id=2, invoice_item_id=713, commission_amount='200.00', status='pending', created_at='2026-10-10T10:00:00.000Z'`<br/>• **Step 1**: Call `POST /api/payroll` (`user_id=2, month=10, year=2026, base_salary=10000, net_payout=10200, status='paid'`)<br/>• **Step 2**: Call `GET /api/payroll?month=10&year=2026`<br/>• **Step 3**: Call `POST /api/payroll` a second time for the same period (`user_id=2, month=10, year=2026, status='paid'`) | • **After Step 1**: 1 payroll sheet inserted (`id=1, user_id=2, month=10, year=2026, net_payout="10200.00", status="paid"`); Commission `#1` updated from `status: "pending"` to `status: "paid"`.<br/>• **Step 2 (`GET /api/payroll`)**: Returns `commissions: 200`, `net_payout: 10200`, `commission_summary: { payable_total: 200, accrued_gross: 200, entry_count: 1 }` (includes the `'paid'` row without doubling).<br/>• **After Step 3 (2nd save)**: Updates Sheet `#1` in place (still 1 sheet row, `net_payout="10200.00"`); still 1 commission row (`id=1, commission_amount="200.00", status="paid"`). | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:51-58, 207-224, 292-335; scripts/audit/commission-trace/behavior-traces-output.json:283-396]` |


---

## 14. Demo-Data Observations (SELECT Only, Counts and IDs)

All observations below come from read-only `SELECT` queries executed via `scripts/audit/commission-trace/query-demo-db.mjs` and recorded in `scripts/audit/commission-trace/demo-db-observations.json` (zero personal data, IDs and counts only) `[CONFIRMED: scripts/audit/commission-trace/query-demo-db.mjs:19-405, scripts/audit/commission-trace/demo-db-observations.json:550-3866]`.

### Baseline Table Counts in Demo Database
- **`dental_users`**: `4` active users (`id=1` Admin `flat_rate 20%`, `id=2` Dentist `flat_rate 25%`, `id=3` Dentist `flat_rate 20%`, `id=4` Dentist `flat_rate 50%`) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:550-591]`.
- **`dental_procedure_commissions`**: `0` rows `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:592]`.
- **`dental_payroll_sheets`**: `8` rows (`id=1..4` for `10/2026`: users `1` and `4` `'paid'`, users `2` and `3` `'draft'`; `id=5..8` for `9/2026`: users `1..4` all `'approved'`) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:593-706]`.
- **`dental_doctor_commissions`**: `55` rows total (`id=1..55`): `30` `'pending'`, `15` `'paid'`, `10` `'approved'`, `0` `'voided'`, `0` `'reversed'` `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:707-2468]`.

### 14.1 Duplicates per `invoice_item_id`
- **Count**: `4` invoice items (`8` commission rows total) have multiple rows in `dental_doctor_commissions` `[CONFIRMED: scripts/audit/commission-trace/query-demo-db.mjs:126-140, scripts/audit/commission-trace/demo-db-observations.json:2469-2550]`.
- **Why they occurred**: `seed-demo.mjs:677-684` inserted initial rows (`#1, #13, #15, #17`) with `status = 'approved'` at `20%` (sometimes for a round-robin dentist `dentists[i % dentists.length]`). Later, when `syncCommissionsForInvoices()` ran after `dental_users.commission_rate` was increased to `25%` (`doctor_id=2`) and `50%` (`doctor_id=4`), `sync/route.js:274-292` saw `accruedAmount > totalRecorded` and no `'pending'` row (because the seeded row had `status = 'approved'`), so it inserted a second `'pending'` delta row (`#39, #40, #41, #42`) for the difference `[CONFIRMED: apps/web/scripts/seed-demo.mjs:674-684, apps/web/src/app/api/commissions/sync/route.js:274-292, scripts/audit/commission-trace/demo-db-observations.json:2469-2550]`.

| `invoice_item_id` | Row Count | Commission IDs | Statuses | Credited `doctor_id`s | Commission Amounts | Evidence |
| :-: | :-: | :--- | :--- | :--- | :--- | :--- |
| `1` | `2` | `[1, 39]` | `['approved', 'pending']` | `[2, 2]` | `[50.00, 12.50]` (sum `62.50` = `25%` of `250.00`) | `[CONFIRMED: demo-db-observations.json:2470-2489]` |
| `13` | `2` | `[13, 40]` | `['approved', 'paid']` | `[2, 4]` | `[24.00, 36.00]` (sum `60.00` = `50%` of `120.00`; split across 2 doctors!) | `[CONFIRMED: demo-db-observations.json:2490-2509]` |
| `15` | `2` | `[15, 41]` | `['approved', 'pending']` | `[4, 2]` | `[1600.00, 400.00]` (sum `2000.00` = `25%` of `8000.00`; split across 2 doctors!) | `[CONFIRMED: demo-db-observations.json:2510-2529]` |
| `17` | `2` | `[17, 42]` | `['approved', 'paid']` | `[3, 4]` | `[120.00, 180.00]` (sum `300.00` = `50%` of `600.00`; split across 2 doctors!) | `[CONFIRMED: demo-db-observations.json:2530-2549]` |

### 14.2 Commissions on Invoices Not Fully Paid
- **Count**: `6` commission rows (`id IN (5, 6, 7, 8, 9, 10)`) exist on invoices whose status is `'pending'` with `paid_amount = 0.00` and `SUM(dental_payments.amount) = 0` (created by `seed-demo.mjs:669-685`, which seeds commissions on the first 20 `dental_invoice_items` regardless of invoice payment status) `[CONFIRMED: apps/web/scripts/seed-demo.mjs:669-685, scripts/audit/commission-trace/demo-db-observations.json:2551-2624]`.

| `commission_id` | `doctor_id` | `invoice_item_id` | `commission_amount` | `commission_status` | `invoice_id` | `invoice_status` | `invoice_total` | `invoice_paid_amount` | Evidence |
| :-: | :-: | :-: | :---: | :---: | :-: | :---: | :---: | :---: | :--- |
| `5` | `3` | `5` | `60.00` | `'approved'` | `5` | `'pending'` | `287.50` | `0.00` | `[CONFIRMED: demo-db-observations.json:2552-2563]` |
| `6` | `4` | `6` | `240.00` | `'paid'` | `6` | `'pending'` | `1380.00` | `0.00` | `[CONFIRMED: demo-db-observations.json:2564-2575]` |
| `7` | `2` | `7` | `120.00` | `'approved'` | `7` | `'pending'` | `690.00` | `0.00` | `[CONFIRMED: demo-db-observations.json:2576-2587]` |
| `8` | `3` | `8` | `700.00` | `'pending'` | `8` | `'pending'` | `3967.50` | `0.00` | `[CONFIRMED: demo-db-observations.json:2588-2599]` |
| `9` | `4` | `9` | `70.00` | `'approved'` | `9` | `'pending'` | `345.00` | `0.00` | `[CONFIRMED: demo-db-observations.json:2600-2611]` |
| `10` | `2` | `10` | `50.00` | `'pending'` | `10` | `'pending'` | `287.50` | `0.00` | `[CONFIRMED: demo-db-observations.json:2612-2623]` |

### 14.3 Fully Paid Invoices With an Eligible Doctor and No Commission Row
- **Count**: `0` rows (`"paidInvoicesMissingCommissions": []`) `[CONFIRMED: scripts/audit/commission-trace/query-demo-db.mjs:160-204, scripts/audit/commission-trace/demo-db-observations.json:2625]`.

### 14.4 Commission Rows for Doctors on Mode `'none'`
- **Count**: `0` rows (`"rowsForModeNone": []`; all 4 users in `dental_users` currently have `commission_mode = 'flat_rate'`) `[CONFIRMED: scripts/audit/commission-trace/query-demo-db.mjs:206-220, scripts/audit/commission-trace/demo-db-observations.json:550-591, 2626]`.


### 14.5 Amounts That Are Not `rate × base` to the Cent
- **Count**: `13` rows when comparing `commission_amount` against `ROUND(item.total * commission_rate / 100, 2)` (`id IN (2, 4, 12, 14, 18, 36, 37, 39, 40, 41, 42, 54)`), or `12` rows when comparing lab orders against net base `ROUND((patient_fee - cost) * commission_rate / 100, 2)` (`id IN (2, 4, 12, 14, 18, 36, 37, 38, 39, 40, 41, 42)`) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:2627-2836]`.

| `commission_id` | `doctor_id` | `invoice_item_id` | `source_type` | `commission_amount` | `commission_rate` | `item_total` | `lab_cost` | `rate × item_total` | `rate × (fee - cost)` | Cause of Discrepancy |
| :-: | :-: | :-: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `2` | `3` | `2` | `null` | `87.50` | `20.00%` | `350.00` | — | `70.00` | `70.00` | Computed as `25%` (`87.50`) while `commission_rate` stored `20.00%` `[CONFIRMED: demo-db-observations.json:2629-2643]` |
| `4` | `2` | `4` | `null` | `50.00` | `20.00%` | `200.00` | — | `40.00` | `40.00` | Computed as `25%` (`50.00`) while `commission_rate` stored `20.00%` `[CONFIRMED: demo-db-observations.json:2645-2659]` |
| `12` | `4` | `12` | `null` | `62.50` | `20.00%` | `250.00` | — | `50.00` | `50.00` | Computed as `25%` (`62.50`) while `commission_rate` stored `20.00%` `[CONFIRMED: demo-db-observations.json:2661-2675]` |
| `14` | `3` | `14` | `null` | `300.00` | `20.00%` | `1200.00` | — | `240.00` | `240.00` | Computed as `25%` (`300.00`) while `commission_rate` stored `20.00%` `[CONFIRMED: demo-db-observations.json:2677-2691]` |
| `18` | `4` | `18` | `null` | `625.00` | `20.00%` | `2500.00` | — | `500.00` | `500.00` | Computed as `25%` (`625.00`) while `commission_rate` stored `20.00%` `[CONFIRMED: demo-db-observations.json:2693-2707]` |
| `36` | `1` | `52` | `'lab_order'` (`#230`) | `2500.00` | `20.00%` | `10000.00` | `0.00` | `2000.00` | `2000.00` | Pre-fix row: `25%` (`2500.00`) recorded with `commission_rate = 20.00%` `[CONFIRMED: demo-db-observations.json:2709-2723]` |
| `37` | `1` | `53` | `'lab_order'` (`#229`) | `5000.00` | `20.00%` | `10000.00` | `0.00` | `2000.00` | `2000.00` | Pre-fix row: `50%` (`5000.00`) recorded with `commission_rate = 20.00%` `[CONFIRMED: demo-db-observations.json:2725-2739]` |
| `38` | `1` | `54` | `'lab_order'` (`#1`) | `360.00` | `20.00%` | `1800.00` | `450.00` | `360.00` | `270.00` | Pre-fix row: `20%` computed on gross `1800.00` instead of net `1800 - 450 = 1350.00` `[CONFIRMED: demo-db-observations.json:2741-2755]` |
| `39` | `2` | `1` | `null` | `12.50` | `25.00%` | `250.00` | — | `62.50` | `62.50` | Incremental delta row on top of Row `#1` (`50.00`) `[CONFIRMED: demo-db-observations.json:2757-2771]` |
| `40` | `4` | `13` | `null` | `36.00` | `50.00%` | `120.00` | — | `60.00` | `60.00` | Incremental delta row on top of Row `#13` (`24.00`) `[CONFIRMED: demo-db-observations.json:2773-2787]` |
| `41` | `2` | `15` | `null` | `400.00` | `25.00%` | `8000.00` | — | `2000.00` | `2000.00` | Incremental delta row on top of Row `#15` (`1600.00`) `[CONFIRMED: demo-db-observations.json:2789-2803]` |
| `42` | `4` | `17` | `null` | `180.00` | `50.00%` | `600.00` | — | `300.00` | `300.00` | Incremental delta row on top of Row `#17` (`120.00`) `[CONFIRMED: demo-db-observations.json:2805-2819]` |
| `54` | `4` | `80` | `'lab_order'` (`#3`) | `2850.00` | `50.00%` | `8500.00` | `2800.00` | `4250.00` | `2850.00` | Matches current rule `50% × (8500 - 2800) = 2850.00` (differs from gross `item_total`) `[CONFIRMED: demo-db-observations.json:2821-2835]` |

### 14.6 Rows Whose Invoice Was Cancelled, Orphans, and More Than Two Decimals
- **Rows whose invoice was cancelled (`inv.status = 'cancelled'`)**: `0` rows (`"rowsOnCancelledInvoices": []`) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:2837]`.
- **Orphans (missing `dental_users`, `dental_invoice_items`, or `dental_invoices`)**: `0` rows (`"orphans": []`) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:2838]`.
- **Amounts with more than two decimals (`commission_amount != ROUND(commission_amount, 2)`)**: `0` rows (`"moreThanTwoDecimals": []`) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:2839]`.


### 14.7 Lab Order Lines Credited to a Doctor Other Than the Lab Order's Doctor (Including `#36`, `#37`, and `#38`)
- **Count**: Out of `4` lab-order commission rows in the demo database (`#36, #37, #38, #54`), **`3` rows (`#36, #37, #38` on Invoice `#55`) credit `doctor_id = 1` (Administrator / `inv.created_by`) instead of the lab order's assigned `lo.doctor_id`**, while `1` post-fix row (`#54` on Invoice `#101`) correctly credits `lo.doctor_id = 4` on `patient_fee - cost` `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:2840-3188]`.

| `commission_id` | `invoice_id` | `invoice_item_id` | `lab_order_id` (`source_id`) | Lab Order `doctor_id` | Credited `doctor_id` (and `inv.created_by`) | `patient_fee` / `cost` | `commission_rate` | `commission_amount` | `status` | Evidence |
| :-: | :-: | :-: | :-: | :-: | :-: | :---: | :---: | :---: | :---: | :--- |
| **`36`** | `55` | `52` | `230` | **`2`** | **`1`** (wrong) | `10000.00` / `0.00` | `20.00%` | `2500.00` | `'paid'` | `[CONFIRMED: demo-db-observations.json:2888-2909, 3070-3115]` |
| **`37`** | `55` | `53` | `229` | **`4`** | **`1`** (wrong) | `10000.00` / `0.00` | `20.00%` | `5000.00` | `'paid'` | `[CONFIRMED: demo-db-observations.json:2934-2955, 3116-3142]` |
| **`38`** | `55` | `54` | `1` | **`2`** | **`1`** (wrong) | `1800.00` / `450.00` | `20.00%` | `360.00` | `'paid'` | `[CONFIRMED: demo-db-observations.json:2980-3001, 3143-3169]` |
| `54` | `101` | `80` | `3` | `4` | `4` (correct) | `8500.00` / `2800.00` | `50.00%` | `2850.00` | `'paid'` | `[CONFIRMED: demo-db-observations.json:3049-3069, 3170-3188]` |

### 14.8 Commissions Already Linked to a Payroll Sheet
- **Count**: All **`55` commission rows** (`id=1..55`) fall into a `(doctor_id, month, year)` period that already has a row in `dental_payroll_sheets` `[CONFIRMED: scripts/audit/commission-trace/query-demo-db.mjs:376-397, scripts/audit/commission-trace/demo-db-observations.json:3189-3865]`:

---

## 15. Observed Problems and Unknowns

### 15.1 Table of Observed Problems (Facts Only)
| # | Problem | Evidence (Trace / Query / Code Behavior) | File & Line | Status Tag |
| :-: | :--- | :--- | :--- | :---: |
| 1 | **Paid or partially paid invoices cannot be cancelled to trigger commission void/reversal, and no payment refund/delete endpoint exists.** | `PUT /api/financial/invoices` returns HTTP 400 `"Cannot cancel invoice with recorded payments (... already paid). Please void or refund the payments first."` whenever `SUM(dental_payments.amount) > 0`, while `apps/web/src/app/api/financial/payments/route.js` defines only `GET` and `POST`. Thus the commission void/reversal code (`lines 724-753`) is unreachable for any invoice paid via `dental_payments`. | `apps/web/src/app/api/financial/invoices/route.js:627-641, 724-753`; `apps/web/src/app/api/financial/payments/route.js:10-246` | `[CONFIRMED]` |
| 2 | **Per-procedure commission overrides have no rendered UI.** | `UsersPage` defines `doctorCommissions`, `commissionForm`, `handleSaveCommission`, and `deleteCommission`, and fetches `GET /api/commissions?doctor_id=...`, but the JSX for `tab === "commissions"` renders only the Mode dropdown and Default Rate input. Demo DB has `0` rows in `dental_procedure_commissions`. | `apps/web/src/app/users/page.jsx:43-45, 254-312, 844-895` | `[CONFIRMED]` |
| 3 | **Cross-month partial payments mutate prior open/approved periods instead of accruing in the second payment's month.** | When an existing commission row has `status = 'pending'` (which remains `'pending'` even if its month's payroll sheet is `'draft'` or `'approved'`), a second payment in a later month executes `UPDATE dental_doctor_commissions SET commission_amount = ...` without updating `created_at` or splitting into a new row for the new month. | `apps/web/src/app/api/commissions/sync/route.js:274-283, 321-326`; `apps/web/src/app/api/payroll/route.js:207-224` | `[CONFIRMED]` |
| 4 | **`GET /api/financial/summary` includes `'voided'` commissions in `totalCommissions` and `totalPayroll`.** | `SELECT COALESCE(SUM(commission_amount), 0) as total_commissions FROM dental_doctor_commissions WHERE created_at >= ${startDate} AND created_at < ${endDate}` has no `AND status NOT IN ('voided', 'cancelled')` filter. | `apps/web/src/app/api/financial/summary/route.js:42-53` | `[CONFIRMED]` |
| 5 | **Runtime migration `runCommissionsHardeningMigration()` omits the 4 indexes from `20261015_commission_integrity_and_reversals.sql`.** | `migration.js:300-307` runs only `ALTER TABLE dental_doctor_commissions ADD COLUMN IF NOT EXISTS...`, omitting `uq_dental_doctor_commissions_pending_item`, `uq_dental_doctor_commissions_reversal_of`, `idx_dental_doctor_commissions_doctor_created`, and `idx_dental_doctor_commissions_item_status`. All 4 indexes are absent in the live demo DB. | `apps/web/src/app/api/utils/migration.js:294-317`; `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql:29-41`; `demo-db-observations.json:505-519` | `[CONFIRMED]` |
| 6 | **Deactivating a doctor (`DELETE /api/users/:id`) hides them and their unpaid `'pending'` commissions from `/payroll`.** | `DELETE /api/users/:id` sets `is_active = false`, and `GET /api/payroll` (without `user_id`) queries `WHERE u.is_active = true`. | `apps/web/src/app/api/users/[id]/route.js:192`; `apps/web/src/app/api/payroll/route.js:29` | `[CONFIRMED]` |
| 7 | **Dentists cannot view their own commissions or payroll, while Receptionists can view and edit every doctor's commissions and payroll.** | `GET /api/payroll` and `GET /api/commissions` require `view_financial`/`edit_financial` (granted to `Receptionist` and `Office Manager`, denied to `Dentist`), with no self-access path for `user.id === doctor_id`. | `apps/web/db/schema.sql:636-680`; `apps/web/src/app/api/payroll/route.js:8`; `apps/web/src/app/api/commissions/route.js:6` | `[CONFIRMED]` |
| 8 | **Historical demo DB rows (`#36, #37, #38`, duplicates `#1/#39, #13/#40, #15/#41, #17/#42`, and unpaid-invoice rows `#5..#10`) violate current rules.** | Demo DB contains 3 lab-order commissions (`#36, #37, #38`) credited to Admin `#1` instead of `lo.doctor_id`, 4 duplicate `invoice_item_id` pairs (`3` split across two different doctors), 6 commissions on unpaid `'pending'` invoices (`#5..#10`), and 10 seeded `'approved'` rows that `POST /api/payroll` never transitions to `'paid'`. | `scripts/audit/commission-trace/demo-db-observations.json:2469-3227`; `apps/web/scripts/seed-demo.mjs:677-684` | `[CONFIRMED]` |
| 9 | **Per-procedure override of `0%` is ignored and falls back to the doctor's default rate.** | `sync/route.js:247` checks `if (specRate.length && parseFloat(specRate[0].commission_rate) > 0)`, so setting a procedure override to `0.00%` for a specific template does not exempt that procedure from commission. | `apps/web/src/app/api/commissions/sync/route.js:247-249` | `[CONFIRMED]` |

### 15.2 Rules the Code Does Not Define (Unknowns)
1. **How a paid or partially paid invoice can be refunded, credited, or cancelled** so that the commission void/reversal logic in `PUT /api/financial/invoices` (`lines 724-753`) can actually execute `[NOT FOUND: searched apps/web/src/app/api/financial/ for payment refund/void/delete routes]`.
2. **Whether a treatment plan item performed by a different appointment dentist should credit the performing appointment dentist (`a.dentist_id`), the treatment plan owner (`tp.dentist_id`), or split between them** (currently `sync/route.js:193` always credits `appt_dentist_id` first) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:193]`.
3. **What should happen when a partial payment is collected in Month 1 (while Month 1 payroll is `'draft'` or `'approved'`) and the remaining balance is collected in Month 2** — whether Month 2's payment should create a separate commission row dated in Month 2 instead of mutating Month 1's `'pending'` row in place `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:278-283, 321-326]`.
4. **Whether invoice-header discounts (`dental_invoices.discount`) should be absorbed 100% by the clinic or shared proportionally by reducing the doctor's commissionable base** (currently absorbed 100% by the clinic on paid invoices) `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:147, 254]`.
5. **Whether doctors (`Dentist` role) should be able to view their own commission breakdown and payslip**, and whether `Receptionist` should be allowed to view/edit all doctors' salaries and payroll sheets `[CONFIRMED: apps/web/db/schema.sql:636-668, apps/web/src/app/api/payroll/route.js:8]`.
6. **Whether a `0%` per-procedure override in `dental_procedure_commissions` should mean `0%` commission for that procedure** rather than falling back to `dental_users.commission_rate` `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:247]`.
7. **How to reconcile the historical demo database rows** (`#36, #37, #38` credited to `doctor_id=1`, duplicate pairs `#1/#39, #13/#40, #15/#41, #17/#42`, unpaid-invoice rows `#5..#10`, and `'approved'` status rows) `[CONFIRMED: scripts/audit/commission-trace/demo-db-observations.json:2469-3188]`.

---

## 16. Questions for the Owner

Each question below is presented as a concrete choice and covers only areas where the current code defines no rule or has contradictory rules:

1. **Refunds and Cancelling Paid Invoices**: Today, cancelling an invoice with payments is blocked (`invoices/route.js:633`) and no payment refund endpoint exists, making commission reversals unreachable on paid invoices. How should refunds and paid-invoice cancellations work?
   - **Option A**: Add a payment refund/void action (on `dental_payments`) that reduces `paid_amount` and proportionally voids/reverses commissions, and require refunding payments before cancelling an invoice.
   - **Option B**: Allow `PUT /api/financial/invoices` (`action: "cancel"`) to cancel a paid invoice directly in one step, automatically voiding/reversing both its payments and its commissions.

2. **Cross-Month Partial Payments on Unpaid/Approved Payroll Sheets**: When a patient pays 40% in Month 1 (creating a `'pending'` commission in Month 1) and pays the remaining 60% in Month 2 before Month 1's payroll is marked `'paid'`, which period should receive the 60% commission?
   - **Option A**: Each payment's commission belongs to the month in which that payment was collected (insert a new `'pending'` row dated in Month 2 whenever the prior row's `created_at` is in a different month or an `'approved'` payroll sheet).
   - **Option B**: Keep updating the original `'pending'` row in Month 1 until Month 1's payroll sheet is marked `'paid'`.

3. **Invoice-Header Discounts**: When a clinic-wide discount is entered on the invoice header (`dental_invoices.discount`), who should bear the discount?
   - **Option A**: The clinic absorbs 100% of the invoice-header discount (doctors earn commission on full `item.total`, as the code does today).
   - **Option B**: Allocate the invoice-header discount proportionally across non-lab line items so the doctor earns commission only on the discounted net amount collected.

4. **Dentist Reassignment or Rate Change After Partial Accrual**: If an appointment's `dentist_id` or a doctor's `commission_rate` is changed after a partial commission row already exists:
   - **Option A**: Freeze the doctor and rate at the time of invoice creation (or first payment) so subsequent payments on the same invoice item use the original doctor and rate.
   - **Option B**: Apply the new doctor/rate only to future payment deltas (as new rows), leaving prior rows untouched.
   - **Option C**: Retroactively reassign/recalculate open `'pending'` commission rows to the new doctor/rate.

5. **Treatment Plan Item Performed by a Different Dentist**: When Dentist A owns the treatment plan (`tp.dentist_id`) and Dentist B performs the appointment (`a.dentist_id`), who should earn the commission?
   - **Option A**: Credit 100% of the line-item commission to the performing appointment dentist (`a.dentist_id`, as the code does today).
   - **Option B**: Credit 100% to the treatment plan owner (`tp.dentist_id`).
   - **Option C**: Split the commission between the performing dentist and the plan owner according to a configurable ratio.

6. **Commission Visibility for Dentists and Receptionists**: Who should be allowed to see commissions and payroll?
   - **Option A**: Allow a logged-in `Dentist` to view **only their own** commissions and payslip (`user.id === doctor_id`), and restrict full clinic-wide payroll/salary viewing and editing to `Administrator` and `Office Manager` (removing payroll access from `Receptionist`).
   - **Option B**: Keep the current model where `Dentist` sees no commissions and anyone with `view_financial` / `edit_financial` (including `Receptionist`) can view and edit all staff payroll and commissions.

7. **Per-Procedure Override UI and `0%` Override Rule**:
   - **Option A**: Render the per-procedure override table and form inside `/users` → **Commissions** tab (wiring up the existing `doctorCommissions`, `handleSaveCommission`, and `deleteCommission` handlers), and treat a `0.00%` override as an explicit `0%` commission for that procedure.
   - **Option B**: Remove the unused per-procedure override feature and use only a single flat percentage rate per doctor.

8. **Historical Demo Database Cleanup (`#36, #37, #38`, duplicates `#1/#39, #13/#40, #15/#41, #17/#42`, unpaid-invoice rows `#5..#10`, and `'approved'` status rows)**:
   - **Option A**: Run a one-time reconciliation migration/script on the demo database to void/reverse misattributed rows `#36, #37, #38` and unpaid-invoice rows `#5..#10`, deduplicate `#1/#39, #13/#40, #15/#41, #17/#42`, normalize `'approved'` to `'pending'`/`'paid'`, and re-sync.
   - **Option B**: Leave existing demo database rows untouched as historical fixtures.

---

## 17. Appendix

### 17.1 Index of Every File That Touches Commissions (With One-Line Role)
| File Path | One-Line Role | Evidence |
| :--- | :--- | :--- |
| `apps/web/db/schema.sql` | Defines `dental_users` commission columns, `dental_procedure_commissions`, `dental_payroll_sheets`, `dental_doctor_commissions`, and their indexes. | `[CONFIRMED: apps/web/db/schema.sql:51-53, 324, 779-835, 1047-1052]` |
| `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql` | SQL migration adding `voided_at`, `void_reason`, `reversal_of_id` and 4 integrity/lookup indexes on `dental_doctor_commissions`. | `[CONFIRMED: apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql:1-49]` |
| `apps/web/src/app/api/utils/migration.js` | Provides `runCommissionsHardeningMigration()` to add `voided_at`, `void_reason`, and `reversal_of_id` columns at runtime. | `[CONFIRMED: apps/web/src/app/api/utils/migration.js:291-322]` |
| `apps/web/src/app/api/commissions/sync/route.js` | Implements `syncCommissionsForInvoices()` and `POST /api/commissions/sync` to calculate, insert, and update doctor commission rows. | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:1-386]` |
| `apps/web/src/app/api/payroll/sync/route.js` | Re-exports `POST` from `apps/web/src/app/api/commissions/sync/route.js` as `/api/payroll/sync`. | `[CONFIRMED: apps/web/src/app/api/payroll/sync/route.js:1-5]` |
| `apps/web/src/app/api/commissions/route.js` | Implements `GET /api/commissions` and `POST /api/commissions` to list and upsert per-procedure commission rate overrides. | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:1-59]` |
| `apps/web/src/app/api/commissions/[id]/route.js` | Implements `DELETE /api/commissions/:id` to delete a per-procedure commission override row. | `[CONFIRMED: apps/web/src/app/api/commissions/[id]/route.js:1-27]` |
| `apps/web/src/app/api/payroll/route.js` | Implements `GET /api/payroll` (monthly aggregation & breakdown) and `POST /api/payroll` (saving payroll sheets & marking commissions `'paid'`). | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:1-357]` |
| `apps/web/src/app/api/financial/payments/route.js` | Records patient payments (`POST /api/financial/payments`), resets `commissions_processed = false`, and auto-calls `syncCommissionsForInvoices()`. | `[CONFIRMED: apps/web/src/app/api/financial/payments/route.js:8, 198, 208-217]` |
| `apps/web/src/app/api/financial/invoices/route.js` | Creates invoices (`POST`) and cancels unpaid invoices (`PUT`), voiding open commissions or inserting negative `'reversed'` rows. | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:643-756]` |
| `apps/web/src/app/api/financial/summary/route.js` | Implements `GET /api/financial/summary`, summing `dental_doctor_commissions.commission_amount` into `totalCommissions` and `totalPayroll`. | `[CONFIRMED: apps/web/src/app/api/financial/summary/route.js:31-53]` |
| `apps/web/src/app/api/users/route.js` | Returns user `commission_rate` and `commission_mode` (`GET`) and initializes new users with `commission_mode = 'none'` (`POST`). | `[CONFIRMED: apps/web/src/app/api/users/route.js:29, 73-75]` |
| `apps/web/src/app/api/users/[id]/route.js` | Updates `commission_rate` and `commission_mode` on `dental_users` (`PUT /api/users/:id`) and soft-deactivates users (`DELETE`). | `[CONFIRMED: apps/web/src/app/api/users/[id]/route.js:94-95, 143-144, 192]` |
| `apps/web/src/app/api/patients/[id]/unbilled/route.js` | Builds unbilled invoice line candidates with `source_type`, `source_id`, `appointment_id`, `treatment_plan_id`, and `template_id`. | `[CONFIRMED: apps/web/src/app/api/patients/[id]/unbilled/route.js:95-228]` |
| `apps/web/src/app/api/utils/lab-orders-data.js` | Defaults new plan-linked lab orders' `doctor_id` to `plan.dentist_id` and blocks editing `doctor_id`/`patient_fee`/`cost` on invoiced lab orders. | `[CONFIRMED: apps/web/src/app/api/utils/lab-orders-data.js:91, 158, 545-579]` |
| `apps/web/src/app/api/utils/overdue-invoices.js` | Transitions past-due invoices to `'overdue'` without mutating doctor commissions. | `[CONFIRMED: apps/web/src/app/api/utils/overdue-invoices.js:11-15]` |
| `apps/web/src/app/api/settings/reset/route.js` | Truncates `dental_doctor_commissions`, `dental_procedure_commissions`, and `dental_payroll_sheets` during full database reset. | `[CONFIRMED: apps/web/src/app/api/settings/reset/route.js:27-29, 83]` |
| `apps/web/src/app/payroll/page.jsx` | Renders `/payroll` UI (Sync button, Employee Commission Split panel, per-employee Breakdown table, and Review Payroll modal). | `[CONFIRMED: apps/web/src/app/payroll/page.jsx:12-540]` |
| `apps/web/src/app/users/page.jsx` | Renders `/users` → **Commissions** tab to edit `commission_mode` and `commission_rate` (plus unrendered per-procedure override handlers). | `[CONFIRMED: apps/web/src/app/users/page.jsx:41-45, 254-334, 818-898]` |
| `apps/web/src/app/reports/page.jsx` | Renders `/reports` Financial Summary (`tab=summary`) and Payroll & Commissions (`tab=payroll`) views. | `[CONFIRMED: apps/web/src/app/reports/page.jsx:58-70, 251-450]` |
| `apps/web/src/app/financial/page.jsx` | Renders `/financial` with `"Payroll Management"` navigation tab, invoice creation, payment recording, and invoice cancellation. | `[CONFIRMED: apps/web/src/app/financial/page.jsx:581-608]` |
| `apps/web/src/app/financial/summary/page.jsx` | Redirects `/financial/summary` to `/reports?tab=summary`. | `[CONFIRMED: apps/web/src/app/financial/summary/page.jsx:5-12]` |
| `apps/web/src/components/Sidebar.jsx` | Defines sidebar navigation entry for `/payroll` (gated by `view_financial`). | `[CONFIRMED: apps/web/src/components/Sidebar.jsx:45]` |
| `apps/web/scripts/seed-demo.mjs` | Seeds sample commission configs on `dental_users`, 20 rows in `dental_doctor_commissions`, and rows in `dental_payroll_sheets`. | `[CONFIRMED: apps/web/scripts/seed-demo.mjs:571-711]` |
| `apps/web/scripts/seed-payroll.mjs` | Standalone seed script that populates `dental_users`, `dental_doctor_commissions`, and `dental_payroll_sheets`. | `[CONFIRMED: apps/web/scripts/seed-payroll.mjs:10-122]` |
| `apps/web/src/app/api/commissions-hardening.test.ts` | Vitest suite testing commission routing, lab cost deduction, waterfall allocation, cancellation reversals, and payroll breakdown. | `[CONFIRMED: apps/web/src/app/api/commissions-hardening.test.ts:1-925]` |
| `apps/web/src/app/api/commissions/commissions-sync-fixes.test.ts` | Vitest suite testing targeted invoice sync, override precedence, cross-period delta updates, and payment timestamp fallback. | `[CONFIRMED: apps/web/src/app/api/commissions/commissions-sync-fixes.test.ts:1-319]` |
| `apps/web/src/app/api/payroll/commission-breakdown.test.ts` | Vitest suite testing `GET /api/payroll` SQL columns and `runCommissionsHardeningMigration()`. | `[CONFIRMED: apps/web/src/app/api/payroll/commission-breakdown.test.ts:1-145]` |
| `apps/web/src/app/api/business-integrity-hardening.test.ts` | Vitest suite testing invoice cancellation commission voiding (`'voided'`) vs. post-payroll negative reversal (`'reversed'`). | `[CONFIRMED: apps/web/src/app/api/business-integrity-hardening.test.ts:55-210]` |
| `apps/web/src/app/api/owner-decisions-hardening.test.ts` | Vitest suite testing partial-payment waterfall and overdue-invoice non-mutation of commissions. | `[CONFIRMED: apps/web/src/app/api/owner-decisions-hardening.test.ts:440-610]` |
| `docs/commission-policy.md` | Existing specification document describing commission policy and the Employee Commission Breakdown UI. | `[CONFIRMED: docs/commission-policy.md:1-123]` |

### 17.2 Every Commission-Related Endpoint
| Method | Path | Handler File & Lines | Permission Checked | Tables Written | Evidence |
| :---: | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/commissions` | `apps/web/src/app/api/commissions/route.js:4-25` | `view_financial` | *(None — read-only)* | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:4-25]` |
| `POST` | `/api/commissions` | `apps/web/src/app/api/commissions/route.js:27-59` | `edit_financial` | `dental_procedure_commissions`, `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/commissions/route.js:27-59]` |
| `DELETE` | `/api/commissions/:id` | `apps/web/src/app/api/commissions/[id]/route.js:4-27` | `edit_financial` | `dental_procedure_commissions`, `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/commissions/[id]/route.js:4-27]` |
| `POST` | `/api/commissions/sync` | `apps/web/src/app/api/commissions/sync/route.js:350-386` | `edit_financial` | `dental_doctor_commissions`, `dental_invoices` (`commissions_processed`), `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/commissions/sync/route.js:306-386]` |
| `POST` | `/api/payroll/sync` | `apps/web/src/app/api/payroll/sync/route.js:3-5` | `edit_financial` (delegates to `/api/commissions/sync`) | `dental_doctor_commissions`, `dental_invoices` (`commissions_processed`), `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/payroll/sync/route.js:1-5]` |
| `GET` | `/api/payroll` | `apps/web/src/app/api/payroll/route.js:6-280` | `["view_financial", "edit_financial"]` | `dental_doctor_commissions` *(DDL `ALTER TABLE ADD COLUMN IF NOT EXISTS` via `runCommissionsHardeningMigration()` on first call)* | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:6-21, apps/web/src/app/api/utils/migration.js:294-317]` |
| `POST` | `/api/payroll` | `apps/web/src/app/api/payroll/route.js:282-357` | `edit_financial` | `dental_users` (`base_salary`), `dental_payroll_sheets`, `dental_doctor_commissions` (`status`), `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/payroll/route.js:282-357]` |
| `GET` | `/api/financial/summary` | `apps/web/src/app/api/financial/summary/route.js:5-99` | `view_financial` OR `view_reports` | *(None — read-only)* | `[CONFIRMED: apps/web/src/app/api/financial/summary/route.js:5-99]` |
| `POST` | `/api/financial/payments` | `apps/web/src/app/api/financial/payments/route.js:44-246` | `edit_financial` | `dental_payments`, `dental_invoices` (`paid_amount`, `status`, `commissions_processed`), `dental_doctor_commissions` (via auto-sync), `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/financial/payments/route.js:169-236]` |
| `PUT` | `/api/financial/invoices` | `apps/web/src/app/api/financial/invoices/route.js:604-778` | `edit_financial` | `dental_invoices`, `dental_appointment_procedures`, `dental_treatment_plan_items`, `dental_appointments`, `dental_lab_orders`, `dental_doctor_commissions` (`voided` / `reversed`), `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/financial/invoices/route.js:678-768]` |
| `GET` | `/api/users` | `apps/web/src/app/api/users/route.js:9-45` | Authenticated (`user_management` required to see `commission_rate` & `commission_mode`) | *(None — read-only)* | `[CONFIRMED: apps/web/src/app/api/users/route.js:9-45]` |
| `POST` | `/api/users` | `apps/web/src/app/api/users/route.js:47-91` | `user_management` | `dental_users` (sets `commission_mode = 'none'`), `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/users/route.js:47-91]` |
| `PUT` | `/api/users/:id` | `apps/web/src/app/api/users/[id]/route.js:77-182` | `user_management` | `dental_users` (`commission_rate`, `commission_mode`, etc.), `dental_roles`, `dental_role_permissions`, `dental_audit_logs` | `[CONFIRMED: apps/web/src/app/api/users/[id]/route.js:77-182]` |
| `POST` | `/api/settings/reset` | `apps/web/src/app/api/settings/reset/route.js:13-118` | `user_management` | Truncates all 48 tables including `dental_doctor_commissions`, `dental_procedure_commissions`, `dental_payroll_sheets` | `[CONFIRMED: apps/web/src/app/api/settings/reset/route.js:13-118]` |

---

## 18. Running the Read-Only Commission Health Check (`scripts/commission-health-check.mjs`)

Clinics or administrators can inspect commission data integrity at any time without modifying the database by running the read-only health check script from the repository root `[CONFIRMED: scripts/commission-health-check.mjs:1-162]`:

```bash
bun scripts/commission-health-check.mjs
# or with Node.js:
node scripts/commission-health-check.mjs
```

- **Safety Guarantees**: Executes `SELECT` queries only (never writes) and outputs only the database hostname, counts, and numeric IDs (never patient/staff names, emails, or credentials) `[CONFIRMED: scripts/commission-health-check.mjs:15-162]`.
- **7 Checks Reported**:
  1. `duplicatesPerItem`: `invoice_item_id`s with multiple active commission rows (`count`, `invoice_item_ids`, `commission_ids`).
  2. `rowsOnUnpaidOrPartialInvoices`: active commission rows on invoices that are not `'paid'` or whose `SUM(dental_payments.amount)` is less than `invoice.total` (`count`, `commission_ids`, `invoice_ids`).
  3. `labLinesWrongDoctor`: lab order commission rows credited to a doctor other than `dental_lab_orders.doctor_id` (`count`, `commission_ids`).
  4. `amountMismatches`: active commission rows where `commission_amount` differs from `ROUND(base * commission_rate / 100, 2)` by `>= 0.01` (`count`, `commission_ids`).
  5. `approvedStatusRows`: commission rows with legacy/seed `status = 'approved'` (`count`, `commission_ids`).
  6. `paidInvoicesWithoutPayments`: invoices marked `status = 'paid'` that have zero rows or `<= 0` sum in `dental_payments` (`count`, `invoice_ids`).
  7. `inactiveDoctorsWithPendingRows`: deactivated doctors (`is_active = false`) who still have `status = 'pending'` commission rows (`count`, `doctor_ids`, `commission_ids`).

---

## 19. Stage 2b Change Log (2026-10-17)

1. **Step 0 Locked Behavior Suite (`apps/web/src/app/api/commissions/commissions-behavior.test.js`)**: Promoted scenarios `a` through `k` from `scripts/audit/commission-trace/` into a committed Vitest suite using the mock SQL harness `[CONFIRMED: apps/web/src/app/api/commissions/commissions-behavior.test.js:1-368]`.
2. **C1 — Financial Summary Privacy & Voided Commission Exclusion (`apps/web/src/app/api/financial/summary/route.js:31-58`, `apps/web/src/app/reports/page.jsx:28, 64, 262-334`)**:
   - Added `AND status NOT IN ('voided', 'cancelled')` to `dental_doctor_commissions` sum in `GET /api/financial/summary` (`reversed` negative rows still count).
   - Restricted callers who have `view_reports` without `view_financial` to receive **only** `{ totalRevenue, paymentRevenue }`, omitting all 11 payroll, commission, expense, lab, and net profit fields. Updated `/reports?tab=summary` to display `"-"` when those fields are absent and hide the `Manage Payroll` shortcut card.
3. **C2 — Runtime Migration Index Parity & Preflight Guard (`apps/web/src/app/api/utils/migration.js:291-458`, `apps/web/db/migrations/20261015_commission_integrity_and_reversals.sql:15-84`)**:
   - Aligned `migration.js` and `20261015_commission_integrity_and_reversals.sql` so both execute the exact same advisory-locked (`71429403`), version-gated (`20261015_commission_integrity_and_reversals_v1`), idempotent transaction creating `voided_at`, `void_reason`, `reversal_of_id`, and all 4 indexes (`idx_dental_doctor_commissions_doctor_created`, `idx_dental_doctor_commissions_item_status`, `uq_dental_doctor_commissions_reversal_of`, `uq_dental_doctor_commissions_pending_item`).
   - Added `preflightCommissionsHardeningMigration()` to list violating duplicate `'pending'` or `reversal_of_id` row IDs and abort without changes so the application continues working safely if legacy duplicates exist.
4. **C3 — Inactive Doctors in Payroll List (`apps/web/src/app/api/payroll/route.js:25-46, 226-237, 270-287`, `apps/web/src/app/payroll/page.jsx:267-276, 332-339`)**:
   - Updated `GET /api/payroll` to include inactive users (`is_active = false`) who still have unpaid `'pending'` commissions or a `'draft'`/`'approved'` payroll sheet for the period, returning `is_active`, `is_inactive`, and `status_label: "inactive"`, and rendering an `Inactive` badge in `/payroll`.
5. **C4 — Freeze Doctor and Rate per Invoice Line (`apps/web/src/app/api/commissions/sync/route.js:223-281`)**:
   - When non-voided commission rows already exist for an `invoice_item_id`, subsequent payment deltas freeze `doctorId` and `baseRate` to the earliest non-voided row (`ORDER BY created_at ASC, id ASC`), even if that earliest row is already `'paid'`.
6. **C5 — Audit Log on Reopening a Paid Payroll Sheet (`apps/web/src/app/api/payroll/route.js:311, 336-372`)**:
   - Saving an existing `'paid'` payroll sheet with a non-`'paid'` status returns the flipped commission rows (`RETURNING id, commission_amount`) and writes a `"REOPEN_PAID_PAYROLL_SHEET"` audit log entry with `doctor_id`, `month`, `year`, `commissions_flipped_count`, and `commissions_flipped_sum`.
7. **C6 / A1(b) — Seed Script Atomic Invoice+Payment Transactions & Real Sync (`apps/web/scripts/seed-demo.mjs:28-30, 544-605, 709-718, 780-847`, `apps/web/scripts/seed-payroll.mjs:9, 77-89`, `apps/web/scripts/populate-app-data.mjs:3, 160-195, 221-249`)**:
   - Wrapped seeded invoices, invoice items, and payments in atomic `sql.transaction` CTEs, removed manual `'approved'`/`'pending'` commission inserts, and generated commissions solely through `syncCommissionsForInvoices()` for fully paid invoices.
8. **C7 — Read-Only Commission Health Check Script (`scripts/commission-health-check.mjs:1-162`)**:
   - Added `scripts/commission-health-check.mjs` to report counts and IDs across all 7 integrity categories using `SELECT` queries only.
9. **C9 / A2 — Payment Commission Sync Warning (`apps/web/src/app/api/financial/payments/route.js:211-247`, `apps/web/src/app/financial/page.jsx:63, 330-351, 634-649`, `apps/web/src/locales/en.json:1419`, `apps/web/src/locales/ar.json:1419`)**:
   - When `syncCommissionsForInvoices()` throws after payment recording, `POST /api/financial/payments` logs the error and returns `commission_sync_warning: true`, and `financial/page.jsx` displays a localized, non-blocking warning notice.

