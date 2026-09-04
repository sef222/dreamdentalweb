import { getAuthUser, requirePermission } from "../../utils/auth-helper.js";
import { loadProcedureCatalog } from "../../utils/procedure-pricing.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_procedures");
  if (denied) return denied;

  const url = new URL(request.url);
  const activeOnly = url.searchParams.get("active_only") !== "false";

  try {
    const catalogData = await loadProcedureCatalog({ activeOnly });
    
    return Response.json({
      templates: catalogData.templates,
      bundles: catalogData.bundles,
      pricing: catalogData.pricing,
    });
  } catch (error) {
    console.error("Failed to load catalog:", error);
    return Response.json({ error: "Failed to load catalog" }, { status: 500 });
  }
}
