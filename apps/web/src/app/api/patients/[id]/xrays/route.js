import fs from "node:fs";
import path from "node:path";
import sql from "../../../utils/sql.js";
import { getAuthUser, requirePermission, logAudit } from "../../../utils/auth-helper.js";

// Ensure the base data directory exists
const DATA_DIR = path.resolve(process.cwd(), "DreamDentalData");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".dcm", ".pdf"]);
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/dicom",
  "application/pdf",
  "application/octet-stream",
]);

export async function GET(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["xray_viewer", "view_patients"]);
  if (denied) return denied;

  const rawParams = await params;
  const patientId = parseInt(rawParams.id, 10);
  if (isNaN(patientId) || patientId <= 0) {
    return Response.json({ error: "Invalid patient ID" }, { status: 400 });
  }
  
  try {
    const xrays = await sql`
      SELECT * FROM dental_patient_xrays 
      WHERE patient_id = ${patientId} 
      ORDER BY date_taken DESC, created_at DESC
    `;
    
    return Response.json({ xrays });
  } catch (error) {
    console.error("Error fetching xrays:", error);
    return Response.json({ error: "Failed to fetch X-Rays" }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, ["edit_xrays", "edit_patients"]);
  if (denied) return denied;

  const rawParams = await params;
  const patientId = parseInt(rawParams.id, 10);
  if (isNaN(patientId) || patientId <= 0) {
    return Response.json({ error: "Invalid patient ID" }, { status: 400 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const xrayType = (formData.get("xrayType") || "general").toString().trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const dateTaken = formData.get("dateTaken");
    const notes = formData.get("notes") || "";

    if (!file || !dateTaken) {
      return Response.json({ error: "Missing required fields (file, dateTaken)" }, { status: 400 });
    }

    if (typeof file === "string" || !file.name) {
      return Response.json({ error: "Invalid file payload" }, { status: 400 });
    }

    // Validate extension
    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return Response.json(
        { error: `File type not allowed. Allowed types: ${Array.from(ALLOWED_EXTENSIONS).join(", ")}` },
        { status: 400 }
      );
    }

    // Validate MIME type if provided
    if (file.type && !ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      return Response.json({ error: "Invalid file MIME type" }, { status: 400 });
    }

    // Validate file size (max 50MB)
    const MAX_FILE_SIZE = 50 * 1024 * 1024;
    if (file.size && file.size > MAX_FILE_SIZE) {
      return Response.json({ error: "File exceeds 50MB size limit" }, { status: 400 });
    }

    // Prepare patient folder
    const patientFolder = path.resolve(DATA_DIR, "Patients", String(patientId), "xrays");
    const dataDirWithSep = DATA_DIR.endsWith(path.sep) ? DATA_DIR : DATA_DIR + path.sep;
    if (!patientFolder.startsWith(dataDirWithSep)) {
      return Response.json({ error: "Invalid destination path" }, { status: 400 });
    }

    if (!fs.existsSync(patientFolder)) {
      fs.mkdirSync(patientFolder, { recursive: true });
    }

    // Generate unique safe filename
    const timestamp = Date.now();
    const safeType = xrayType || "xray";
    const filename = `${timestamp}_${safeType}${ext}`;
    
    // Relative path for database
    const relativePath = `Patients/${patientId}/xrays/${filename}`;
    
    // Save file
    const absolutePath = path.resolve(patientFolder, filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(absolutePath, buffer);

    // Save to database
    const result = await sql`
      INSERT INTO dental_patient_xrays (patient_id, relative_path, xray_type, date_taken, notes)
      VALUES (${patientId}, ${relativePath}, ${safeType}, ${dateTaken}, ${notes})
      RETURNING *
    `;

    await logAudit(
      user.id,
      "UPLOAD_XRAY",
      "patient",
      patientId,
      null,
      result[0],
      request
    );

    return Response.json({ success: true, xray: result[0] });
  } catch (error) {
    console.error("Upload error:", error);
    return Response.json({ error: "Failed to upload X-Ray" }, { status: 500 });
  }
}

