/**
 * machine-id.js — Single source of truth for Windows machine identifier.
 */

import { execSync } from "child_process";
import os from "node:os";
import crypto from "node:crypto";

function normalise(raw) {
  if (!raw) return "";
  return raw
    .replace(/\r/g, "")
    .replace(/\n/g, "")
    .trim()
    .replace(/^\{/, "")
    .replace(/\}$/, "")
    .toUpperCase();
}

let cachedMachineId = null;

export function getMachineId() {
  if (cachedMachineId) return cachedMachineId;

  // ── 1. Primary: reg.exe query (instantaneous <5ms, no CLR overhead) ─────
  try {
    const rawOutput = execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', {
      timeout: 3000,
      windowsHide: true
    }).toString();

    const match = rawOutput.match(/MachineGuid\s+REG_\w+\s+([^\r\n]+)/i);
    if (match && match[1]) {
      const id = normalise(match[1]);
      if (id.length > 0) {
        console.log(`[LicenseMachineId] Source=reg.exe Normalised="${id}"`);
        cachedMachineId = id;
        return id;
      }
    }
  } catch (err) {
    console.warn(`[LicenseMachineId] reg.exe lookup failed: ${err.message}`);
  }

  // ── 2. Secondary: PowerShell Registry lookup ─────────────────────────────
  try {
    const raw = execSync(
      `powershell -NoProfile -NonInteractive -Command ` +
      `"Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Cryptography' ` +
      `-Name 'MachineGuid' | Select-Object -ExpandProperty MachineGuid"`,
      { timeout: 4000, windowsHide: true }
    ).toString();

    const id = normalise(raw);
    if (id.length > 0) {
      console.log(`[LicenseMachineId] Source=PowerShellRegistry Normalised="${id}"`);
      cachedMachineId = id;
      return id;
    }
  } catch (err) {
    console.warn(`[LicenseMachineId] PowerShell registry lookup failed: ${err.message}`);
  }

  // ── 3. Fallback: WMI UUID ────────────────────────────────────────────────
  try {
    const raw = execSync(
      `powershell -NoProfile -NonInteractive -Command ` +
      `"(Get-CimInstance -Class Win32_ComputerSystemProduct).UUID"`,
      { timeout: 4000, windowsHide: true }
    ).toString();

    const id = normalise(raw);
    if (id.length > 0) {
      console.log(`[LicenseMachineId] Source=WMI Normalised="${id}"`);
      cachedMachineId = id;
      return id;
    }
  } catch (err) {
    console.warn(`[LicenseMachineId] WMI lookup failed: ${err.message}`);
  }

  // ── 4. Cross-Platform / CI Fallback (e.g., Linux/macOS or restricted test runners) ─
  try {
    const net = os.networkInterfaces();
    let mac = "";
    for (const iface of Object.values(net)) {
      if (iface) {
        for (const alias of iface) {
          if (alias.mac && alias.mac !== "00:00:00:00:00:00" && !alias.internal) {
            mac = alias.mac;
            break;
          }
        }
      }
      if (mac) break;
    }
    const seed = `${os.hostname()}-${os.platform()}-${mac || "fallback-guid"}`;
    const hash = crypto.createHash("sha256").update(seed).digest("hex").slice(0, 36).toUpperCase();
    const formatted = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
    console.log(`[LicenseMachineId] Source=CrossPlatformFallback Normalised="${formatted}"`);
    cachedMachineId = formatted;
    return formatted;
  } catch (fallbackErr) {
    console.warn(`[LicenseMachineId] Cross-platform fallback failed: ${fallbackErr.message}`);
  }

  console.error("[LicenseMachineId] All sources failed — returning null");
  return null;
}
