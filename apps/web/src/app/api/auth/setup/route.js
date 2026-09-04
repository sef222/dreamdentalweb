import sql from "../../utils/sql.js";
import bcrypt from "bcryptjs";

export async function POST(request) {
  try {
    // Check if any admin user already exists
    const admins = await sql`
      SELECT u.id FROM dental_users u
      JOIN dental_roles r ON u.role_id = r.id
      WHERE r.name = 'Administrator'
      LIMIT 1
    `;
    if (admins.length > 0) {
      return Response.json(
        { error: "Admin already exists. Use normal login." },
        { status: 400 },
      );
    }

    const { email, password, first_name, last_name } = await request.json();
    if (!email || !password || !first_name || !last_name) {
      return Response.json({ error: "All fields required" }, { status: 400 });
    }
    if (password.length < 8) {
      return Response.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const hash = await bcrypt.hash(password, 10);
    const adminRole =
      await sql`SELECT id FROM dental_roles WHERE name = 'Administrator' LIMIT 1`;
    if (!adminRole.length)
      return Response.json(
        { error: "Administrator role not found" },
        { status: 500 },
      );

    const user = await sql`
      INSERT INTO dental_users (email, password_hash, first_name, last_name, role_id, is_active)
      VALUES (${email.toLowerCase()}, ${hash}, ${first_name}, ${last_name}, ${adminRole[0].id}, true)
      RETURNING id, email, first_name, last_name
    `;

    return Response.json({ success: true, user: user[0] });
  } catch (e) {
    console.error("Setup error:", e);
    return Response.json(
      { error: "Setup failed: " + e.message },
      { status: 500 },
    );
  }
}

export async function GET() {
  const admins = await sql`
    SELECT u.id FROM dental_users u
    JOIN dental_roles r ON u.role_id = r.id
    WHERE r.name = 'Administrator'
    LIMIT 1
  `;
  return Response.json({ setup_required: admins.length === 0 });
}
