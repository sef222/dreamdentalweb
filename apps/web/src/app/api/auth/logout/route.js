import sql from "../../utils/sql.js";
import { getAuthUser } from "../../utils/auth-helper.js";

export async function POST(request) {
  const user = await getAuthUser(request);
  if (user) {
    await sql`DELETE FROM dental_sessions WHERE token = ${user.token}`;
  }
  const response = Response.json({ success: true });
  response.headers.set("Set-Cookie", "dental_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Strict");
  return response;
}
