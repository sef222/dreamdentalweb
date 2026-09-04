import { readLicenseCode, readLicenseVerificationCache } from "../../../utils/license-file.js";
import { getMachineId } from "../../../utils/machine-id.js";

export async function GET() {
  try {
    const code = readLicenseCode();
    if (!code) {
      return Response.json({ isLicensed: false, reason: "No license file found" });
    }

    const machineId = getMachineId();
    const cache = readLicenseVerificationCache(code, machineId);

    if (cache && !cache.expired) {
      return Response.json({
        isLicensed: true,
        code,
        clinic_name: cache.clinicName,
        cached: true,
      });
    }

    return Response.json({
      isLicensed: false,
      code,
      reason: cache?.expired ? "License verification expired" : "Unverified license code",
    });
  } catch (err) {
    console.error("[License Status] Error:", err);
    return Response.json({ isLicensed: false, reason: "Error checking license" });
  }
}
