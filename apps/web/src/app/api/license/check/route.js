import { getLicenseSql } from "../../../utils/license-sql.js";
import { getMachineId } from "../../../utils/machine-id.js";
import {
  readLicenseCode,
  readLicenseVerificationCache,
  writeLicenseVerificationCache,
  clearLicenseVerificationCache,
} from "../../../utils/license-file.js";

// Normalise a stored machine_id the same way getMachineId() normalises live values.
// Guards against old rows that were stored before normalisation was introduced.
function normStored(raw) {
  if (!raw) return "";
  return raw
    .replace(/\r/g, "")
    .replace(/\n/g, "")
    .trim()
    .replace(/^\{/, "")
    .replace(/\}$/, "")
    .toUpperCase();
}

async function checkLicense() {
  try {
    // ── 1. Read license code ─────────────────────────────────────────────
    const code = readLicenseCode();
    if (!code) {
      console.log("[Check] No valid license code found in storage");
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "No license file found" });
    }

    // ── 2. Get machine ID (shared utility, same normalisation as /activate) ─
    const machineId = getMachineId();
    console.log(`[Check] code="${code}" currentMachineId="${machineId}"`);

    if (!machineId) {
      return Response.json({ valid: false, error: "Could not determine machine ID" });
    }

    // ── 3. DB lookup with 4-second timeout ────────────────────────────────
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
      console.warn("[Check] License DB query failed/timed out:", dbErr?.message || dbErr);
      dbOffline = true;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    // ── 4. Offline Fallback using 7-day Cryptographic Grace Period ────────
    if (dbOffline || !rows) {
      const cache = readLicenseVerificationCache(code, machineId);
      if (cache && !cache.expired) {
        const remainingDays = Math.max(1, Math.ceil((7 * 24 * 3600 * 1000 - cache.ageMs) / (24 * 3600 * 1000)));
        console.log(`[Check] Operating in offline grace period (${remainingDays} days remaining) for clinic "${cache.clinicName}"`);
        return new Response(
          JSON.stringify({
            valid: true,
            code,
            clinic_name: cache.clinicName,
            offline: false,
            grace_period: true,
            grace_days_remaining: remainingDays,
          }),
          {
            status: 200,
            headers: {
              "Content-Type": "application/json",
              "Set-Cookie": "dd_license_ok=1; HttpOnly; SameSite=Lax; Max-Age=604800; Path=/",
            },
          }
        );
      }

      return Response.json({
        valid: false,
        error: cache?.expired
          ? "Offline grace period (7 days) expired. Please connect to the internet to refresh license."
          : "Database connection offline",
        offline: true,
      });
    }

    if (!rows.length) {
      console.log(`[Check] code="${code}" not found in DB`);
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "Invalid license code" });
    }

    const license = rows[0];

    // ── 5. Status checks ──────────────────────────────────────────────────
    if (license.is_revoked) {
      console.log(`[Check] License id=${license.id} is revoked`);
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "License has been revoked" });
    }

    if (!license.is_activated) {
      console.log(`[Check] License id=${license.id} is not activated`);
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "License not activated" });
    }

    // ── 6. Machine binding check ──────────────────────────────────────────
    const storedMachineId = normStored(license.machine_id);
    const equal = storedMachineId === machineId;

    if (!equal) {
      clearLicenseVerificationCache();
      return Response.json({ valid: false, error: "License is bound to a different machine" });
    }

    // ── 7. Save Verified Cache on Disk for Offline Resilience ─────────────
    writeLicenseVerificationCache({
      code,
      machineId,
      clinicName: license.clinic_name,
      verifiedAt: Date.now(),
    });

    return new Response(
      JSON.stringify({
        valid: true,
        code,
        clinic_name: license.clinic_name,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": "dd_license_ok=1; HttpOnly; SameSite=Lax; Max-Age=604800; Path=/",
        },
      }
    );
  } catch (e) {
    console.error("[Check] Error:", e);
    return Response.json({ valid: false, error: "Check failed", offline: true });
  }
}

export async function GET() {
  return checkLicense();
}

export async function POST() {
  return checkLicense();
}

