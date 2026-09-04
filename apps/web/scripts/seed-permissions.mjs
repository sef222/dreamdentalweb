import sql from "../src/app/api/utils/sql.js";

// All permissions used in the system, organized by category
const permissions = [
  // Patients
  { key: "view_patients",        name: "View Patients",          category: "Patients",       description: "View patient records and profiles" },
  { key: "edit_patients",        name: "Edit Patients",          category: "Patients",       description: "Create and edit patient records" },

  // Appointments
  { key: "view_appointments",    name: "View Appointments",      category: "Appointments",   description: "View the appointments calendar" },
  { key: "edit_appointments",    name: "Edit Appointments",      category: "Appointments",   description: "Create, edit and cancel appointments" },

  // Treatment Plans
  { key: "view_treatment_plans", name: "View Treatment Plans",   category: "Clinical",       description: "View patient treatment plans" },
  { key: "edit_treatment_plans", name: "Edit Treatment Plans",   category: "Clinical",       description: "Create and modify treatment plans" },
  { key: "dental_charting",      name: "Dental Charting",        category: "Clinical",       description: "Access the dental charting tool" },

  // Procedures
  { key: "view_procedures",      name: "View Procedures",        category: "Clinical",       description: "View procedure templates and catalog" },
  { key: "edit_procedures",      name: "Edit Procedures",        category: "Clinical",       description: "Create and modify procedure templates" },

  // Inventory
  { key: "view_inventory",       name: "View Inventory",         category: "Inventory",      description: "View inventory items and stock levels" },
  { key: "edit_inventory",       name: "Edit Inventory",         category: "Inventory",      description: "Add and edit inventory items" },

  // Reports & Admin
  { key: "view_reports",         name: "View Reports",           category: "Administration", description: "Access financial and clinical reports" },
  { key: "view_audit_logs",      name: "View Audit Logs",        category: "Administration", description: "View system audit trail" },
  { key: "settings_access",      name: "Settings Access",        category: "Administration", description: "Access and modify clinic settings" },
  { key: "user_management",      name: "User Management",        category: "Administration", description: "Manage users, roles, and permissions" },
];

// Role permission mapping
const rolePermissions = {
  "Administrator": permissions.map((p) => p.key),
  "Dentist": [
    "view_patients", "edit_patients",
    "view_appointments", "edit_appointments",
    "view_treatment_plans", "edit_treatment_plans",
    "dental_charting",
    "view_procedures",
    "view_inventory",
    "view_reports",
  ],
  "Receptionist": [
    "view_patients", "edit_patients",
    "view_appointments", "edit_appointments",
    "view_treatment_plans",
    "view_inventory",
    "view_reports",
  ],
  "Assistant": [
    "view_patients",
    "view_appointments",
    "view_treatment_plans",
    "dental_charting",
    "view_procedures",
    "view_inventory",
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
