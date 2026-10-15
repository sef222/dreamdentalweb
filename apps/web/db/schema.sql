CREATE TABLE IF NOT EXISTS dental_roles (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_custom BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dental_permissions (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dental_permissions ADD COLUMN IF NOT EXISTS description TEXT;

CREATE TABLE IF NOT EXISTS dental_role_permissions (
  role_id INTEGER NOT NULL REFERENCES dental_roles(id) ON DELETE CASCADE,
  permission_id INTEGER NOT NULL REFERENCES dental_permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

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
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dental_users 
  ADD COLUMN IF NOT EXISTS employment_type TEXT NOT NULL DEFAULT 'FULL_TIME',
  ADD COLUMN IF NOT EXISTS hourly_rate NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS work_days JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS visiting_dates JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS shift_start TEXT DEFAULT '09:00',
  ADD COLUMN IF NOT EXISTS shift_end TEXT DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS grace_period_minutes INTEGER DEFAULT 15,
  ADD COLUMN IF NOT EXISTS commission_rate NUMERIC(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS commission_mode VARCHAR(20) DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS base_salary NUMERIC(10, 2) DEFAULT 0;

CREATE TABLE IF NOT EXISTS dental_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE SEQUENCE IF NOT EXISTS dental_patient_file_seq START WITH 1;

CREATE TABLE IF NOT EXISTS dental_patients (
  id SERIAL PRIMARY KEY,
  file_number TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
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

CREATE TABLE IF NOT EXISTS dental_patient_phones (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Mobile',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dental_patient_addresses (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  address TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT 'Saudi Arabia',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS dental_emergency_contacts (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS dental_chairs (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  room TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DELETE FROM dental_chairs a
USING dental_chairs b
WHERE a.name = b.name AND a.id > b.id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_dental_chairs_name_unique ON dental_chairs (name);

CREATE TABLE IF NOT EXISTS dental_appointments (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  dentist_id INTEGER REFERENCES dental_users(id),
  chair_id INTEGER REFERENCES dental_chairs(id),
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

ALTER TABLE dental_appointments
  ADD COLUMN IF NOT EXISTS is_invoiced BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS inventory_deducted BOOLEAN NOT NULL DEFAULT false;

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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_dental_treatment_plans_id_patient UNIQUE (id, patient_id)
);

ALTER TABLE dental_appointments
  ADD COLUMN IF NOT EXISTS treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id) ON DELETE SET NULL;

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_dental_treatment_plan_items_id_plan UNIQUE (id, plan_id)
);

ALTER TABLE dental_treatment_plan_items
  ADD COLUMN IF NOT EXISTS is_invoiced BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS template_id INTEGER,
  ADD COLUMN IF NOT EXISTS source_bundle_id INTEGER,
  ADD COLUMN IF NOT EXISTS source_bundle_name TEXT,
  ADD COLUMN IF NOT EXISTS bundle_instance_id TEXT,
  ADD COLUMN IF NOT EXISTS bundle_sort_order INTEGER,
  ADD COLUMN IF NOT EXISTS original_unit_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS discounted_unit_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT,
  ADD COLUMN IF NOT EXISTS manual_price_override BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
  ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'planned';

ALTER TABLE dental_treatment_plans
  ADD COLUMN IF NOT EXISTS discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS total_cost NUMERIC(12,2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS dental_treatment_plan_history (
  id SERIAL PRIMARY KEY,
  plan_id INTEGER NOT NULL REFERENCES dental_treatment_plans(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES dental_users(id),
  user_name TEXT,
  change_type TEXT NOT NULL,
  description TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_history_plan_id
  ON dental_treatment_plan_history (plan_id);

CREATE TABLE IF NOT EXISTS dental_invoices (
  id SERIAL PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id),
  appointment_id INTEGER REFERENCES dental_appointments(id),
  treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id) ON DELETE SET NULL,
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
  notes TEXT,
  created_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dental_invoices
  ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
  ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
  ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT,
  ADD COLUMN IF NOT EXISTS commissions_processed BOOLEAN DEFAULT false;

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

ALTER TABLE dental_invoice_items
  ADD COLUMN IF NOT EXISTS source_type TEXT,
  ADD COLUMN IF NOT EXISTS source_id INTEGER,
  ADD COLUMN IF NOT EXISTS appointment_id INTEGER REFERENCES dental_appointments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS treatment_plan_id INTEGER REFERENCES dental_treatment_plans(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS original_unit_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS discounted_unit_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS manual_price_override BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
  ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT,
  ADD COLUMN IF NOT EXISTS source_bundle_id INTEGER,
  ADD COLUMN IF NOT EXISTS source_bundle_name TEXT,
  ADD COLUMN IF NOT EXISTS bundle_instance_id TEXT,
  ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT;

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

ALTER TABLE dental_payments ALTER COLUMN invoice_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS dental_inventory_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

ALTER TABLE dental_inventory_items
  ADD COLUMN IF NOT EXISTS current_stock NUMERIC(12,2);

CREATE TABLE IF NOT EXISTS dental_inventory_movements (
  id SERIAL PRIMARY KEY,
  appointment_id INTEGER NOT NULL REFERENCES dental_appointments(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES dental_inventory_items(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL,
  quantity NUMERIC(12,2) NOT NULL,
  reason TEXT,
  reconciliation_key TEXT UNIQUE,
  performed_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dental_clinic_settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'general',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS dental_procedure_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  name_ar TEXT,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS dental_procedure_template_materials (
  id SERIAL PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  inventory_item_id INTEGER NOT NULL REFERENCES dental_inventory_items(id) ON DELETE CASCADE,
  quantity_used NUMERIC(12,2) NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

ALTER TABLE dental_procedure_bundles
  ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'percent',
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ignore_order BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS dental_procedure_bundle_items (
  id SERIAL PRIMARY KEY,
  bundle_id INTEGER NOT NULL REFERENCES dental_procedure_bundles(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
  is_required BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dental_procedure_bundle_items
  ADD COLUMN IF NOT EXISTS quantity NUMERIC(12,2) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_required BOOLEAN NOT NULL DEFAULT true;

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

ALTER TABLE dental_appointment_procedures
  ADD COLUMN IF NOT EXISTS is_invoiced BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS source_bundle_id INTEGER REFERENCES dental_procedure_bundles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_bundle_name TEXT,
  ADD COLUMN IF NOT EXISTS bundle_instance_id TEXT,
  ADD COLUMN IF NOT EXISTS bundle_sort_order INTEGER,
  ADD COLUMN IF NOT EXISTS original_unit_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS discounted_unit_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS bundle_discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bundle_discount_type TEXT,
  ADD COLUMN IF NOT EXISTS manual_price_override BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pricing_rule_id TEXT,
  ADD COLUMN IF NOT EXISTS pricing_rule_name TEXT;

CREATE TABLE IF NOT EXISTS dental_procedure_pricing (
  id SERIAL PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  pricing_type TEXT NOT NULL,
  price NUMERIC(12,2) NOT NULL DEFAULT 0,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE INDEX IF NOT EXISTS idx_dental_patients_name ON dental_patients (last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_scheduled_at ON dental_appointments (scheduled_at);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_source ON dental_invoice_items (source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_bundle_instance ON dental_appointment_procedures (bundle_instance_id);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_bundle_instance ON dental_treatment_plan_items (bundle_instance_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_bundle_instance ON dental_invoice_items (invoice_id, bundle_instance_id);
CREATE INDEX IF NOT EXISTS idx_dental_sessions_token ON dental_sessions (token);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_created_at ON dental_audit_logs (created_at);

INSERT INTO dental_roles (name, description, is_custom) VALUES
  ('Administrator', 'Full access to all clinic features', false),
  ('Dentist', 'Clinical access for dentists', false),
  ('Dental Assistant', 'Clinical support access for assistants', false),
  ('Receptionist', 'Front desk and scheduling access', false),
  ('Office Manager', 'Operational access without clinical chart editing', false)
ON CONFLICT (name) DO NOTHING;

INSERT INTO dental_permissions (key, name, description, category) VALUES
  ('view_patients', 'View patients', 'Open patient profiles and patient lists', 'Patients'),
  ('edit_patients', 'Edit patients', 'Create and update patient records', 'Patients'),
  ('delete_patients', 'Delete patients', 'Deactivate patient records', 'Patients'),
  ('view_appointments', 'View appointments', 'Open appointment schedules', 'Appointments'),
  ('edit_appointments', 'Edit appointments', 'Create and update appointments', 'Appointments'),
  ('delete_appointments', 'Delete appointments', 'Delete appointments', 'Appointments'),
  ('dental_charting', 'Dental charting', 'Add and remove dental chart entries', 'Clinical'),
  ('xray_viewer', 'View X-rays', 'Open and inspect dental radiographs and scans', 'Imaging & X-Rays'),
  ('edit_xrays', 'Upload & Manage X-rays', 'Upload, annotate, and manage patient radiographs', 'Imaging & X-Rays'),
  ('view_labs', 'View Lab Orders', 'Open and track laboratory orders and dental work', 'Lab Orders'),
  ('edit_labs', 'Manage Lab Orders', 'Create, update, and receive dental laboratory orders', 'Lab Orders'),
  ('view_treatment_plans', 'View treatment plans', 'Open treatment plans', 'Clinical'),
  ('edit_treatment_plans', 'Edit treatment plans', 'Create and approve treatment plans', 'Clinical'),
  ('view_inventory', 'View inventory', 'Open inventory lists and stock levels', 'Inventory'),
  ('edit_inventory', 'Edit inventory', 'Create, update, and adjust inventory', 'Inventory'),
  ('view_financial', 'View financial', 'Open invoices and payments', 'Financial'),
  ('edit_financial', 'Edit financial', 'Create invoices and record payments', 'Financial'),
  ('view_reports', 'View reports', 'Open reporting dashboards', 'Reports'),
  ('view_procedures', 'View procedures', 'Open procedures and templates', 'Clinical'),
  ('edit_procedures', 'Edit procedures', 'Create and edit procedure templates and bundles', 'Clinical'),
  ('view_audit_logs', 'View audit logs', 'Open system activity logs', 'Administration'),
  ('settings_access', 'Clinic settings', 'Change clinic settings and chairs', 'Administration'),
  ('user_management', 'User management', 'Create users, roles, and permissions', 'Administration')
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category;

INSERT INTO dental_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM dental_roles r CROSS JOIN dental_permissions p
WHERE r.name = 'Administrator'
ON CONFLICT DO NOTHING;

INSERT INTO dental_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM dental_roles r JOIN dental_permissions p ON p.key IN (
  'view_patients', 'edit_patients',
  'view_appointments', 'edit_appointments',
  'dental_charting', 'xray_viewer', 'edit_xrays', 'view_labs', 'edit_labs',
  'view_treatment_plans', 'edit_treatment_plans',
  'view_procedures', 'edit_procedures',
  'view_inventory', 'view_reports'
)
WHERE r.name = 'Dentist'
ON CONFLICT DO NOTHING;

INSERT INTO dental_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM dental_roles r JOIN dental_permissions p ON p.key IN (
  'view_patients', 'edit_patients',
  'view_appointments', 'edit_appointments',
  'dental_charting', 'xray_viewer', 'edit_xrays', 'view_labs', 'edit_labs',
  'view_treatment_plans', 'view_procedures',
  'view_inventory'
)
WHERE r.name = 'Dental Assistant'
ON CONFLICT DO NOTHING;

INSERT INTO dental_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM dental_roles r JOIN dental_permissions p ON p.key IN (
  'view_patients', 'edit_patients',
  'view_appointments', 'edit_appointments',
  'view_labs',
  'view_financial', 'edit_financial',
  'view_inventory'
)
WHERE r.name = 'Receptionist'
ON CONFLICT DO NOTHING;

INSERT INTO dental_role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM dental_roles r JOIN dental_permissions p ON p.key IN (
  'view_patients', 'edit_patients',
  'view_appointments', 'edit_appointments',
  'xray_viewer', 'view_labs', 'edit_labs',
  'view_inventory', 'edit_inventory',
  'view_financial', 'edit_financial',
  'view_reports', 'settings_access'
)
WHERE r.name = 'Office Manager'
ON CONFLICT DO NOTHING;

INSERT INTO dental_inventory_categories (name, description) VALUES
  ('Consumables', 'Single-use supplies and daily consumables'),
  ('Materials', 'Clinical materials and compounds'),
  ('Instruments', 'Reusable dental instruments'),
  ('Medication', 'Medication and anesthetics')
ON CONFLICT (name) DO NOTHING;

INSERT INTO dental_chairs (name, room) VALUES
  ('Chair 1', 'Room 1'),
  ('Chair 2', 'Room 2')
ON CONFLICT (name) DO NOTHING;

INSERT INTO dental_clinic_settings (key, value, category) VALUES
  ('clinic_name', 'Dental Clinic', 'general'),
  ('currency', 'SAR', 'financial'),
  ('default_tax_rate', '15', 'financial'),
  ('appointment_duration_minutes', '30', 'appointments')
ON CONFLICT (key) DO NOTHING;

INSERT INTO dental_procedure_categories (name, name_ar, description) VALUES
  ('Restoration', 'ترميم', 'Fillings, crowns, bridges'),
  ('Endodontics', 'علاج العصب', 'Root canals'),
  ('Surgery', 'جراحة', 'Extractions, implants'),
  ('Orthodontics', 'تقويم', 'Braces, aligners'),
  ('Cleaning', 'تنظيف', 'Scaling, polishing'),
  ('Cosmetic', 'تجميل', 'Whitening, veneers'),
  ('Diagnosis', 'تشخيص', 'X-rays, exams'),
  ('Preventive', 'وقاية', 'Fluoride, sealants')
ON CONFLICT (name) DO NOTHING;
CREATE TABLE IF NOT EXISTS dental_families (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    primary_contact_id INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dental_patients
ADD COLUMN IF NOT EXISTS family_id INTEGER
REFERENCES dental_families(id)
ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_primary_contact'
      AND conrelid = 'dental_families'::regclass
  ) THEN
    ALTER TABLE dental_families
      ADD CONSTRAINT fk_primary_contact
      FOREIGN KEY (primary_contact_id)
      REFERENCES dental_patients(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS dental_patient_xrays (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  relative_path TEXT NOT NULL,
  xray_type TEXT NOT NULL,
  date_taken DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE INDEX IF NOT EXISTS idx_dental_attendance_logs_user_date ON dental_attendance_logs (user_id, date);
CREATE INDEX IF NOT EXISTS idx_dental_attendance_logs_status ON dental_attendance_logs (status);

CREATE TABLE IF NOT EXISTS dental_doctor_schedules (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  shift_start TEXT NOT NULL DEFAULT '09:00',
  shift_end TEXT NOT NULL DEFAULT '17:00',
  room_id INTEGER REFERENCES dental_chairs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dental_procedure_commissions (
  id SERIAL PRIMARY KEY,
  doctor_id INTEGER NOT NULL REFERENCES dental_users(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES dental_procedure_templates(id) ON DELETE CASCADE,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doctor_id, template_id)
);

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dental_doctor_commissions
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS void_reason TEXT,
  ADD COLUMN IF NOT EXISTS reversal_of_id INTEGER REFERENCES dental_doctor_commissions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_doctor_created
  ON dental_doctor_commissions (doctor_id, created_at);

CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_item_status
  ON dental_doctor_commissions (invoice_item_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS uq_dental_doctor_commissions_reversal_of
  ON dental_doctor_commissions (reversal_of_id)
  WHERE reversal_of_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_dental_doctor_commissions_pending_item
  ON dental_doctor_commissions (invoice_item_id)
  WHERE status = 'pending';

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
  treatment_plan_id INTEGER,
  procedure_id INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT fk_dental_lab_orders_plan_patient
    FOREIGN KEY (treatment_plan_id, patient_id)
    REFERENCES dental_treatment_plans (id, patient_id)
    ON DELETE SET NULL (treatment_plan_id),
  CONSTRAINT fk_dental_lab_orders_proc_plan
    FOREIGN KEY (procedure_id, treatment_plan_id)
    REFERENCES dental_treatment_plan_items (id, plan_id)
    ON DELETE SET NULL (procedure_id)
);

CREATE OR REPLACE FUNCTION trg_fn_dental_lab_order_sync()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.treatment_plan_id IS NULL THEN
    NEW.procedure_id := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_dental_lab_order_sync ON dental_lab_orders;
CREATE TRIGGER trg_dental_lab_order_sync
  BEFORE INSERT OR UPDATE ON dental_lab_orders
  FOR EACH ROW
  EXECUTE FUNCTION trg_fn_dental_lab_order_sync();

-- Composite constraint catalog guards for upgrade idempotence
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_dental_treatment_plans_id_patient'
      AND conrelid = 'dental_treatment_plans'::regclass
  ) THEN
    ALTER TABLE dental_treatment_plans
      ADD CONSTRAINT uq_dental_treatment_plans_id_patient UNIQUE (id, patient_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_dental_treatment_plan_items_id_plan'
      AND conrelid = 'dental_treatment_plan_items'::regclass
  ) THEN
    ALTER TABLE dental_treatment_plan_items
      ADD CONSTRAINT uq_dental_treatment_plan_items_id_plan UNIQUE (id, plan_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_dental_lab_orders_plan_patient'
      AND conrelid = 'dental_lab_orders'::regclass
  ) THEN
    ALTER TABLE dental_lab_orders
      ADD CONSTRAINT fk_dental_lab_orders_plan_patient
      FOREIGN KEY (treatment_plan_id, patient_id)
      REFERENCES dental_treatment_plans (id, patient_id)
      ON DELETE SET NULL (treatment_plan_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fk_dental_lab_orders_proc_plan'
      AND conrelid = 'dental_lab_orders'::regclass
  ) THEN
    ALTER TABLE dental_lab_orders
      ADD CONSTRAINT fk_dental_lab_orders_proc_plan
      FOREIGN KEY (procedure_id, treatment_plan_id)
      REFERENCES dental_treatment_plan_items (id, plan_id)
      ON DELETE SET NULL (procedure_id);
  END IF;
END $$;

-- Comprehensive Index Coverage Across All Tables

-- Roles & Permissions & Users & Sessions
CREATE UNIQUE INDEX IF NOT EXISTS idx_dental_roles_name ON dental_roles (name);
CREATE UNIQUE INDEX IF NOT EXISTS idx_dental_permissions_key ON dental_permissions (key);
CREATE INDEX IF NOT EXISTS idx_dental_permissions_category ON dental_permissions (category);
CREATE INDEX IF NOT EXISTS idx_dental_role_permissions_permission_id ON dental_role_permissions (permission_id);
CREATE INDEX IF NOT EXISTS idx_dental_users_role_id ON dental_users (role_id);
CREATE INDEX IF NOT EXISTS idx_dental_users_is_active ON dental_users (is_active);
CREATE INDEX IF NOT EXISTS idx_dental_users_employment_type ON dental_users (employment_type);
CREATE INDEX IF NOT EXISTS idx_dental_sessions_user_id ON dental_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_dental_sessions_token ON dental_sessions (token);
CREATE INDEX IF NOT EXISTS idx_dental_sessions_expires_at ON dental_sessions (expires_at);

-- Patients & Family & Clinical History
CREATE INDEX IF NOT EXISTS idx_dental_patients_name ON dental_patients (last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_dental_patients_family_id ON dental_patients (family_id);
CREATE INDEX IF NOT EXISTS idx_dental_patients_created_by ON dental_patients (created_by);
CREATE INDEX IF NOT EXISTS idx_dental_patients_national_id ON dental_patients (national_id);
CREATE INDEX IF NOT EXISTS idx_dental_patients_email ON dental_patients (email);
CREATE INDEX IF NOT EXISTS idx_dental_patients_is_active ON dental_patients (is_active);
CREATE INDEX IF NOT EXISTS idx_dental_patient_phones_patient_id ON dental_patient_phones (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_patient_phones_phone ON dental_patient_phones (phone);
CREATE INDEX IF NOT EXISTS idx_dental_patient_addresses_patient_id ON dental_patient_addresses (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_medical_history_patient_id ON dental_medical_history (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_dental_history_patient_id ON dental_dental_history (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_emergency_contacts_patient_id ON dental_emergency_contacts (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_insurance_patient_id ON dental_insurance (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_families_primary_contact ON dental_families (primary_contact_id);
CREATE INDEX IF NOT EXISTS idx_dental_patient_xrays_patient_id ON dental_patient_xrays (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_patient_xrays_date ON dental_patient_xrays (date_taken);

-- Chairs & Appointments & Timeline & Chart Entries
CREATE UNIQUE INDEX IF NOT EXISTS idx_dental_chairs_name_unique ON dental_chairs (name);
CREATE INDEX IF NOT EXISTS idx_dental_chairs_is_active ON dental_chairs (is_active);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_patient_id ON dental_appointments (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_dentist_id ON dental_appointments (dentist_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_chair_id ON dental_appointments (chair_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_scheduled_at ON dental_appointments (scheduled_at);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_status ON dental_appointments (status);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_treatment_plan_id ON dental_appointments (treatment_plan_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_created_by ON dental_appointments (created_by);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_dentist_schedule ON dental_appointments (dentist_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_is_invoiced ON dental_appointments (is_invoiced);
CREATE INDEX IF NOT EXISTS idx_dental_patient_timeline_patient_id ON dental_patient_timeline (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_patient_timeline_performed_by ON dental_patient_timeline (performed_by);
CREATE INDEX IF NOT EXISTS idx_dental_patient_timeline_event_date ON dental_patient_timeline (event_date);
CREATE INDEX IF NOT EXISTS idx_dental_chart_entries_patient_id ON dental_chart_entries (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_chart_entries_recorded_by ON dental_chart_entries (recorded_by);
CREATE INDEX IF NOT EXISTS idx_dental_chart_entries_tooth ON dental_chart_entries (patient_id, tooth_number);

-- Treatment Plans & Items
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plans_patient_id ON dental_treatment_plans (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plans_dentist_id ON dental_treatment_plans (dentist_id);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plans_status ON dental_treatment_plans (status);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plans_approved_by ON dental_treatment_plans (approved_by);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_plan_id ON dental_treatment_plan_items (plan_id);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_template_id ON dental_treatment_plan_items (template_id);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_source_bundle_id ON dental_treatment_plan_items (source_bundle_id);
CREATE INDEX IF NOT EXISTS idx_dental_treatment_plan_items_bundle_instance ON dental_treatment_plan_items (bundle_instance_id);

-- Invoices & Invoice Items & Payments
CREATE INDEX IF NOT EXISTS idx_dental_invoices_patient_id ON dental_invoices (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_appointment_id ON dental_invoices (appointment_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_treatment_plan_id ON dental_invoices (treatment_plan_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_status ON dental_invoices (status);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_created_by ON dental_invoices (created_by);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_created_at ON dental_invoices (created_at);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_due_date ON dental_invoices (due_date);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_invoice_id ON dental_invoice_items (invoice_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_appointment_id ON dental_invoice_items (appointment_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_treatment_plan_id ON dental_invoice_items (treatment_plan_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_source_bundle_id ON dental_invoice_items (source_bundle_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_source ON dental_invoice_items (source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_dental_invoice_items_bundle_instance ON dental_invoice_items (invoice_id, bundle_instance_id);
CREATE INDEX IF NOT EXISTS idx_dental_payments_invoice_id ON dental_payments (invoice_id);
CREATE INDEX IF NOT EXISTS idx_dental_payments_patient_id ON dental_payments (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_payments_received_by ON dental_payments (received_by);
CREATE INDEX IF NOT EXISTS idx_dental_payments_method ON dental_payments (method);
CREATE INDEX IF NOT EXISTS idx_dental_payments_created_at ON dental_payments (created_at);

-- Inventory & Settings & Audit Logs
CREATE INDEX IF NOT EXISTS idx_dental_inventory_items_category_id ON dental_inventory_items (category_id);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_items_sku ON dental_inventory_items (sku);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_items_barcode ON dental_inventory_items (barcode);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_items_is_active ON dental_inventory_items (is_active);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_transactions_item_id ON dental_inventory_transactions (item_id);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_transactions_performed_by ON dental_inventory_transactions (performed_by);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_transactions_created_at ON dental_inventory_transactions (created_at);
CREATE INDEX IF NOT EXISTS idx_dental_inventory_transactions_type ON dental_inventory_transactions (transaction_type);
CREATE INDEX IF NOT EXISTS idx_dental_clinic_settings_category ON dental_clinic_settings (category);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_user_id ON dental_audit_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_created_at ON dental_audit_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_entity ON dental_audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_action ON dental_audit_logs (action);

-- Procedures & Templates & Bundles & Pricing & Recalls
CREATE INDEX IF NOT EXISTS idx_dental_procedure_templates_category_id ON dental_procedure_templates (category_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_templates_is_active ON dental_procedure_templates (is_active);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_template_materials_template_id ON dental_procedure_template_materials (template_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_template_materials_item_id ON dental_procedure_template_materials (inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_bundles_is_active ON dental_procedure_bundles (is_active);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_bundle_items_bundle_id ON dental_procedure_bundle_items (bundle_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_bundle_items_template_id ON dental_procedure_bundle_items (template_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_appointment_id ON dental_appointment_procedures (appointment_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_template_id ON dental_appointment_procedures (template_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_source_bundle_id ON dental_appointment_procedures (source_bundle_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_bundle_instance ON dental_appointment_procedures (bundle_instance_id);
CREATE INDEX IF NOT EXISTS idx_dental_appointment_procedures_status ON dental_appointment_procedures (status);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_pricing_template_id ON dental_procedure_pricing (template_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_pricing_type ON dental_procedure_pricing (template_id, pricing_type);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_recalls_patient_id ON dental_procedure_recalls (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_recalls_template_id ON dental_procedure_recalls (procedure_template_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_recalls_appointment_id ON dental_procedure_recalls (appointment_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_recalls_date_status ON dental_procedure_recalls (recall_date, status);

-- Attendance & Doctor Schedules & Commissions & Payroll & Lab Orders
CREATE INDEX IF NOT EXISTS idx_dental_attendance_logs_user_date ON dental_attendance_logs (user_id, date);
CREATE INDEX IF NOT EXISTS idx_dental_attendance_logs_status ON dental_attendance_logs (status);
CREATE INDEX IF NOT EXISTS idx_dental_attendance_logs_overridden_by ON dental_attendance_logs (overridden_by);
CREATE INDEX IF NOT EXISTS idx_dental_doctor_schedules_lookup ON dental_doctor_schedules (doctor_id, date);
CREATE INDEX IF NOT EXISTS idx_dental_doctor_schedules_room_id ON dental_doctor_schedules (room_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_commissions_doc ON dental_procedure_commissions (doctor_id);
CREATE INDEX IF NOT EXISTS idx_dental_procedure_commissions_tpl ON dental_procedure_commissions (template_id);
CREATE INDEX IF NOT EXISTS idx_dental_payroll_sheets_user ON dental_payroll_sheets (user_id);
CREATE INDEX IF NOT EXISTS idx_dental_payroll_sheets_status ON dental_payroll_sheets (status);
CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_doc ON dental_doctor_commissions (doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_invoice_item ON dental_doctor_commissions (invoice_item_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_patient ON dental_lab_orders (patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_doctor ON dental_lab_orders (doctor_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_appointment ON dental_lab_orders (appointment_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_invoice ON dental_lab_orders (invoice_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_treatment_plan ON dental_lab_orders (treatment_plan_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_procedure ON dental_lab_orders (procedure_id);
CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_status ON dental_lab_orders (status);

-- Composite Performance Indexes for High-Frequency Queries
CREATE INDEX IF NOT EXISTS idx_dental_patients_active_updated ON dental_patients (is_active, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_dental_patients_file_number ON dental_patients (file_number);
CREATE INDEX IF NOT EXISTS idx_dental_patients_name_lookup ON dental_patients (last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_dental_patient_phones_lookup ON dental_patient_phones (patient_id, is_primary, phone);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_patient_sched ON dental_appointments (patient_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_dentist_sched ON dental_appointments (dentist_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_dental_appointments_status_sched ON dental_appointments (status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_dental_invoices_patient_status ON dental_invoices (patient_id, status);
CREATE INDEX IF NOT EXISTS idx_dental_payments_invoice_amount ON dental_payments (invoice_id, amount);
CREATE INDEX IF NOT EXISTS idx_dental_payments_patient_created ON dental_payments (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_user_created ON dental_audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dental_audit_logs_entity_lookup ON dental_audit_logs (entity_type, entity_id, created_at DESC);

-- Dental Chart Normalized Relational Schema
CREATE TABLE IF NOT EXISTS dental_charts (
  id SERIAL PRIMARY KEY,
  patient_id INTEGER NOT NULL UNIQUE REFERENCES dental_patients(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dental_chart_teeth (
  id SERIAL PRIMARY KEY,
  chart_id INTEGER NOT NULL REFERENCES dental_charts(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  tooth_number TEXT NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT dental_chart_teeth_chart_tooth_unique UNIQUE (chart_id, tooth_number)
);

CREATE TABLE IF NOT EXISTS dental_tooth_state_definitions (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'condition',
  color TEXT NOT NULL,
  supports_surfaces BOOLEAN NOT NULL DEFAULT false,
  visual_marker TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dental_tooth_states (
  id SERIAL PRIMARY KEY,
  tooth_id INTEGER NOT NULL REFERENCES dental_chart_teeth(id) ON DELETE CASCADE,
  chart_id INTEGER NOT NULL REFERENCES dental_charts(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  tooth_number TEXT NOT NULL,
  state_type TEXT NOT NULL,
  surfaces TEXT[] NOT NULL DEFAULT '{}',
  severity TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by INTEGER REFERENCES dental_users(id),
  updated_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dental_tooth_states_patient ON dental_tooth_states(patient_id);
CREATE INDEX IF NOT EXISTS idx_dental_tooth_states_chart_tooth ON dental_tooth_states(chart_id, tooth_number);

CREATE TABLE IF NOT EXISTS dental_tooth_state_history (
  id SERIAL PRIMARY KEY,
  state_id INTEGER REFERENCES dental_tooth_states(id) ON DELETE SET NULL,
  tooth_id INTEGER NOT NULL REFERENCES dental_chart_teeth(id) ON DELETE CASCADE,
  chart_id INTEGER NOT NULL REFERENCES dental_charts(id) ON DELETE CASCADE,
  patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
  tooth_number TEXT NOT NULL,
  action TEXT NOT NULL,
  previous_state JSONB,
  new_state JSONB,
  changed_by INTEGER REFERENCES dental_users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  change_reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_dental_tooth_state_history_patient ON dental_tooth_state_history(patient_id);

CREATE TABLE IF NOT EXISTS dental_schema_migrations (
  version VARCHAR(100) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT
);

INSERT INTO dental_schema_migrations (version, description)
VALUES ('20261013_lab_order_plan_link_v3', 'Composite FKs, sync trigger, and index coverage for lab order plan link')
ON CONFLICT (version) DO NOTHING;


