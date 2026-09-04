# Database Schema & Persistence Architecture

Dream Dental relies on PostgreSQL (version 15 or higher) as its primary relational database. The schema is optimized for electronic dental health records, high-frequency appointment lookups, tooth-level clinical charting, itemized procedure billing, and audit tracking.

---

## 1. Connection Architecture & Driver Model

### Database Client (`apps/web/src/app/api/utils/sql.js`)
- **Library**: `@neondatabase/serverless` using the WebSocket driver (`ws` in Node/Bun).
- **Configuration Priority**:
  1. `apps/web/data/database.json` (`databaseUrl` property).
  2. `process.env.DATABASE_URL` environment variable.
- **Client Cache**: Single cached instance returned by `getClient()`; recreated automatically if the configured URL changes via the Settings API (`POST /api/settings/database`).
- **Connection Security**: URL strings logged or passed to the frontend are masked via `maskDatabaseUrl()` (password replaced with `********`).

### Schema Initialization & Migrations
- **Initialization Script**: `apps/web/scripts/init-db.mjs` reads `apps/web/db/schema.sql` and executes it sequentially using the Neon driver.
- **Engine Migration Script**: `apps/web/migrate_engine.js` idempotently adds columns for grace periods, attendance reviews, commissions, schedules, and payroll sheets.
- **Family Migration Script**: `apps/web/migrate_family.js` adds `dental_families` and family references on `dental_patients`.

---

## 2. Entity Relationship Overview

```mermaid
erDiagram
    dental_roles ||--o{ dental_users : "assigned to"
    dental_roles ||--o{ dental_role_permissions : "has"
    dental_permissions ||--o{ dental_role_permissions : "in"
    dental_users ||--o{ dental_sessions : "creates"
    dental_users ||--o{ dental_attendance_logs : "logs"
    dental_users ||--o{ dental_doctor_schedules : "scheduled"
    dental_users ||--o{ dental_payroll_sheets : "receives"

    dental_families ||--o{ dental_patients : "groups"
    dental_patients ||--o{ dental_patient_phones : "has"
    dental_patients ||--o{ dental_patient_addresses : "has"
    dental_patients ||--|| dental_medical_history : "records"
    dental_patients ||--|| dental_dental_history : "records"
    dental_patients ||--o{ dental_emergency_contacts : "contacts"
    dental_patients ||--o{ dental_insurance : "insured by"
    dental_patients ||--o{ dental_patient_xrays : "has xrays"
    dental_patients ||--o{ dental_chart_entries : "has teeth records"
    dental_patients ||--o{ dental_patient_timeline : "logs events"
    dental_patients ||--o{ dental_treatment_plans : "planned for"
    dental_patients ||--o{ dental_appointments : "books"
    dental_patients ||--o{ dental_invoices : "billed"
    dental_patients ||--o{ dental_payments : "pays"

    dental_chairs ||--o{ dental_appointments : "hosts"
    dental_treatment_plans ||--o{ dental_treatment_plan_items : "contains"
    dental_treatment_plans ||--o{ dental_appointments : "linked to"

    dental_procedure_categories ||--o{ dental_procedure_templates : "categorizes"
    dental_procedure_templates ||--o{ dental_procedure_pricing : "tiered prices"
    dental_procedure_templates ||--o{ dental_procedure_template_materials : "requires"
    dental_procedure_bundles ||--o{ dental_procedure_bundle_items : "groups"
    dental_procedure_templates ||--o{ dental_procedure_bundle_items : "part of"

    dental_appointments ||--o{ dental_appointment_procedures : "performs"
    dental_invoices ||--o{ dental_invoice_items : "itemizes"
    dental_invoices ||--o{ dental_payments : "receives"
    dental_invoice_items ||--o{ dental_doctor_commissions : "generates"
    dental_patients ||--o{ dental_lab_orders : "ordered for"
```

---

## 3. Comprehensive Table Inventory (42 Tables)

### Group A: Authentication, Users & Access Control

#### 1. `dental_roles`
Stores system and custom role definitions.
```sql
CREATE TABLE IF NOT EXISTS dental_roles (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_custom BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
- **Seed Data**: `Administrator`, `Dentist`, `Dental Assistant`, `Receptionist`, `Office Manager`.

#### 2. `dental_permissions`
Granular feature permission keys.
```sql
CREATE TABLE IF NOT EXISTS dental_permissions (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
- **Total Keys**: 23 permissions across Categories (`Patients`, `Appointments`, `Clinical`, `Imaging & X-Rays`, `Lab Orders`, `Inventory`, `Financial`, `Reports`, `Administration`).

#### 3. `dental_role_permissions`
Many-to-many junction between roles and permissions.
```sql
CREATE TABLE IF NOT EXISTS dental_role_permissions (
  role_id INTEGER NOT NULL REFERENCES dental_roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES dental_permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
```

#### 4. `dental_users`
Staff and provider user accounts.
```sql
CREATE TABLE IF NOT EXISTS dental_users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  role_id INTEGER REFERENCES dental_roles(id),
  phone TEXT,
  employment_type TEXT NOT NULL DEFAULT 'FULL_TIME',
  hourly_rate NUMERIC(12,2),
  base_salary NUMERIC(10,2) DEFAULT 0,
  commission_rate NUMERIC(5,2) DEFAULT 0,
  commission_mode VARCHAR(20) DEFAULT 'none',
  work_days JSONB DEFAULT '[]'::jsonb,
  visiting_dates JSONB DEFAULT '[]'::jsonb,
  shift_start TEXT DEFAULT '09:00',
  shift_end TEXT DEFAULT '17:00',
  grace_period_minutes INTEGER DEFAULT 15,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 5. `dental_sessions`
Active authentication session tokens.
```sql
CREATE TABLE IF NOT EXISTS dental_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### Group B: Patients, Families & Clinical History

#### 6. `dental_families`
Groups patients into family billing and contact units.
```sql
CREATE TABLE IF NOT EXISTS dental_families (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  primary_contact_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 7. `dental_patients`
Primary patient demographic records.
```sql
CREATE TABLE IF NOT EXISTS dental_patients (
  id SERIAL PRIMARY KEY,
  file_number TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  family_id INTEGER REFERENCES dental_families(id) ON DELETE SET NULL,
  date_of_birth DATE,
  gender TEXT,
  national_id TEXT,
  email TEXT,
  blood_type TEXT,
  occupation TEXT,
  referred_by TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```
- **Sequence Generator**: `CREATE SEQUENCE IF NOT EXISTS dental_patient_file_seq START WITH 1;`
- **File Number Format**: `PAT-0001` (4-digit padded).

#### 8. `dental_patient_phones`
Multiple phone numbers per patient.
```sql
CREATE TABLE IF NOT EXISTS dental_patient_phones (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Mobile',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 9. `dental_patient_addresses`
Physical address records per patient.
```sql
CREATE TABLE IF NOT EXISTS dental_patient_addresses (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Saudi Arabia',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 10. `dental_medical_history`
Patient medical background, systemic diseases, and allergies.
```sql
CREATE TABLE IF NOT EXISTS dental_medical_history (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL UNIQUE REFERENCES dental_patients(id) ON DELETE CASCADE,
  allergies TEXT[] NOT NULL DEFAULT '{}',
  chronic_diseases TEXT[] NOT NULL DEFAULT '{}',
  medications TEXT[] NOT NULL DEFAULT '{}',
  previous_surgeries TEXT[] NOT NULL DEFAULT '{}',
  family_history TEXT NOT NULL DEFAULT '',
  smoking BOOLEAN NOT NULL DEFAULT false,
  alcohol BOOLEAN NOT NULL DEFAULT false,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 11. `dental_dental_history`
Previous dental visits, brushing habits, and prior dentist details.
```sql
CREATE TABLE IF NOT EXISTS dental_dental_history (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL UNIQUE REFERENCES dental_patients(id) ON DELETE CASCADE,
  previous_dentist TEXT,
  last_visit DATE,
  brushing_frequency TEXT,
  flossing_frequency TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 12. `dental_emergency_contacts`
Emergency contacts for patients.
```sql
CREATE TABLE IF NOT EXISTS dental_emergency_contacts (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 13. `dental_insurance`
Insurance provider policy records.
```sql
CREATE TABLE IF NOT EXISTS dental_insurance (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  provider TEXT,
  policy_number TEXT,
  group_number TEXT,
  coverage_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 14. `dental_patient_xrays`
Radiographs and scan metadata.
```sql
CREATE TABLE IF NOT EXISTS dental_patient_xrays (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  relative_path TEXT NOT NULL,
  xray_type TEXT NOT NULL,
  date_taken DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 15. `dental_patient_timeline`
Clinical event timeline for patient profiles.
```sql
CREATE TABLE IF NOT EXISTS dental_patient_timeline (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  event_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  performed_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### Group C: Scheduling, Clinical Charting & Treatment Planning

#### 16. `dental_chairs`
Clinic dental operatories and chairs.
```sql
CREATE TABLE IF NOT EXISTS dental_chairs (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  room TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 17. `dental_appointments`
Patient appointment bookings and chair assignments.
```sql
CREATE TABLE IF NOT EXISTS dental_appointments (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  dentist_id INTEGER REFERENCES dental_users(id),
  chair_id INTEGER REFERENCES dental_chairs(id),
  treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  treatment_type TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  is_invoiced BOOLEAN NOT NULL DEFAULT false,
  created_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 18. `dental_chart_entries`
Tooth-level and surface-level condition records (FDI tooth numbers 11–85).
```sql
CREATE TABLE IF NOT EXISTS dental_chart_entries (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  tooth_number TEXT NOT NULL,
  surface TEXT,
  condition TEXT NOT NULL,
  treatment TEXT,
  notes TEXT,
  recorded_by INTEGER REFERENCES dental_users(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 19. `dental_treatment_plans`
Multi-procedure proposed treatment plans.
```sql
CREATE TABLE IF NOT EXISTS dental_treatment_plans (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  dentist_id INTEGER REFERENCES dental_users(id),
  title TEXT NOT NULL,
  description TEXT,
  estimated_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  notes TEXT,
  approved_by INTEGER REFERENCES dental_users(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 20. `dental_treatment_plan_items`
Individual procedures within a treatment plan.
```sql
CREATE TABLE IF NOT EXISTS dental_treatment_plan_items (
  id SERIAL PRIMARY KEY,
  plan_id INTEGER NOT NULL REFERENCES dental_treatment_plans(id) ON DELETE CASCADE,
  template_id INTEGER,
  procedure_name TEXT NOT NULL,
  source_bundle_id INTEGER,
  source_bundle_name TEXT,
  bundle_instance_id TEXT,
  bundle_sort_order INTEGER,
  original_unit_price NUMERIC(12,2),
  discounted_unit_price NUMERIC(12,2),
  bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bundle_discount_type TEXT,
  manual_price_override BOOLEAN NOT NULL DEFAULT false,
  pricing_rule_id TEXT,
  pricing_rule_name TEXT,
  tooth_numbers TEXT[] NOT NULL DEFAULT '{}',
  cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_invoiced BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### Group D: Procedures, Bundles, Pricing & Recalls

#### 21. `dental_procedure_categories`
Procedure classification taxonomy (Restoration, Endodontics, Surgery, etc.).
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  name_ar TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 22. `dental_procedure_templates`
Standard procedure templates with default costs and durations.
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_templates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  name_ar TEXT,
  category_id INTEGER REFERENCES dental_procedure_categories(id),
  default_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  estimated_duration_minutes INTEGER NOT NULL DEFAULT 30,
  description TEXT,
  emoji TEXT,
  color_tag TEXT,
  tooth_selection_support TEXT NOT NULL DEFAULT 'none',
  is_active BOOLEAN NOT NULL DEFAULT true,
  recall_interval_days INTEGER,
  recall_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 23. `dental_procedure_template_materials`
Inventory materials depleted during procedure execution.
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_template_materials (
  id SERIAL PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  inventory_item_id INTEGER NOT NULL REFERENCES dental_inventory_items(id) ON DELETE CASCADE,
  quantity_used NUMERIC(12,2) NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 24. `dental_procedure_bundles`
Package deals grouping multiple procedure templates.
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_bundles (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  name_ar TEXT,
  emoji TEXT,
  description TEXT,
  discount_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ignore_order BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 25. `dental_procedure_bundle_items`
Junction mapping procedures inside bundles.
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_bundle_items (
  id SERIAL PRIMARY KEY,
  bundle_id INTEGER NOT NULL REFERENCES dental_procedure_bundles(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
  is_required BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 26. `dental_appointment_procedures`
Executed procedures attached to an appointment.
```sql
CREATE TABLE IF NOT EXISTS dental_appointment_procedures (
  id SERIAL PRIMARY KEY,
  appointment_id INTEGER NOT NULL REFERENCES dental_appointments(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  source_bundle_id INTEGER REFERENCES dental_procedure_bundles(id) ON DELETE SET NULL,
  source_bundle_name TEXT,
  bundle_instance_id TEXT,
  bundle_sort_order INTEGER,
  original_unit_price NUMERIC(12,2),
  discounted_unit_price NUMERIC(12,2),
  bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bundle_discount_type TEXT,
  manual_price_override BOOLEAN NOT NULL DEFAULT false,
  pricing_rule_id TEXT,
  pricing_rule_name TEXT,
  tooth_numbers TEXT[] NOT NULL DEFAULT '{}',
  cost_override NUMERIC(12,2),
  status TEXT NOT NULL DEFAULT 'pending',
  is_invoiced BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 27. `dental_procedure_pricing`
Tiered / custom pricing rules per procedure.
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_pricing (
  id SERIAL PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  pricing_type TEXT NOT NULL,
  price NUMERIC(12,2) NOT NULL DEFAULT 0,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 28. `dental_procedure_recalls`
Automated patient recall appointments (e.g. 6-month cleaning).
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_recalls (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  procedure_template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  appointment_id INTEGER REFERENCES dental_appointments(id) ON DELETE CASCADE,
  recall_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### Group E: Financials, Billing & Payments

#### 29. `dental_invoices`
Patient invoices and billing headers.
```sql
CREATE TABLE IF NOT EXISTS dental_invoices (
  id SERIAL PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id),
  appointment_id INTEGER REFERENCES dental_appointments(id),
  treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id),
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount_type TEXT NOT NULL DEFAULT 'fixed',
  pricing_rule_id TEXT,
  pricing_rule_name TEXT,
  bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bundle_discount_type TEXT,
  tax_rate NUMERIC(6,2) NOT NULL DEFAULT 15,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  due_date DATE,
  commissions_processed BOOLEAN DEFAULT false,
  notes TEXT,
  created_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 30. `dental_invoice_items`
Individual line items on an invoice.
```sql
CREATE TABLE IF NOT EXISTS dental_invoice_items (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES dental_invoices(id) ON DELETE CASCADE,
  source_type TEXT,
  source_id INTEGER,
  appointment_id INTEGER REFERENCES dental_appointments(id) ON DELETE SET NULL,
  treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  original_unit_price NUMERIC(12,2),
  discounted_unit_price NUMERIC(12,2),
  manual_price_override BOOLEAN NOT NULL DEFAULT false,
  pricing_rule_id TEXT,
  pricing_rule_name TEXT,
  source_bundle_id INTEGER,
  source_bundle_name TEXT,
  bundle_instance_id TEXT,
  bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  bundle_discount_type TEXT,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 31. `dental_payments`
Payment transactions applied to invoices or patient credit.
```sql
CREATE TABLE IF NOT EXISTS dental_payments (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER REFERENCES dental_invoices(id) ON DELETE SET NULL,
  patient_id INTEGER REFERENCES dental_patients(id),
  amount NUMERIC(12,2) NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash',
  reference_number TEXT,
  notes TEXT,
  received_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### Group F: Inventory, Lab Orders, Payroll & Settings

#### 32. `dental_inventory_categories`
Classification for clinical supplies.
```sql
CREATE TABLE IF NOT EXISTS dental_inventory_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 33. `dental_inventory_items`
Stock levels, selling price, unit cost, and reorder thresholds.
```sql
CREATE TABLE IF NOT EXISTS dental_inventory_items (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sku TEXT,
  category_id INTEGER REFERENCES dental_inventory_categories(id),
  description TEXT,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'unit',
  min_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  max_quantity NUMERIC(12,2),
  unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  expiry_date DATE,
  location TEXT,
  cabinet_label TEXT,
  supplier_name TEXT,
  supplier_contact TEXT,
  barcode TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 34. `dental_inventory_transactions`
Audit trail of stock movements (additions, deductions, procedure use).
```sql
CREATE TABLE IF NOT EXISTS dental_inventory_transactions (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES dental_inventory_items(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL,
  quantity_before NUMERIC(12,2) NOT NULL,
  quantity_after NUMERIC(12,2) NOT NULL,
  notes TEXT,
  performed_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 35. `dental_attendance_logs`
Staff clock-in/out logs with late and overtime calculations.
```sql
CREATE TABLE IF NOT EXISTS dental_attendance_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  clock_in_time TIMESTAMPTZ NOT NULL,
  clock_out_time TIMESTAMPTZ,
  session_type TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  is_late BOOLEAN DEFAULT false,
  overtime_minutes INTEGER DEFAULT 0,
  overridden_by INTEGER REFERENCES dental_users(id) ON DELETE SET NULL,
  override_reason TEXT,
  needs_manager_review BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 36. `dental_doctor_schedules`
Doctor working shifts and operatory assignments by date.
```sql
CREATE TABLE IF NOT EXISTS dental_doctor_schedules (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  shift_start TEXT NOT NULL DEFAULT '09:00',
  shift_end TEXT NOT NULL DEFAULT '17:00',
  room_id INTEGER REFERENCES dental_chairs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 37. `dental_procedure_commissions`
Doctor-specific commission rates overrides per procedure template.
```sql
CREATE TABLE IF NOT EXISTS dental_procedure_commissions (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doctor_id, template_id)
);
```

#### 38. `dental_payroll_sheets`
Monthly calculated payroll sheets per employee.
```sql
CREATE TABLE IF NOT EXISTS dental_payroll_sheets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  month INTEGER NOT NULL,
  year INTEGER NOT NULL,
  base_salary NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_hours NUMERIC(12,2) NOT NULL DEFAULT 0,
  late_deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
  overtime_bonus NUMERIC(12,2) NOT NULL DEFAULT 0,
  net_payout NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, month, year)
);
```

#### 39. `dental_doctor_commissions`
Earned commissions linked to paid invoice items.
```sql
CREATE TABLE IF NOT EXISTS dental_doctor_commissions (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  invoice_item_id INTEGER NOT NULL REFERENCES dental_invoice_items(id) ON DELETE CASCADE,
  commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 40. `dental_lab_orders`
External laboratory orders for crowns, bridges, and prosthetics.
```sql
CREATE TABLE IF NOT EXISTS dental_lab_orders (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  doctor_id INTEGER REFERENCES dental_users(id) ON DELETE SET NULL,
  lab_name TEXT NOT NULL,
  item_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  patient_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  appointment_id INTEGER REFERENCES dental_appointments(id) ON DELETE SET NULL,
  invoice_id INTEGER REFERENCES dental_invoices(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### 41. `dental_clinic_settings`
Key-value store for clinic name, currency, tax rates, and working hours.
```sql
CREATE TABLE IF NOT EXISTS dental_clinic_settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### 42. `dental_audit_logs`
System-wide immutable audit trail.
```sql
CREATE TABLE IF NOT EXISTS dental_audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES dental_users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  old_data JSONB,
  new_data JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 4. Performance Indexes

The schema implements comprehensive composite B-Tree indexes for high-concurrency clinic queries:
- `idx_dental_patients_active_updated`: `(is_active, updated_at DESC)`
- `idx_dental_patients_name`: `(last_name, first_name)`
- `idx_dental_appointments_dentist_sched`: `(dentist_id, scheduled_at)`
- `idx_dental_appointments_patient_sched`: `(patient_id, scheduled_at)`
- `idx_dental_appointments_status_sched`: `(status, scheduled_at)`
- `idx_dental_invoices_patient_status`: `(patient_id, status)`
- `idx_dental_payments_patient_created`: `(patient_id, created_at DESC)`
- `idx_dental_chart_entries_tooth`: `(patient_id, tooth_number)`
- `idx_dental_attendance_logs_user_date`: `(user_id, date)`
- `idx_dental_audit_logs_entity_lookup`: `(entity_type, entity_id, created_at DESC)`
