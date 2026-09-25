import sql from "../src/app/api/utils/sql.js";

// All 23 permissions used in the system, organized by category (matching schema.sql)
const permissions = [
  // Patients
  { key: "view_patients",        name: "View patients",           category: "Patients",         description: "Open patient profiles and patient lists" },
  { key: "edit_patients",        name: "Edit patients",           category: "Patients",         description: "Create and update patient records" },
  { key: "delete_patients",      name: "Delete patients",         category: "Patients",         description: "Deactivate patient records" },

  // Appointments
  { key: "view_appointments",    name: "View appointments",       category: "Appointments",     description: "Open appointment schedules" },
  { key: "edit_appointments",    name: "Edit appointments",       category: "Appointments",     description: "Create and update appointments" },
  { key: "delete_appointments",  name: "Delete appointments",     category: "Appointments",     description: "Delete appointments" },

  // Clinical
  { key: "dental_charting",      name: "Dental charting",         category: "Clinical",         description: "Add and remove dental chart entries" },
  { key: "view_treatment_plans", name: "View treatment plans",    category: "Clinical",         description: "Open treatment plans" },
  { key: "edit_treatment_plans", name: "Edit treatment plans",    category: "Clinical",         description: "Create and approve treatment plans" },
  { key: "view_procedures",      name: "View procedures",         category: "Clinical",         description: "Open procedures and templates" },
  { key: "edit_procedures",      name: "Edit procedures",         category: "Clinical",         description: "Create and edit procedure templates and bundles" },

  // Imaging & X-Rays
  { key: "xray_viewer",          name: "View X-rays",             category: "Imaging & X-Rays", description: "Open and inspect dental radiographs and scans" },
  { key: "edit_xrays",           name: "Upload & Manage X-rays",  category: "Imaging & X-Rays", description: "Upload, annotate, and manage patient radiographs" },

  // Lab Orders
  { key: "view_labs",            name: "View Lab Orders",         category: "Lab Orders",       description: "Open and track laboratory orders and dental work" },
  { key: "edit_labs",            name: "Manage Lab Orders",       category: "Lab Orders",       description: "Create, update, and receive dental laboratory orders" },

  // Inventory
  { key: "view_inventory",       name: "View inventory",          category: "Inventory",        description: "Open inventory lists and stock levels" },
  { key: "edit_inventory",       name: "Edit inventory",          category: "Inventory",        description: "Create, update, and adjust inventory" },

  // Financial
  { key: "view_financial",       name: "View financial",          category: "Financial",        description: "Open invoices and payments" },
  { key: "edit_financial",       name: "Edit financial",          category: "Financial",        description: "Create invoices and record payments" },

  // Reports & Administration
  { key: "view_reports",         name: "View reports",            category: "Reports",          description: "Open reporting dashboards" },
  { key: "view_audit_logs",      name: "View audit logs",         category: "Administration",   description: "Open system activity logs" },
  { key: "settings_access",      name: "Clinic settings",         category: "Administration",   description: "Change clinic settings and chairs" },
  { key: "user_management",      name: "User management",         category: "Administration",   description: "Create users, roles, and permissions" },
];

// Role permission mapping (matching schema.sql)
const rolePermissions = {
  "Administrator": permissions.map((p) => p.key),
  "Dentist": [
    "view_patients", "edit_patients",
    "view_appointments", "edit_appointments",
    "dental_charting", "xray_viewer", "edit_xrays", "view_labs", "edit_labs",
    "view_treatment_plans", "edit_treatment_plans",
    "view_procedures", "edit_procedures",
    "view_inventory", "view_reports",
  ],
  "Dental Assistant": [
    "view_patients", "edit_patients",
    "view_appointments", "edit_appointments",
    "dental_charting", "xray_viewer", "edit_xrays", "view_labs", "edit_labs",
    "view_treatment_plans", "view_procedures",
    "view_inventory",
  ],
  "Receptionist": [
    "view_patients", "edit_patients",
    "view_appointments", "edit_appointments",
    "view_labs",
    "view_financial", "edit_financial",
    "view_inventory",
  ],
  "Office Manager": [
    "view_patients", "edit_patients",
    "view_appointments", "edit_appointments",
    "xray_viewer", "view_labs", "edit_labs",
    "view_inventory", "edit_inventory",
    "view_financial", "edit_financial",
    "view_reports", "settings_access",
  ],
};

async function run() {
  console.log("Seeding permissions...");

  // Insert permissions
  for (const p of permissions) {
    await sql`
      INSERT INTO dental_permissions (key, name, category, description)
      VALUES (${p.key}, ${p.name}, ${p.category}, ${p.description})
      ON CONFLICT (key) DO UPDATE SET
        name = EXCLUDED.name,
        category = EXCLUDED.category,
        description = EXCLUDED.description
    `;
    console.log(`  ✓ Permission: ${p.key}`);
  }

  // Now assign permissions to roles
  console.log("\nAssigning permissions to roles...");
  const roles = await sql`SELECT id, name FROM dental_roles WHERE is_custom = false`;

  for (const role of roles) {
    const permKeys = rolePermissions[role.name];
    if (!permKeys) continue;

    // Clear existing
    await sql`DELETE FROM dental_role_permissions WHERE role_id = ${role.id}`;

    for (const key of permKeys) {
      const perm = await sql`SELECT id FROM dental_permissions WHERE key = ${key}`;
      if (perm.length) {
        await sql`
          INSERT INTO dental_role_permissions (role_id, permission_id)
          VALUES (${role.id}, ${perm[0].id})
          ON CONFLICT DO NOTHING
        `;
      }
    }
    console.log(`  ✓ Role ${role.name}: ${permKeys.length} permissions assigned`);
  }

  console.log("\nDone! Verifying...");
  const count = await sql`SELECT COUNT(*) as c FROM dental_permissions`;
  console.log(`  Total permissions in DB: ${count[0].c}`);
  const rpCount = await sql`SELECT COUNT(*) as c FROM dental_role_permissions`;
  console.log(`  Total role-permission mappings: ${rpCount[0].c}`);
}

run().catch(console.error);

