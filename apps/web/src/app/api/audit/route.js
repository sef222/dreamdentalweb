import sql from "../utils/sql.js";
import { getAuthUser, requirePermission } from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_audit_logs");
  if (denied) return denied;

  const url = new URL(request.url);
  const page = parseInt(url.searchParams.get("page") || "1");
  const limit = parseInt(url.searchParams.get("limit") || "50");
  const offset = (page - 1) * limit;
  const user_id = url.searchParams.get("user_id");
  const action = url.searchParams.get("action");

  let query = `
    SELECT al.*, u.first_name || ' ' || u.last_name as user_name, u.email
    FROM dental_audit_logs al
    LEFT JOIN dental_users u ON al.user_id = u.id
    WHERE 1=1
  `;
  let countQuery = `
    SELECT COUNT(*) FROM dental_audit_logs al WHERE 1=1
  `;
  const values = [];
  const countValues = [];
  let idx = 1;
  let countIdx = 1;
  if (user_id) {
    query += ` AND al.user_id = $${idx++}`;
    values.push(user_id);
    countQuery += ` AND al.user_id = $${countIdx++}`;
    countValues.push(user_id);
  }
  if (action) {
    query += ` AND al.action ILIKE $${idx++}`;
    values.push(`%${action}%`);
    countQuery += ` AND al.action ILIKE $${countIdx++}`;
    countValues.push(`%${action}%`);
  }
  query += ` ORDER BY al.created_at DESC LIMIT $${idx++} OFFSET $${idx++}`;
  values.push(limit, offset);

  const logs = await sql(query, values);
  const total = await sql(countQuery, countValues);
  return Response.json({ logs, total: parseInt(total[0].count) });
}
