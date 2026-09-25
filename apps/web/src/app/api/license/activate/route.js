import { getLicenseSql } from "../../../utils/license-sql.js";
import { getMachineId } from "../../../utils/machine-id.js";
import { writeLicenseCode, removeLicenseCode, writeLicenseVerificationCache } from "../../../utils/license-file.js";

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

export async function POST(request) {
  try {
    const { code, clinic_name } = await request.json();

    if (!code || !code.trim()) {
      return Response.json({ success: false, error: "License code is required" }, { status: 400 });
    }

    const cleanCode = code.trim().toUpperCase();

    // ── Machine ID ────────────────────────────────────────────────────────
    const machineId = getMachineId();
    console.log(`[Activate] code="${cleanCode}" currentMachineId="${machineId}"`);

    if (!machineId) {
      return Response.json(
        { success: false, error: "Could not determine machine ID. Please contact support." },
        { status: 500 }
      );
    }

    // ── DB lookup ─────────────────────────────────────────────────────────
    const sql = getLicenseSql();
    const rows = await sql`SELECT * FROM licenses WHERE code = ${cleanCode} LIMIT 1`;

    if (!rows || !rows.length) {
      return Response.json({ success: false, error: "Invalid license code. Please check and try again." }, { status: 400 });
    }

    const license = rows[0];

    if (license.is_revoked) {
      return Response.json(
        { success: false, error: "This license has been revoked. Please contact support." },
        { status: 400 }
      );
    }

    if (license.is_activated) {
      const storedMachineId = normStored(license.machine_id);
      const equal = storedMachineId === machineId;

      console.log(
        `[Activate] Already activated.\n` +
        `  License ID          : ${license.id}\n` +
        `  License Code        : ${cleanCode}\n` +
        `  Current MachineGuid : ${machineId}\n` +
        `  Stored  MachineGuid : ${storedMachineId}\n` +
        `  Equal               : ${equal}`
      );

      if (equal) {
        // Same machine — re-write storage file in case it was deleted
        writeLicenseCode(cleanCode);
        writeLicenseVerificationCache({
          code: cleanCode,
          machineId,
          clinicName: license.clinic_name || clinic_name || null,
          verifiedAt: Date.now(),
        });
        return Response.json({ success: true, message: "License re-activated on this machine." });
      }

      return Response.json(
        { success: false, error: "This license is already activated on another machine. Contact support to transfer it." },
        { status: 400 }
      );
    }

    // ── First-time activation (Atomic Check & Update) ─────────────────────
    console.log(`[Activate] Attempting atomic activation — machineId="${machineId}" code="${cleanCode}" (id=${license.id})`);

    // 1. Save local persistent license storage FIRST before DB mutation
    try {
      writeLicenseCode(cleanCode);
    } catch (fileErr) {
      console.error("[Activate] Failed to write license storage:", fileErr);
      return Response.json(
        { success: false, error: "Failed to write local license storage. Please check permissions." },
        { status: 500 }
      );
    }

    // 2. Perform conditional atomic update: update ONLY IF is_activated is still false
    let updateResult;
    try {
      updateResult = await sql`
        UPDATE licenses
        SET is_activated = true,
            machine_id   = ${machineId},
            clinic_name  = ${clinic_name || null},
            activated_at = NOW()
        WHERE id = ${license.id} AND is_activated = false
        RETURNING id, machine_id, is_activated
      `;
    } catch (dbErr) {
      console.error("[Activate] Database update failed:", dbErr);
      // Rollback local file write if DB update fails
      try {
        removeLicenseCode();
      } catch {}
      return Response.json(
        { success: false, error: "Database error during activation. Please try again." },
        { status: 500 }
      );
    }

    if (!updateResult || updateResult.length === 0) {
      // Race condition or prior attempt — re-check current status
      const latestRows = await sql`SELECT * FROM licenses WHERE id = ${license.id} LIMIT 1`;
      const latest = latestRows[0];
      const latestStoredId = normStored(latest?.machine_id);

      if (latestStoredId !== machineId) {
        // Rollback local file if it was activated by a different machine
        try {
          removeLicenseCode();
        } catch {}
        return Response.json(
          { success: false, error: "This license is already activated on another machine. Contact support to transfer it." },
          { status: 400 }
        );
      }
    }

    writeLicenseVerificationCache({
      code: cleanCode,
      machineId,
      clinicName: clinic_name || license.clinic_name || null,
      verifiedAt: Date.now(),
    });

    console.log(`[Activate] Success — atomic activation completed for id=${license.id}`);
    return Response.json({ success: true, message: "License activated successfully! Welcome to Dream Dental." });
  } catch (e) {
    console.error("License activate error:", e);
    return Response.json({ success: false, error: "Activation failed. Please try again." }, { status: 500 });
  }
}
