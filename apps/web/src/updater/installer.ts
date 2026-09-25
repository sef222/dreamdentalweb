import {
  existsSync,
  mkdirSync,
  cpSync,
  rmSync,
  readdirSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const PROTECTED_PATH_PATTERNS = [
  /DreamDentalData/i,
  /database\.json/i,
  /\.env($|\.)/i,
  /license\.txt/i,
  /license_cache\.json/i,
  /updater-config\.json/i,
  /updater-result\.json/i,
  /data\/updates(\/|$)/i,
  /Patients/i,
  /xrays/i,
];

const EXCLUDED_BACKUP_DIRS = new Set([
  'node_modules',
  '.git',
  'dreamdentalbackup',
  'bin',
  'obj',
]);

export function isProtectedPath(targetPath: string): boolean {
  const normalized = targetPath.replace(/\\/g, '/');
  return PROTECTED_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function validateZipEntryPath(entryPath: string, baseDir?: string): { valid: boolean; reason?: string } {
  const normalized = entryPath.replace(/\\/g, '/');

  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    return { valid: false, reason: 'Entry path cannot be absolute.' };
  }

  const segments = normalized.split('/');
  if (segments.some((seg) => seg === '..')) {
    return { valid: false, reason: 'Entry path cannot contain ".." directory traversal.' };
  }

  if (baseDir) {
    const fullDest = path.resolve(baseDir);
    const destWithSep = fullDest.endsWith(path.sep) ? fullDest : fullDest + path.sep;
    const resolvedTarget = path.resolve(baseDir, normalized);
    if (!resolvedTarget.startsWith(destWithSep) && resolvedTarget !== fullDest) {
      return { valid: false, reason: 'Entry path escapes destination directory.' };
    }
  }

  if (isProtectedPath(normalized)) {
    return { valid: false, reason: `Entry path "${normalized}" matches protected data pattern.` };
  }

  return { valid: true };
}

export interface BackupOptions {
  sourceDir: string;
  backupDir: string;
}

export function createApplicationBackup(options: BackupOptions): string {
  const { sourceDir, backupDir } = options;

  if (!existsSync(sourceDir)) {
    throw new Error(`Source directory does not exist: ${sourceDir}`);
  }

  if (existsSync(backupDir)) {
    rmSync(backupDir, { recursive: true, force: true });
  }
  mkdirSync(backupDir, { recursive: true });

  function copyRecursive(src: string, dest: string, rel: string = '') {
    const entries = readdirSync(src);
    for (const entry of entries) {
      if (EXCLUDED_BACKUP_DIRS.has(entry.toLowerCase())) {
        continue;
      }
      const relPath = path.join(rel, entry);
      if (isProtectedPath(relPath)) {
        // Skip protected data from backup (it remains untouched in sourceDir)
        continue;
      }

      const srcEntry = path.join(src, entry);
      const destEntry = path.join(dest, entry);
      const stat = statSync(srcEntry);

      if (stat.isDirectory()) {
        mkdirSync(destEntry, { recursive: true });
        copyRecursive(srcEntry, destEntry, relPath);
      } else if (stat.isFile()) {
        cpSync(srcEntry, destEntry, { force: true });
      }
    }
  }

  copyRecursive(sourceDir, backupDir);
  return backupDir;
}

export function restoreApplicationBackup(options: BackupOptions): void {
  const { sourceDir, backupDir } = options;

  if (!existsSync(backupDir)) {
    throw new Error(`Backup directory does not exist: ${backupDir}`);
  }

  function restoreRecursive(src: string, dest: string, rel: string = '') {
    const entries = readdirSync(src);
    for (const entry of entries) {
      const relPath = path.join(rel, entry);
      if (isProtectedPath(relPath)) {
        // Never overwrite protected files during rollback
        continue;
      }

      const srcEntry = path.join(src, entry);
      const destEntry = path.join(dest, entry);
      const stat = statSync(srcEntry);

      if (stat.isDirectory()) {
        mkdirSync(destEntry, { recursive: true });
        restoreRecursive(srcEntry, destEntry, relPath);
      } else if (stat.isFile()) {
        cpSync(srcEntry, destEntry, { force: true });
      }
    }
  }

  restoreRecursive(backupDir, sourceDir);
}

export function listZipEntries(zipPath: string): string[] {
  try {
    const output = execFileSync('tar.exe', ['-tf', zipPath], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    return output
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  } catch {
    // Fallback using PowerShell
    const psCommand = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/'/g, "''")}').Entries | ForEach-Object { $_.FullName }`;
    const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCommand], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    return output
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
  }
}

export function extractZipPackage(zipPath: string, destinationDir: string): { extracted: number; skippedProtected: number } {
  if (!existsSync(destinationDir)) {
    mkdirSync(destinationDir, { recursive: true });
  }

  const entries = listZipEntries(zipPath);
  let skippedProtected = 0;
  let extracted = 0;

  // 1. Pre-validation of entries
  for (const entry of entries) {
    const validation = validateZipEntryPath(entry, destinationDir);
    if (!validation.valid) {
      if (validation.reason?.includes('matches protected data pattern')) {
        skippedProtected++;
      } else {
        throw new Error(`Security validation failed for entry "${entry}": ${validation.reason}`);
      }
    }
  }

  // 2. Safe Extraction using PowerShell with explicit path enforcement
  const psScript = `
$zipPath = '${zipPath.replace(/'/g, "''")}';
$destDir = '${destinationDir.replace(/'/g, "''")}';
Add-Type -AssemblyName System.IO.Compression.FileSystem;
$archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath);

$fullDest = [System.IO.Path]::GetFullPath($destDir);
if (-not $fullDest.EndsWith([System.IO.Path]::DirectorySeparatorChar.ToString())) {
    $fullDest += [System.IO.Path]::DirectorySeparatorChar;
}

foreach ($entry in $archive.Entries) {
    $norm = $entry.FullName -replace '\\\\', '/';
    if ($norm -match 'DreamDentalData' -or $norm -match 'database\\.json' -or $norm -match '\\.env($|\\.)' -or $norm -match 'license\\.txt' -or $norm -match 'license_cache\\.json' -or $norm -match 'updater-config\\.json' -or $norm -match 'updater-result\\.json' -or $norm -match 'data/updates(/|$)' -or $norm -match 'Patients' -or $norm -match 'xrays') {
        continue;
    }
    if ($norm.Contains('..') -or $norm.StartsWith('/')) {
        continue;
    }
    
    $targetPath = [System.IO.Path]::Combine($destDir, $entry.FullName);
    $fullTarget = [System.IO.Path]::GetFullPath($targetPath);
    if (-not $fullTarget.StartsWith($fullDest, [System.StringComparison]::OrdinalIgnoreCase)) {
        continue;
    }

    if ($entry.FullName.EndsWith('/') -or $entry.FullName.EndsWith('\\')) {
        [System.IO.Directory]::CreateDirectory($targetPath) | Out-Null;
    } else {
        $parent = [System.IO.Path]::GetDirectoryName($targetPath);
        if (-not [System.IO.Directory]::Exists($parent)) {
            [System.IO.Directory]::CreateDirectory($parent) | Out-Null;
        }
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $targetPath, $true);
    }
}
$archive.Dispose();
`;

  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  extracted = entries.length - skippedProtected;
  return { extracted, skippedProtected };
}

export interface HealthCheckPollResult {
  healthy: boolean;
  version?: string;
  detectedVersion?: string;
  expectedVersion?: string;
  pid?: number;
  error?: string;
  timeoutReason?: string;
  logs: string[];
}

export async function pollHealthCheck(
  healthUrl: string,
  options: {
    timeoutMs?: number;
    intervalMs?: number;
    requestTimeoutMs?: number;
    expectedVersion?: string;
  } = {}
): Promise<HealthCheckPollResult> {
  const timeoutMs = options.timeoutMs ?? 45000;
  const intervalMs = options.intervalMs ?? 1000;
  const requestTimeoutMs = options.requestTimeoutMs ?? 3000;
  const expectedVersion = options.expectedVersion;
  const startTime = Date.now();

  let lastDetectedVersion: string | undefined;
  let lastError: string | undefined;

  while (Date.now() - startTime < timeoutMs) {
    const remainingMs = timeoutMs - (Date.now() - startTime);
    if (remainingMs <= 0) break;

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new Error('Health check request timed out')),
      Math.min(requestTimeoutMs, Math.max(50, remainingMs))
    );

    try {
      const res = await fetch(healthUrl, {
        method: 'GET',
        signal: controller.signal,
      });
      if (res.ok) {
        const body = (await res.json()) as {
          status?: string;
          version?: string;
          pid?: number;
        };
        if (body && body.status === 'ok') {
          const detected = typeof body.version === 'string' && body.version.trim().length > 0
            ? body.version.trim()
            : undefined;
          if (detected) {
            lastDetectedVersion = detected;
          }

          if (expectedVersion) {
            if (detected === expectedVersion) {
              return {
                healthy: true,
                version: detected,
                detectedVersion: detected,
                expectedVersion,
                pid: body.pid,
                logs: [
                  `Expected: ${expectedVersion}`,
                  `Detected running version: ${detected}`,
                  'Health check: PASS',
                ],
              };
            } else {
              lastDetectedVersion = detected ?? 'unreported';
              lastError = `Expected version ${expectedVersion} but detected ${lastDetectedVersion}`;
            }
          } else {
            return {
              healthy: true,
              version: detected,
              detectedVersion: detected,
              pid: body.pid,
              logs: [
                ...(detected ? [`Detected running version: ${detected}`] : []),
                'Health check: PASS',
              ],
            };
          }
        } else {
          lastError = `Endpoint returned status: ${body?.status ?? 'invalid'}`;
        }
      } else {
        lastError = `HTTP ${res.status}`;
      }
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }

    const timeAfterAttempt = Date.now() - startTime;
    if (timeAfterAttempt + intervalMs >= timeoutMs) {
      const remainingSleep = Math.max(0, timeoutMs - timeAfterAttempt);
      if (remainingSleep > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingSleep));
      }
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  const actualVersionStr = lastDetectedVersion ?? 'unreachable';
  const timeoutReason = lastDetectedVersion && expectedVersion && lastDetectedVersion !== expectedVersion
    ? `Application started with wrong version (expected ${expectedVersion}, detected ${lastDetectedVersion}) within ${timeoutMs}ms`
    : `Health check at ${healthUrl} timed out after ${timeoutMs}ms (${lastError || 'service unreachable'})`;

  const failureLogs = [
    'Health check: FAILED',
    ...(expectedVersion ? [`Expected version: ${expectedVersion}`] : []),
    `Detected version: ${actualVersionStr}`,
  ];

  return {
    healthy: false,
    version: lastDetectedVersion,
    detectedVersion: actualVersionStr,
    expectedVersion,
    timeoutReason,
    error: `${failureLogs.join(' | ')} (${timeoutReason})`,
    logs: failureLogs,
  };
}

