import fs from "node:fs";
import path from "node:path";
import { getAuthUser, requirePermission } from "../utils/auth-helper.js";

const DATA_DIR = path.resolve(process.cwd(), "DreamDentalData");

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const denied = requirePermission(user, ["xray_viewer", "view_patients"]);
  if (denied) {
    return new Response("Forbidden: insufficient permissions", { status: 403 });
  }

  const url = new URL(request.url);
  const filePath = url.searchParams.get("path");

  if (!filePath) {
    return new Response("Missing path parameter", { status: 400 });
  }

  // Prevent directory traversal attacks
  const sanitizedRelative = filePath.replace(/\\/g, "/").replace(/\.\.+/g, "");
  const absolutePath = path.resolve(DATA_DIR, sanitizedRelative);
  const dataDirWithSep = DATA_DIR.endsWith(path.sep) ? DATA_DIR : DATA_DIR + path.sep;

  if (!absolutePath.startsWith(dataDirWithSep)) {
    return new Response("Forbidden", { status: 403 });
  }

  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
    return new Response("File not found", { status: 404 });
  }

  try {
    const fileBuffer = fs.readFileSync(absolutePath);
    
    // Determine content type based on extension
    const ext = path.extname(absolutePath).toLowerCase();
    let contentType = "application/octet-stream";
    if (ext === ".jpg" || ext === ".jpeg") contentType = "image/jpeg";
    else if (ext === ".png") contentType = "image/png";
    else if (ext === ".webp") contentType = "image/webp";
    else if (ext === ".dcm") contentType = "application/dicom";
    else if (ext === ".pdf") contentType = "application/pdf";

    return new Response(fileBuffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("Error serving file:", error);
    return new Response("Error reading file", { status: 500 });
  }
}
