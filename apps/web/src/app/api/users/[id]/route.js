import sql from "../../utils/sql.js";
import bcrypt from "bcryptjs";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../../utils/auth-helper.js";

async function applyUserPermissions(userId, permissionIds) {
  const users = await sql`
    SELECT u.id, u.first_name, u.last_name, u.role_id, r.is_custom, r.name as role_name
    FROM dental_users u
    LEFT JOIN dental_roles r ON r.id = u.role_id
    WHERE u.id = ${userId}
    LIMIT 1
  `;
  if (!users.length) {
    return Response.json({ error: "User not found" }, { status: 404 });
  }

  const cleanPermissionIds = Array.from(
    new Set((permissionIds || []).map((id) => Number(id)).filter(Boolean)),
  );
  const user = users[0];
  let roleId = user.role_id;

  await sql.transaction(async (tx) => {
    if (!user.is_custom || !String(user.role_name || "").startsWith("Custom - ")) {
      const roleName = `Custom - ${user.first_name} ${user.last_name} (#${user.id})`;
      const role = await tx`
        INSERT INTO dental_roles (name, description, is_custom)
        VALUES (${roleName}, ${"Custom permissions for " + user.first_name + " " + user.last_name}, true)
        ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
        RETURNING id
      `;
      roleId = role[0].id;
      await tx`UPDATE dental_users SET role_id = ${roleId}, updated_at = NOW() WHERE id = ${userId}`;
    }

    await tx`DELETE FROM dental_role_permissions WHERE role_id = ${roleId}`;
    if (cleanPermissionIds.length > 0) {
      const valuesStr = cleanPermissionIds.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2})`).join(", ");
      const flatValues = cleanPermissionIds.flatMap((permissionId) => [roleId, permissionId]);
      await tx(
        `INSERT INTO dental_role_permissions (role_id, permission_id) VALUES ${valuesStr} ON CONFLICT DO NOTHING`,
        flatValues
      );
    }
  });

  return null;
}

async function roleHasUserManagement(roleId) {
  const rows = await sql`
    SELECT r.name as role_name, COUNT(p.id) as permission_count
    FROM dental_roles r
    LEFT JOIN dental_role_permissions rp ON rp.role_id = r.id
    LEFT JOIN dental_permissions p ON p.id = rp.permission_id AND p.key = 'user_management'
    WHERE r.id = ${roleId}
    GROUP BY r.id
    LIMIT 1
  `;
  return rows[0]?.role_name === "Administrator" || Number(rows[0]?.permission_count || 0) > 0;
}

async function permissionIdsIncludeUserManagement(permissionIds) {
  const cleanPermissionIds = Array.from(
    new Set((permissionIds || []).map((id) => Number(id)).filter(Boolean)),
  );
  if (!cleanPermissionIds.length) return false;
  const rows =
    await sql`SELECT id FROM dental_permissions WHERE key = 'user_management' LIMIT 1`;
  return rows.length > 0 && cleanPermissionIds.includes(Number(rows[0].id));
}

export async function PUT(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "user_management");
    if (denied) return denied;
    const { id } = params;

    const body = await request.json();
    const {
      email,
      password,
      first_name,
      last_name,
      role_id,
      phone,
      is_active,
      permission_ids,
      commission_rate,
      commission_mode
    } = body;

    if (parseInt(id) === user.id) {
      if (is_active === false) {
        return Response.json(
          { error: "You cannot disable your own account" },
          { status: 400 },
        );
      }
      if (
        role_id &&
        permission_ids === undefined &&
        !(await roleHasUserManagement(role_id))
      ) {
        return Response.json(
          { error: "Your own role must keep user management access" },
          { status: 400 },
        );
      }
      if (
        permission_ids !== undefined &&
        !(await permissionIdsIncludeUserManagement(permission_ids))
      ) {
        return Response.json(
          { error: "Your own custom permissions must keep user management access" },
          { status: 400 },
        );
      }
    }

    if (password && password.length < 8) {
      return Response.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 },
      );
    }

    const updated = await sql`
      UPDATE dental_users
      SET
        first_name = COALESCE(${first_name || null}, first_name),
        last_name = COALESCE(${last_name || null}, last_name),
        email = COALESCE(${email ? email.toLowerCase() : null}, email),
        role_id = COALESCE(${role_id && permission_ids === undefined ? role_id : null}, role_id),
        phone = COALESCE(${phone !== undefined ? phone : null}, phone),
        is_active = COALESCE(${is_active !== undefined ? is_active : null}, is_active),
        password_hash = COALESCE(${password ? await bcrypt.hash(password, 10) : null}, password_hash),
        commission_rate = COALESCE(${commission_rate !== undefined ? commission_rate : null}, commission_rate),
        commission_mode = COALESCE(${commission_mode !== undefined ? commission_mode : null}, commission_mode),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, email, first_name, last_name, role_id, phone, is_active
    `;
    if (!updated.length)
      return Response.json({ error: "User not found" }, { status: 404 });

    if (permission_ids !== undefined) {
      const permissionError = await applyUserPermissions(id, permission_ids);
      if (permissionError) return permissionError;
    }

    const refreshed = await sql`
      SELECT u.id, u.email, u.first_name, u.last_name, u.role_id, u.phone, u.is_active,
        r.name as role_name, r.is_custom as role_is_custom,
        COALESCE(array_remove(array_agg(p.id ORDER BY p.category, p.name), NULL), '{}') as permission_ids
      FROM dental_users u
      LEFT JOIN dental_roles r ON r.id = u.role_id
      LEFT JOIN dental_role_permissions rp ON rp.role_id = u.role_id
      LEFT JOIN dental_permissions p ON p.id = rp.permission_id
      WHERE u.id = ${id}
      GROUP BY u.id, r.id
    `;
    await logAudit(
      user.id,
      "UPDATE_USER",
      "user",
      parseInt(id),
      null,
      refreshed[0],
      request,
    );
    return Response.json({ user: refreshed[0] });
  } catch (e) {
    console.error("Update user error:", e);
    return Response.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "user_management");
    if (denied) return denied;
    const { id } = params;
    if (parseInt(id) === user.id)
      return Response.json({ error: "Cannot delete yourself" }, { status: 400 });
    await sql`UPDATE dental_users SET is_active = false, updated_at = NOW() WHERE id = ${id}`;
    await logAudit(
      user.id,
      "DELETE_USER",
      "user",
      parseInt(id),
      null,
      null,
      request,
    );
    return Response.json({ success: true });
  } catch (e) {
    console.error("Delete user error:", e);
    return Response.json({ error: "Failed to delete user" }, { status: 500 });
  }
}
