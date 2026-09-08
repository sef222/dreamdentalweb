import sql from "../utils/sql.js";
import bcrypt from "bcryptjs";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const denied = requirePermission(user, "user_management");
  if (denied) {
    // Return sanitized active staff list for non-management users (for scheduling, treatment plans, labs)
    const users = await sql`
      SELECT u.id, u.first_name, u.last_name, u.phone, u.is_active, u.role_id,
        r.name as role_name, LOWER(r.name) as role, r.description as role_description
      FROM dental_users u
      LEFT JOIN dental_roles r ON u.role_id = r.id
      WHERE u.is_active = true
      ORDER BY u.first_name ASC, u.last_name ASC
    `;
    return Response.json({ users, roles: [], permissions: [], role_permissions: [] });
  }

  const users = await sql`
    SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.is_active, u.last_login, u.created_at, u.role_id,
      u.employment_type, u.hourly_rate, u.work_days, u.visiting_dates, u.shift_start, u.shift_end, u.grace_period_minutes, u.commission_rate, u.commission_mode,
      r.name as role_name, LOWER(r.name) as role, r.description as role_description, r.is_custom as role_is_custom,
      COALESCE(array_remove(array_agg(DISTINCT p.id ORDER BY p.id), NULL), '{}') as permission_ids,
      (SELECT jsonb_agg(row_to_json(ds)) FROM dental_doctor_schedules ds WHERE ds.doctor_id = u.id) as visiting_schedules
    FROM dental_users u
    LEFT JOIN dental_roles r ON u.role_id = r.id
    LEFT JOIN dental_role_permissions rp ON rp.role_id = u.role_id
    LEFT JOIN dental_permissions p ON p.id = rp.permission_id
    GROUP BY u.id, r.id
    ORDER BY u.created_at DESC
  `;
  const roles = await sql`SELECT * FROM dental_roles ORDER BY name`;
  const permissions = await sql`SELECT * FROM dental_permissions ORDER BY category, name`;
  const role_permissions = await sql`SELECT * FROM dental_role_permissions`;
  
  return Response.json({ users, roles, permissions, role_permissions });
}
  
  export async function POST(request) {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "user_management");
    if (denied) return denied;
  
    try {
      const body = await request.json();
      const { email, password, first_name, last_name, role_id, phone } = body;
      if (!email || !password || !first_name || !last_name || !role_id) {
        return Response.json({ error: "All fields required" }, { status: 400 });
      }
      if (password.length < 8)
        return Response.json(
          { error: "Password must be at least 8 characters" },
          { status: 400 },
        );
  
      const existing =
        await sql`SELECT id FROM dental_users WHERE email = ${email.toLowerCase()}`;
      if (existing.length)
        return Response.json({ error: "Email already exists" }, { status: 400 });
  
      const hash = await bcrypt.hash(password, 10);
      // Determine default commission mode based on role (visiting vs normal)
      // Visiting specialists default to per_procedure, normal to none
      const newUser = await sql`
        INSERT INTO dental_users (email, password_hash, first_name, last_name, role_id, phone, commission_mode)
        VALUES (${email.toLowerCase()}, ${hash}, ${first_name}, ${last_name}, ${role_id}, ${phone || null}, 'none')
        RETURNING id, email, first_name, last_name, role_id, phone, is_active, created_at
      `;
    await logAudit(
      user.id,
      "CREATE_USER",
      "user",
      newUser[0].id,
      null,
      { email, first_name, last_name, role_id },
      request,
    );
    return Response.json({ user: newUser[0] }, { status: 201 });
  } catch (e) {
    console.error("Create user error:", e);
    return Response.json({ error: "Failed to create user" }, { status: 500 });
  }
}
