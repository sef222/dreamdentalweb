import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  const roles = await sql`SELECT * FROM dental_roles ORDER BY name`;
  const permissions =
    await sql`SELECT * FROM dental_permissions ORDER BY category, name`;
  const rolePerms = await sql`SELECT * FROM dental_role_permissions`;

  return Response.json({ roles, permissions, role_permissions: rolePerms });
}

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  const { name, description, permissions } = await request.json();
  if (!name)
    return Response.json({ error: "Role name required" }, { status: 400 });

  try {
    const role = await sql`
      INSERT INTO dental_roles (name, description, is_custom)
      VALUES (${name}, ${description || null}, true)
      RETURNING *
    `;

    if (permissions && permissions.length) {
      for (const permId of permissions) {
        await sql`INSERT INTO dental_role_permissions (role_id, permission_id) VALUES (${role[0].id}, ${permId}) ON CONFLICT DO NOTHING`;
      }
    }
    await logAudit(
      user.id,
      "CREATE_ROLE",
      "role",
      role[0].id,
      null,
      role[0],
      request,
    );
    return Response.json({ role: role[0] }, { status: 201 });
  } catch (e) {
    if (e.message?.includes("duplicate key")) {
      return Response.json({ error: "Role name already exists" }, { status: 400 });
    }
    console.error("Create role error:", e);
    return Response.json({ error: "Failed to create role" }, { status: 500 });
  }
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "user_management");
  if (denied) return denied;

  const { role_id, name, description, permissions } = await request.json();
  if (!role_id)
    return Response.json({ error: "role_id required" }, { status: 400 });

  const old = await sql`SELECT * FROM dental_roles WHERE id = ${role_id}`;
  if (!old.length)
    return Response.json({ error: "Role not found" }, { status: 404 });

  try {
    if (name !== undefined || description !== undefined) {
      await sql`
        UPDATE dental_roles SET
          name = COALESCE(${name || null}, name),
          description = ${description !== undefined ? description : old[0].description},
          updated_at = NOW()
        WHERE id = ${role_id}
      `;
    }

    if (permissions !== undefined) {
      await sql`DELETE FROM dental_role_permissions WHERE role_id = ${role_id}`;
      if (permissions && permissions.length) {
        for (const permId of permissions) {
          await sql`INSERT INTO dental_role_permissions (role_id, permission_id) VALUES (${role_id}, ${permId}) ON CONFLICT DO NOTHING`;
        }
      }
    }

    const updated = await sql`SELECT * FROM dental_roles WHERE id = ${role_id}`;
    await logAudit(
      user.id,
      "UPDATE_ROLE",
      "role",
      role_id,
      old[0],
      { role: updated[0], permissions },
      request,
    );
    return Response.json({ role: updated[0] });
  } catch (e) {
    if (e.message?.includes("duplicate key")) {
      return Response.json({ error: "Role name already exists" }, { status: 400 });
    }
    console.error("Update role error:", e);
    return Response.json({ error: "Failed to update role" }, { status: 500 });
  }
}
