import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  readFileSync,
} from 'node:fs';
import path from 'node:path';
import {
  isProtectedPath,
  validateZipEntryPath,
  createApplicationBackup,
  restoreApplicationBackup,
} from './installer';

describe('Installer & Protected Data Invariants', () => {
  const testRoot = path.resolve(process.cwd(), 'temp_test_installer');
  const appDir = path.join(testRoot, 'app');
  const backupDir = path.join(testRoot, 'backup');

  beforeEach(() => {
    if (existsSync(testRoot)) {
      rmSync(testRoot, { recursive: true, force: true });
    }
    mkdirSync(appDir, { recursive: true });
  });

  afterEach(() => {
    if (existsSync(testRoot)) {
      rmSync(testRoot, { recursive: true, force: true });
    }
  });

  describe('isProtectedPath', () => {
    it('identifies all protected clinic persistent data and configs', () => {
      expect(isProtectedPath('DreamDentalData')).toBe(true);
      expect(isProtectedPath('DreamDentalData/Patients/42/xrays/panoramic.jpg')).toBe(true);
      expect(isProtectedPath('data\\database.json')).toBe(true);
      expect(isProtectedPath('apps/web/data/database.json')).toBe(true);
      expect(isProtectedPath('.env')).toBe(true);
      expect(isProtectedPath('apps/web/.env')).toBe(true);
      expect(isProtectedPath('license.txt')).toBe(true);
      expect(isProtectedPath('apps/launcher/license_cache.json')).toBe(true);
    });

    it('allows normal application binaries and web assets', () => {
      expect(isProtectedPath('DreamDental.exe')).toBe(false);
      expect(isProtectedPath('apps/web/build/server/index.js')).toBe(false);
      expect(isProtectedPath('apps/web/public/favicon.ico')).toBe(false);
      expect(isProtectedPath('apps/web/package.json')).toBe(false);
    });
  });

  describe('validateZipEntryPath', () => {
    it('detects and rejects path traversal attacks', () => {
      expect(validateZipEntryPath('../evil.exe').valid).toBe(false);
      expect(validateZipEntryPath('folder/../../evil.exe').valid).toBe(false);
      expect(validateZipEntryPath('/etc/passwd').valid).toBe(false);
      expect(validateZipEntryPath('C:\\Windows\\system32\\cmd.exe').valid).toBe(false);
    });

    it('flags protected paths inside archive packages', () => {
      const res = validateZipEntryPath('DreamDentalData/secret.txt');
      expect(res.valid).toBe(false);
      expect(res.reason).toContain('matches protected data pattern');
    });

    it('approves legitimate safe application relative entries', () => {
      expect(validateZipEntryPath('DreamDental.exe').valid).toBe(true);
      expect(validateZipEntryPath('web/build/server/index.js').valid).toBe(true);
      expect(validateZipEntryPath('web/public/logo.png').valid).toBe(true);
    });

    it('enforces canonical destination directory boundaries (anti Zip-Slip)', () => {
      const safeEntry = validateZipEntryPath('safe/sub/file.txt', appDir);
      expect(safeEntry.valid).toBe(true);

      const maliciousEntry = validateZipEntryPath('../outside.exe', appDir);
      expect(maliciousEntry.valid).toBe(false);
      expect(maliciousEntry.reason).toMatch(/directory traversal|escapes destination directory/);
    });
  });

  describe('createApplicationBackup and restoreApplicationBackup', () => {
    it('preserves protected data without copying it to backup, and restores application cleanly', () => {
      // 1. Setup mock application structure
      const appFile = path.join(appDir, 'DreamDental.exe');
      const webFile = path.join(appDir, 'web', 'build', 'server', 'index.js');
      const patientXray = path.join(
        appDir,
        'DreamDentalData',
        'Patients',
        '101',
        'xrays',
        'intraoral.png'
      );
      const dbConfig = path.join(appDir, 'data', 'database.json');
      const licenseFile = path.join(appDir, 'license.txt');

      mkdirSync(path.dirname(webFile), { recursive: true });
      mkdirSync(path.dirname(patientXray), { recursive: true });
      mkdirSync(path.dirname(dbConfig), { recursive: true });

      writeFileSync(appFile, 'ORIGINAL_BINARY_V1', 'utf8');
      writeFileSync(webFile, 'ORIGINAL_WEB_SERVER_V1', 'utf8');
      writeFileSync(patientXray, 'CRITICAL_PATIENT_RADIOGRAPH_BYTES', 'utf8');
      writeFileSync(dbConfig, JSON.stringify({ databaseUrl: 'postgresql://clinic_db' }), 'utf8');
      writeFileSync(licenseFile, 'DREAM-CLINIC-KEY-1234', 'utf8');

      // 2. Perform backup
      createApplicationBackup({ sourceDir: appDir, backupDir });

      // Assert: application files backed up
      expect(existsSync(path.join(backupDir, 'DreamDental.exe'))).toBe(true);
      expect(existsSync(path.join(backupDir, 'web', 'build', 'server', 'index.js'))).toBe(true);

      // Assert: protected files EXCLUDED from backup (they remain safely in place)
      expect(existsSync(path.join(backupDir, 'DreamDentalData'))).toBe(false);
      expect(existsSync(path.join(backupDir, 'data', 'database.json'))).toBe(false);
      expect(existsSync(path.join(backupDir, 'license.txt'))).toBe(false);

      // 3. Simulate a corrupted update that replaces app binaries and tries to tamper with files
      writeFileSync(appFile, 'CORRUPTED_NEW_BINARY', 'utf8');
      writeFileSync(webFile, 'CORRUPTED_NEW_WEB', 'utf8');

      // 4. Perform rollback from backup
      restoreApplicationBackup({ sourceDir: appDir, backupDir });

      // Assert: application files restored to V1
      expect(readFileSync(appFile, 'utf8')).toBe('ORIGINAL_BINARY_V1');
      expect(readFileSync(webFile, 'utf8')).toBe('ORIGINAL_WEB_SERVER_V1');

      // Assert: protected patient X-ray and database config are 100% intact!
      expect(readFileSync(patientXray, 'utf8')).toBe('CRITICAL_PATIENT_RADIOGRAPH_BYTES');
      expect(JSON.parse(readFileSync(dbConfig, 'utf8')).databaseUrl).toBe(
        'postgresql://clinic_db'
      );
      expect(readFileSync(licenseFile, 'utf8')).toBe('DREAM-CLINIC-KEY-1234');
    });

    it('throws descriptive error if backup directory does not exist for rollback', () => {
      expect(() =>
        restoreApplicationBackup({ sourceDir: appDir, backupDir: path.join(testRoot, 'non_existent') })
      ).toThrow(/Backup directory does not exist/);
    });
  });
});
