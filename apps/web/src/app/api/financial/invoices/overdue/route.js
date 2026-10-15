import { getAuthUser, requirePermission, logAudit } from "../../../utils/auth-helper.js";
import { processOverdueInvoices } from "../../../utils/overdue-invoices.js";
import { apiError } from "../../../utils/api-localization.js";

/**
 * GET /api/financial/invoices/overdue
 * Strictly read-only inspection (dry-run) of overdue invoice candidate transitions.
 * Never mutates database state on GET.
 */
export async function GET(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "view_financial", request);
  if (denied) return denied;

  const url = new URL(request.url);
  const asOfDate = url.searchParams.get("as_of_date") || new Date();
  const limit = parseInt(url.searchParams.get("limit") || "500", 10);

  try {
    const result = await processOverdueInvoices({
      asOfDate,
      dryRun: true,
      limit,
    });
    return Response.json(result);
  } catch (err) {
    console.error("Error inspecting overdue invoices:", err);
    return apiError(
      request,
      err.message || "Failed to inspect overdue invoices",
      500
    );
  }
}

/**
 * POST /api/financial/invoices/overdue
 * Execute automated overdue invoice processing (background / cron job)
 */
export async function POST(request) {
  // Check authorization: allow user with edit_financial or system cron token
  const authHeader = request.headers.get("Authorization") || "";
  const cronSecret = request.headers.get("x-cron-secret");
  const expectedCronSecret = process.env.CRON_SECRET;

  let user = null;
  const isCronAuthorized = expectedCronSecret && cronSecret === expectedCronSecret;

  if (!isCronAuthorized) {
    user = await getAuthUser(request);
    const denied = requirePermission(user, "edit_financial");
    if (denied) return denied;
  }

  const url = new URL(request.url);
  const body = await request.json().catch(() => ({}));
  const dryRun = body.dry_run === true || url.searchParams.get("dry_run") === "true";
  const asOfDate = body.as_of_date || url.searchParams.get("as_of_date") || new Date();
  const limit = parseInt(body.limit || url.searchParams.get("limit") || "500", 10);

  try {
    const result = await processOverdueInvoices({
      asOfDate,
      dryRun,
      limit,
    });

    if (user && !dryRun && result.transition_count > 0) {
      await logAudit(
        user.id,
        "PROCESS_OVERDUE_INVOICES",
        "financial",
        null,
        null,
        {
          transition_count: result.transition_count,
          invoices: result.invoices.map((i) => i.id),
        },
        request
      );
    }

    return Response.json(result);
  } catch (err) {
    console.error("Error processing overdue invoices:", err);
    return apiError(
      request,
      err.message || "Failed to process overdue invoices",
      500
    );
  }
}
