import { GET } from "./src/app/api/patients/[id]/route.js";
(async () => {
  const req = { url: "http://localhost/api/patients/1", headers: { get: () => null } };
  // Mock getAuthUser to bypass auth
  const authHelper = await import("./src/app/api/utils/auth-helper.js");
  authHelper.getAuthUser = async () => ({ id: 1, role_name: "Admin" });
  authHelper.requirePermission = () => null;
  
  try {
    const res = await GET(req, { params: { id: "1" } });
    if (res.json) {
       console.log(await res.json());
    } else {
       console.log(res);
    }
  } catch(e) {
    console.error("API Error:", e);
  }
})();
