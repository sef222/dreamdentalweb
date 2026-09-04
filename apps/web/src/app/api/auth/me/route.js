import { getAuthUser } from "../../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json({ user, token: user.token });
}
