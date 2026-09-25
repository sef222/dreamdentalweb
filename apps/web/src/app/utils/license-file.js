import fs from "fs";
import path from "path";

/**
 * Get all candidate file paths for license.txt in order of priority.
 * Guaranteed user-writable locations (e.g. APPDATA) are listed first so that
 * installations in read-only directories (like Program Files) store the license reliably.
 */
export function getLicenseCandidatePaths() {
  const paths = [];

  // 1. APPDATA directory (%APPDATA%\DreamDental\license.txt)
  if (process.env.APPDATA) {
    paths.push(path.join(process.env.APPDATA, "DreamDental", "license.txt"));
  } else if (process.env.USERPROFILE) {
    paths.push(path.join(process.env.USERPROFILE, "AppData", "Roaming", "DreamDental", "license.txt"));
  }

  // 2. User home dotfile (~/.dreamdental/license.txt)
  if (process.env.USERPROFILE) {
    paths.push(path.join(process.env.USERPROFILE, ".dreamdental", "license.txt"));
  } else if (process.env.HOME) {
    paths.push(path.join(process.env.HOME, ".dreamdental", "license.txt"));
  }

  // 3. Parent directory relative to process.cwd() (e.g. apps/license.txt when cwd is apps/web)
  paths.push(path.join(process.cwd(), "..", "license.txt"));

  // 4. Working directory root
  paths.push(path.join(process.cwd(), "license.txt"));

  // 5. apps directory relative to process.cwd() (only when cwd is the repo root)
  if (fs.existsSync(path.join(process.cwd(), "apps"))) {
    paths.push(path.join(process.cwd(), "apps", "license.txt"));
  }

  return Array.from(new Set(paths));
}

/**
 * Read active license code from candidate locations.
 * Returns empty string if no file exists or if all are empty.
 */
export function readLicenseCode() {
  const candidatePaths = getLicenseCandidatePaths();

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, "utf-8").trim();
        if (content) {
          return content;
        }
      }
    } catch (err) {
      console.warn(`[LicenseFile] Could not read from ${filePath}:`, err.message);
    }
  }

  return "";
}

/**
 * Write active license code to primary persistent location (APPDATA)
 * and best-effort write to secondary local paths.
 */
export function writeLicenseCode(code) {
  if (!code || !code.trim()) {
    throw new Error("License code cannot be empty");
  }

  const cleanCode = code.trim().toUpperCase();
  const candidatePaths = getLicenseCandidatePaths();
  let writtenCount = 0;

  for (const filePath of candidatePaths) {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(filePath, cleanCode, "utf-8");
      writtenCount++;
      console.log(`[LicenseFile] License saved to: ${filePath}`);
    } catch (err) {
      // EACCES or read-only directory (e.g., Program Files) — ignore secondary errors
      console.warn(`[LicenseFile] Could not write license to ${filePath}:`, err.message);
    }
  }

  if (writtenCount === 0) {
    throw new Error("Failed to write license file to any storage location. Please check folder permissions.");
  }

  return cleanCode;
}

/**
 * Remove license files from all candidate locations.
 */
export function removeLicenseCode() {
  const candidatePaths = getLicenseCandidatePaths();

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        console.log(`[LicenseFile] Removed license file: ${filePath}`);
      }
    } catch (err) {
      console.warn(`[LicenseFile] Could not remove license file at ${filePath}:`, err.message);
    }
  }

  clearLicenseVerificationCache();
}

/**
 * Get candidate paths for the offline verification cache JSON file.
 */
export function getLicenseCacheCandidatePaths() {
  const paths = [];
  if (process.env.APPDATA) {
    paths.push(path.join(process.env.APPDATA, "DreamDental", "license_cache.json"));
  } else if (process.env.USERPROFILE) {
    paths.push(path.join(process.env.USERPROFILE, "AppData", "Roaming", "DreamDental", "license_cache.json"));
  }
  if (process.env.USERPROFILE) {
    paths.push(path.join(process.env.USERPROFILE, ".dreamdental", "license_cache.json"));
  } else if (process.env.HOME) {
    paths.push(path.join(process.env.HOME, ".dreamdental", "license_cache.json"));
  }
  paths.push(path.join(process.cwd(), "..", "license_cache.json"));
  paths.push(path.join(process.cwd(), "license_cache.json"));

  return Array.from(new Set(paths));
}

import crypto from "node:crypto";

const CACHE_SALT = "DREAM_DENTAL_OFFLINE_LICENSE_V1";

function computeCacheSignature(code, machineId, verifiedAt, clinicName) {
  const payload = `${code}|${machineId}|${verifiedAt}|${clinicName || ""}|${CACHE_SALT}`;
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * Read and validate the local offline verification cache.
 * Returns null if no cache exists, if expired (> 7 days), or if corrupted.
 */
export function readLicenseVerificationCache(currentCode, currentMachineId, maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
  const candidatePaths = getLicenseCacheCandidatePaths();

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf-8");
        const cache = JSON.parse(raw);

        if (!cache.code || !cache.machineId || !cache.verifiedAt || !cache.signature) {
          continue;
        }

        if (currentCode && cache.code.toUpperCase() !== currentCode.toUpperCase()) {
          continue;
        }

        if (currentMachineId && cache.machineId.toUpperCase() !== currentMachineId.toUpperCase()) {
          continue;
        }

        const expectedSig = computeCacheSignature(cache.code, cache.machineId, cache.verifiedAt, cache.clinicName);
        if (cache.signature !== expectedSig) {
          console.warn("[LicenseCache] Invalid cache signature. Ignoring corrupted cache.");
          continue;
        }

        const age = Date.now() - Number(cache.verifiedAt);
        if (age > maxAgeMs) {
          console.log("[LicenseCache] Offline grace period expired (> 7 days)");
          return { ...cache, expired: true, ageMs: age };
        }

        return { ...cache, expired: false, ageMs: age };
      }
    } catch (err) {
      console.warn(`[LicenseCache] Could not read cache from ${filePath}:`, err.message);
    }
  }

  return null;
}

/**
 * Write updated verification cache to local disk.
 */
export function writeLicenseVerificationCache({ code, machineId, clinicName, verifiedAt = Date.now() }) {
  const cleanCode = String(code).trim().toUpperCase();
  const cleanMachineId = String(machineId).trim().toUpperCase();
  const signature = computeCacheSignature(cleanCode, cleanMachineId, verifiedAt, clinicName);

  const payload = JSON.stringify({
    code: cleanCode,
    machineId: cleanMachineId,
    clinicName: clinicName || "",
    verifiedAt,
    signature,
  }, null, 2);

  const candidatePaths = getLicenseCacheCandidatePaths();
  for (const filePath of candidatePaths) {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, payload, "utf-8");
    } catch {}
  }
}

/**
 * Clear local license verification cache.
 */
export function clearLicenseVerificationCache() {
  const candidatePaths = getLicenseCacheCandidatePaths();
  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {}
  }
}
