import sql from "./sql.js";

export async function getAuthUser(request) {
  let token = null;
  const authHeader = request.headers.get("Authorization");
  if (authHeader && authHeader.startsWith("Bearer ") && authHeader !== "Bearer null") {
    token = authHeader.replace("Bearer ", "").trim();
  }

  if (!token) {
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader) {
      const match = cookieHeader.match(/dental_session=([^;]+)/);
      if (match) token = match[1];
    }
  }

  if (!token) return null;

  try {
    const sessions = await sql`
      SELECT s.*, u.id as user_id, u.email, u.first_name, u.last_name, u.role_id, u.is_active, u.employment_type, u.shift_start, u.shift_end,
             r.name as role_name
      FROM dental_sessions s
      JOIN dental_users u ON s.user_id = u.id
      LEFT JOIN dental_roles r ON u.role_id = r.id
      WHERE s.token = ${token}
        AND s.expires_at > NOW()
        AND u.is_active = true
    `;
    if (!sessions.length) return null;

    const session = sessions[0];
    const permissions = await sql`
      SELECT p.key FROM dental_role_permissions rp
      JOIN dental_permissions p ON rp.permission_id = p.id
      WHERE rp.role_id = ${session.role_id}
    `;
    return {
      id: session.user_id,
      email: session.email,
      first_name: session.first_name,
      last_name: session.last_name,
      role_id: session.role_id,
      role_name: session.role_name,
      employment_type: session.employment_type,
      shift_start: session.shift_start,
      shift_end: session.shift_end,
      permissions: permissions.map((p) => p.key),
      token: token,
    };
  } catch (e) {
    console.error("Auth error:", e);
    return null;
  }
}

import { apiError, ERROR_CODES } from "./api-localization.js";

export function requireAuth(user, request = null) {
  if (!user) {
    return apiError(request, "Unauthorized", 401, { code: ERROR_CODES.UNAUTHORIZED });
  }
  return null;
}

export function requirePermission(user, permission, request = null) {
  if (!user) {
    return apiError(request, "Unauthorized", 401, { code: ERROR_CODES.UNAUTHORIZED });
  }
  if (user.role_name === "Administrator") return null;

  const allowedList = Array.isArray(permission) ? permission : [permission];
  const userPerms = user.permissions || [];
  const hasAccess = allowedList.some((p) => userPerms.includes(p));

  if (!hasAccess) {
    return apiError(
      request,
      "Forbidden: insufficient permissions",
      403,
      { code: ERROR_CODES.FORBIDDEN }
    );
  }
  return null;
}

function getClientIp(req) {
  if (!req) return "127.0.0.1";

  try {
    if (req.headers) {
      const getHeader = (name) => {
        if (typeof req.headers.get === "function") {
          return req.headers.get(name);
        }
        return req.headers[name] || req.headers[name.toLowerCase()];
      };

      // 1. X-Forwarded-For (comma-separated list of proxies, client is first)
      const xForwardedFor = getHeader("x-forwarded-for");
      if (xForwardedFor) {
        const firstIp = xForwardedFor.split(",")[0].trim();
        if (firstIp && firstIp !== "unknown") return firstIp;
      }

      // 2. Standard & CDN client IP headers
      const ipHeaders = [
        "x-real-ip",
        "cf-connecting-ip",
        "x-client-ip",
        "fastly-client-ip",
        "true-client-ip",
        "x-cluster-client-ip",
      ];
      for (const headerName of ipHeaders) {
        const val = getHeader(headerName);
        if (val && val.trim() && val.trim() !== "unknown") {
          return val.trim();
        }
      }

      // 3. RFC 7239 Forwarded header
      const forwarded = getHeader("forwarded");
      if (forwarded) {
        const match = forwarded.match(/for=(?:["']?\[?)([\w:.-]+)/i);
        if (match && match[1] && match[1] !== "unknown") return match[1];
      }

      // 4. Host header check if local request
      const host = getHeader("host") || "";
      if (host.includes("localhost") || host.includes("127.0.0.1") || host.includes("::1")) {
        return "127.0.0.1";
      }
    }

    // Direct socket/connection IP fallbacks
    if (req.ip) return req.ip;
    if (req.socket?.remoteAddress) return req.socket.remoteAddress;
    if (req.connection?.remoteAddress) return req.connection.remoteAddress;
  } catch (e) {
    console.error("IP extraction error:", e);
  }

  return "127.0.0.1";
}

export async function logAudit(
  userId,
  action,
  entityType,
  entityId,
  oldData,
  newData,
  request,
) {
  try {
    let reqObj = request;
    if (!reqObj && newData && typeof newData === "object" && typeof newData.headers !== "undefined") {
      reqObj = newData;
      newData = null;
    }
    const ip = getClientIp(reqObj);
    await sql`
      INSERT INTO dental_audit_logs (user_id, action, entity_type, entity_id, old_data, new_data, ip_address)
      VALUES (${userId}, ${action}, ${entityType}, ${entityId}, ${oldData ? JSON.stringify(oldData) : null}, ${newData ? JSON.stringify(newData) : null}, ${ip})
    `;
  } catch (e) {
    console.error("Audit log error:", e);
  }
}
