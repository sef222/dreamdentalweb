import { getInstalledVersion } from "@/config/version";

export async function GET() {
  return Response.json({
    status: "ok",
    version: getInstalledVersion(),
    pid: process.pid,
    timestamp: new Date().toISOString(),
  });
}


