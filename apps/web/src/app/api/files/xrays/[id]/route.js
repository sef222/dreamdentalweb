import fs from "node:fs";
import path from "node:path";
import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission } from "../../../utils/auth-helper.js";

const DATA_DIR = path.resolve(process.cwd(), "DreamDentalData");

const getMimeType = (ext) => {
  const types = { 
    '.jpeg': 'image/jpeg', 
    '.jpg': 'image/jpeg', 
    '.png': 'image/png', 
    '.webp': 'image/webp',
    '.dcm': 'application/dicom',
    '.pdf': 'application/pdf'
  };
  return types[ext.toLowerCase()] || 'application/octet-stream';
};

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  if (!user || user.error) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const denied = requirePermission(user, ["xray_viewer", "view_patients"]);
  if (denied) return denied;

  const { id } = await params;

  try {
    const existing = await sql`SELECT relative_path FROM dental_patient_xrays WHERE id = ${id}`;
    if (!existing.length) {
      console.error(`[X-Ray 404] No DB record for xray id=${id}`);
      return Response.json({ error: "X-Ray not found" }, { status: 404 });
    }

    const relativePath = existing[0].relative_path;
    const sanitizedRelative = relativePath.replace(/\\/g, "/").replace(/\.\.+/g, "");
    const absolutePath = path.resolve(DATA_DIR, sanitizedRelative);
    const dataDirWithSep = DATA_DIR.endsWith(path.sep) ? DATA_DIR : DATA_DIR + path.sep;

    // Prevent path traversal outside DATA_DIR
    if (!absolutePath.startsWith(dataDirWithSep)) {
      console.error(`[X-Ray 403] Path traversal attempt: ${relativePath}`);
      return Response.json({ error: "Access denied" }, { status: 403 });
    }

    if (!fs.existsSync(absolutePath)) {
      console.error(`[X-Ray 404] File missing on disk: ${absolutePath} (DB relative_path: ${relativePath})`);
      return Response.json({ error: "File missing on disk" }, { status: 404 });
    }

    const stat = fs.statSync(absolutePath);
    if (!stat.isFile()) {
      return Response.json({ error: "Invalid file path" }, { status: 400 });
    }
    const buffer = fs.readFileSync(absolutePath);

    const ext = path.extname(absolutePath);
    return new Response(buffer, {
      headers: {
        "Content-Type": getMimeType(ext),
        "Content-Length": stat.size.toString(),
        "Cache-Control": "private, max-age=86400",
      }
    });
  } catch (err) {
    console.error("[X-Ray 500] Fetch Error:", err);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
