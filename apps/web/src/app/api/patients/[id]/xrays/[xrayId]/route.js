import fs from "node:fs";
import path from "node:path";
import sql from "../../../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../../../utils/auth-helper.js";

const DATA_DIR = path.resolve(process.cwd(), "DreamDentalData");

export async function DELETE(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_patients"); // Assuming edit_patients is enough, or maybe delete_patients
  if (denied) return denied;

  const { id, xrayId } = await params;

  try {
    const existing = await sql`SELECT * FROM dental_patient_xrays WHERE id = ${xrayId} AND patient_id = ${id}`;
    if (!existing.length) {
      return Response.json({ error: "X-Ray not found" }, { status: 404 });
    }

    const xray = existing[0];
    
    // Delete from database
    await sql`DELETE FROM dental_patient_xrays WHERE id = ${xrayId}`;

    // Delete physical file
    const absolutePath = path.join(DATA_DIR, xray.relative_path);
    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }

    await logAudit(
      user.id,
      "DELETE_XRAY",
      "patient",
      parseInt(id),
      xray,
      null,
      request
    );

    return Response.json({ success: true });
  } catch (error) {
    console.error("Delete error:", error);
    return Response.json({ error: "Failed to delete X-Ray" }, { status: 500 });
  }
}
