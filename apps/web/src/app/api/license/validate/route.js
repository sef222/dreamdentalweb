import { getLicenseSql } from "../../../utils/license-sql.js";
import { getMachineId } from "../../../utils/machine-id.js";
import {
  readLicenseCode,
  readLicenseVerificationCache,
  writeLicenseVerificationCache,
  clearLicenseVerificationCache,
} from "../../../utils/license-file.js";

function normStored(raw) {
  if (!raw) return "";
  return raw.replace(/\r/g, "").replace(/\n/g, "").trim()
    .replace(/^\{/, "").replace(/\}$/, "").toUpperCase();
}

export async function GET() {
  try {
    const machineId = getMachineId();
    if (!machineId) {
      return Response.json({ valid: false, error: "Could not determine machine ID" });
    }

    const code = readLicenseCode();
    if (!code) {
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "No license file found" });
    }

    let rows = null;
    let dbOffline = false;

    let timeoutId = null;
    try {
      const sql = getLicenseSql();
      const dbPromise = sql`SELECT * FROM licenses WHERE code = ${code} LIMIT 1`;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error("License DB query timeout")), 4000);
      });
      rows = await Promise.race([dbPromise, timeoutPromise]);
    } catch (dbErr) {
      console.warn("[Validate] License DB query failed/timed out:", dbErr?.message || dbErr);
      dbOffline = true;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    // Offline Grace Period Fallback
    if (dbOffline || !rows) {
      const cache = readLicenseVerificationCache(code, machineId);
      if (cache && !cache.expired) {
        const remainingDays = Math.max(1, Math.ceil((7 * 24 * 3600 * 1000 - cache.ageMs) / (24 * 3600 * 1000)));
        return Response.json({
          valid: true,
          offline: true,
          code,
          clinic_name: cache.clinicName || "Dream Dental Clinic",
          grace_period: true,
          grace_period_days_left: remainingDays,
        });
      }
      return Response.json({
        valid: false,
        offline: true,
        error: "License server unreachable and no valid offline grace period found",
      });
    }

    if (!rows.length) {
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "Invalid license code" });
    }

    const license = rows[0];

    if (license.is_revoked) {
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "License has been revoked" });
    }

    if (!license.is_activated) {
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "License not activated" });
    }

    const storedMachineId = normStored(license.machine_id);
    const equal = storedMachineId === machineId;

    if (!equal) {
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "License is bound to a different machine" });
    }

    writeLicenseVerificationCache({
      code,
      machineId,
      clinicName: license.clinic_name,
      verifiedAt: Date.now(),
    });

    return Response.json({
      valid: true,
      code,
      clinic_name: license.clinic_name,
      activated_at: license.activated_at,
    });
  } catch (e) {
    console.error("License validate error:", e);
    return Response.json({ valid: false, error: "Validation error" });
  }
}
