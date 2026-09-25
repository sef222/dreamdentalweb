import fs from 'node:fs';
import path from 'node:path';

export const CURRENT_VERSION = '1.2.0';
export const DEFAULT_UPDATE_CHANNEL = 'stable' as const;
export const OTA_REPO_OWNER = 'sef222';
export const OTA_REPO_NAME = 'dreamdental-releases-ota';
export const OTA_BASE_RAW_URL = `https://raw.githubusercontent.com/${OTA_REPO_OWNER}/${OTA_REPO_NAME}/main`;
export const OTA_RELEASES_URL = `https://github.com/${OTA_REPO_OWNER}/${OTA_REPO_NAME}/releases`;

export function getInstalledVersion(baseDir?: string): string {
  try {
    if (process.env.VITEST && !baseDir) {
      return CURRENT_VERSION;
    }
    const rootDir = baseDir || process.cwd();
    const candidates = [
      path.join(rootDir, 'installed-version.json'),
      path.join(rootDir, 'data', 'installed-version.json'),
      path.join(rootDir, 'web', 'data', 'installed-version.json'),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
        if (parsed && typeof parsed.version === 'string' && parsed.version.trim()) {
          return parsed.version.trim();
        }
      }
    }
  } catch {
    // Fallback to static version
  }
  return CURRENT_VERSION;
}

