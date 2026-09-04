import sql from "../src/app/api/utils/sql.js";

async function run() {
  console.log("Syncing permissions into database...");
  await sql`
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
  `;

  await sql`
    INSERT INTO dental_role_permissions (role_id, permission_id)
    SELECT r.id, p.id FROM dental_roles r CROSS JOIN dental_permissions p
    WHERE r.name = 'Administrator'
    ON CONFLICT DO NOTHING;
  `;

  await sql`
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
  `;

  await sql`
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
  `;

  await sql`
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
  `;

  await sql`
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
  `;

  console.log("Permissions successfully synchronized in live database!");
}

run().catch(console.error);
