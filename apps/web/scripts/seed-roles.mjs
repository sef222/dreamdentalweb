import sql from "../src/app/api/utils/sql.js";

async function seedRoles() {
  console.log("Seeding basic roles and permissions...");

  const adminRole = await sql`
    INSERT INTO dental_roles (name, description) 
    VALUES ('Administrator', 'Full system access')
    ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description
    RETURNING id
  `;

  await sql`
    INSERT INTO dental_roles (name, description) 
    VALUES 
      ('Dentist', 'Can view and edit patient records, appointments, and treatment plans'),
      ('Receptionist', 'Can manage appointments and basic patient info'),
      ('Assistant', 'Can view patient records and assist with chart entries')
    ON CONFLICT (name) DO NOTHING
  `;

  console.log("Roles seeded. Administrator role ID:", adminRole[0].id);
}

seedRoles().catch(console.error);
