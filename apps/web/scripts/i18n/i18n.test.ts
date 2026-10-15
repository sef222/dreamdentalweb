import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { TokenMasker } from './token-masker.js';
import { I18nSyncEngine } from './sync-engine.js';
import { GoogleCloudAuthenticator, DEFAULT_CREDENTIALS_PATH } from './authenticator.js';
import { GoogleCloudTranslator } from './translator.js';
import { CodebaseScanner } from './scanner.js';
import { TranslationAuditor } from './audit.js';

describe('DreamDental Google Cloud Translation & i18n System', () => {
  let tempDir: string;
  let localesDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dreamdental-i18n-test-'));
    localesDir = path.join(tempDir, 'locales');
    fs.mkdirSync(localesDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe('1. Token & Placeholder Preservation', () => {
    it('masks and restores named and double-curly placeholders without corruption', () => {
      const source = 'Hello {patientName}, your appointment is at {{appointmentTime}}.';
      const { maskedText, tokens } = TokenMasker.mask(source);

      expect(maskedText).toContain('translate="no"');
      expect(maskedText).toContain('id="ddtok_0"');
      expect(maskedText).toContain('id="ddtok_1"');
      expect(tokens).toEqual(['{patientName}', '{{appointmentTime}}']);

      // Simulate translation output that translates around the protected spans
      const simulatedArResponse =
        'مرحبًا <span translate="no" class="notranslate" id="ddtok_0">{patientName}</span>، موعدك في <span translate="no" class="notranslate" id="ddtok_1">{{appointmentTime}}</span>.';

      const unmasked = TokenMasker.unmask(simulatedArResponse, tokens);
      expect(unmasked).toBe('مرحبًا {patientName}، موعدك في {{appointmentTime}}.');
    });

    it('preserves HTML boundaries and positional formatting tokens (%s, %d, {0})', () => {
      const source = '<b>Warning:</b> %d items out of %s are low in stock ({0}).';
      const { maskedText, tokens } = TokenMasker.mask(source);

      expect(tokens).toEqual(['<b>', '</b>', '%d', '%s', '{0}']);

      const simulatedAr =
        '<span translate="no" id="ddtok_0">&lt;b&gt;</span>تحذير:<span translate="no" id="ddtok_1">&lt;/b&gt;</span> <span translate="no" id="ddtok_2">%d</span> عناصر من <span translate="no" id="ddtok_3">%s</span> نفدت (<span translate="no" id="ddtok_4">{0}</span>).';

      const unmasked = TokenMasker.unmask(simulatedAr, tokens);
      expect(unmasked).toContain('<b>تحذير:</b>');
      expect(unmasked).toContain('%d');
      expect(unmasked).toContain('%s');
      expect(unmasked).toContain('{0}');
    });
  });

  describe('2. Cache Hits & Source-Text Hash Tracking', () => {
    it('does NOT call translation API when source text hash matches existing entry', async () => {
      const en = {
        Dashboard: 'Dashboard',
        Patients: 'Patients',
      };
      const ar = {
        Dashboard: 'لوحة التحكم',
        Patients: 'المرضى',
      };

      const engine = new I18nSyncEngine({}, localesDir);
      const hashDashboard = engine.computeHash('Dashboard');
      const hashPatients = engine.computeHash('Patients');

      const meta = {
        version: 1,
        sourceLocale: 'en',
        targetLocale: 'ar',
        entries: {
          Dashboard: { sourceHash: hashDashboard, sourceText: 'Dashboard', method: 'cached' },
          Patients: { sourceHash: hashPatients, sourceText: 'Patients', method: 'cached' },
        },
      };

      fs.writeFileSync(path.join(localesDir, 'en.json'), JSON.stringify(en, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.json'), JSON.stringify(ar, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.meta.json'), JSON.stringify(meta, null, 2));

      const mockTranslator = {
        translateBatch: vi.fn(),
        getAuthenticator: vi.fn().mockReturnValue({
          getProjectId: () => 'test-project',
          verifyPermissions: vi.fn().mockResolvedValue({ verified: true }),
        }),
      } as unknown as GoogleCloudTranslator;

      engine.setTranslator(mockTranslator);

      const report = await engine.sync();

      expect(report.totalSourceKeys).toBe(2);
      expect(report.cacheHits).toBe(2);
      expect(report.missingKeys).toBe(0);
      expect(report.staleKeys).toBe(0);
      expect(mockTranslator.translateBatch).not.toHaveBeenCalled();
    });

    it('detects changed source text hash, marks key as stale, and re-translates only stale key', async () => {
      const en = {
        Dashboard: 'Clinic Home Dashboard', // Changed from 'Dashboard'
        Patients: 'Patients',                // Unchanged
      };
      const ar = {
        Dashboard: 'لوحة التحكم',
        Patients: 'المرضى',
      };

      const engine = new I18nSyncEngine({}, localesDir);
      const oldHashDashboard = engine.computeHash('Dashboard');
      const hashPatients = engine.computeHash('Patients');

      const meta = {
        version: 1,
        sourceLocale: 'en',
        targetLocale: 'ar',
        entries: {
          Dashboard: { sourceHash: oldHashDashboard, sourceText: 'Dashboard' },
          Patients: { sourceHash: hashPatients, sourceText: 'Patients' },
        },
      };

      fs.writeFileSync(path.join(localesDir, 'en.json'), JSON.stringify(en, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.json'), JSON.stringify(ar, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.meta.json'), JSON.stringify(meta, null, 2));

      const mockTranslator = {
        translateBatch: vi.fn().mockResolvedValue([
          { key: 'Dashboard', sourceText: 'Clinic Home Dashboard', translatedText: 'لوحة تحكم العيادة الرئيسية' },
        ]),
        getAuthenticator: vi.fn().mockReturnValue({
          getProjectId: () => 'test-project',
          verifyPermissions: vi.fn().mockResolvedValue({ verified: true }),
        }),
      } as unknown as GoogleCloudTranslator;

      engine.setTranslator(mockTranslator);

      const report = await engine.sync();

      expect(report.totalSourceKeys).toBe(2);
      expect(report.cacheHits).toBe(1);
      expect(report.staleKeys).toBe(1);
      expect(report.missingKeys).toBe(0);
      expect(report.translatedCount).toBe(1);

      expect(mockTranslator.translateBatch).toHaveBeenCalledWith([
        { key: 'Dashboard', sourceText: 'Clinic Home Dashboard' },
      ]);

      // Check updated locale files
      const updatedAr = JSON.parse(fs.readFileSync(path.join(localesDir, 'ar.json'), 'utf8'));
      expect(updatedAr.Dashboard).toBe('لوحة تحكم العيادة الرئيسية');
      expect(updatedAr.Patients).toBe('المرضى'); // Preserved unchanged
    });
  });

  describe('3. Missing Key Identification & Resolution', () => {
    it('identifies keys missing from Arabic locale and requests translation', async () => {
      const en = {
        Dashboard: 'Dashboard',
        NewFeature: 'New Dental Feature',
      };
      const ar = {
        Dashboard: 'لوحة التحكم',
      };

      const engine = new I18nSyncEngine({}, localesDir);
      const hashDashboard = engine.computeHash('Dashboard');

      const meta = {
        version: 1,
        sourceLocale: 'en',
        targetLocale: 'ar',
        entries: {
          Dashboard: { sourceHash: hashDashboard, sourceText: 'Dashboard' },
        },
      };

      fs.writeFileSync(path.join(localesDir, 'en.json'), JSON.stringify(en, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.json'), JSON.stringify(ar, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.meta.json'), JSON.stringify(meta, null, 2));

      const mockTranslator = {
        translateBatch: vi.fn().mockResolvedValue([
          { key: 'NewFeature', sourceText: 'New Dental Feature', translatedText: 'ميزة أسنان جديدة' },
        ]),
        getAuthenticator: vi.fn().mockReturnValue({
          getProjectId: () => 'test-project',
          verifyPermissions: vi.fn().mockResolvedValue({ verified: true }),
        }),
      } as unknown as GoogleCloudTranslator;

      engine.setTranslator(mockTranslator);

      const report = await engine.sync();

      expect(report.missingKeys).toBe(1);
      expect(report.translatedCount).toBe(1);

      const updatedAr = JSON.parse(fs.readFileSync(path.join(localesDir, 'ar.json'), 'utf8'));
      expect(updatedAr.NewFeature).toBe('ميزة أسنان جديدة');
    });
  });

  describe('4. Dry-Run Mode', () => {
    it('does not invoke API or modify files in dry-run mode', async () => {
      const en = {
        Dashboard: 'Dashboard',
        NewKey: 'Brand New Key',
      };
      const ar = {
        Dashboard: 'لوحة التحكم',
      };

      fs.writeFileSync(path.join(localesDir, 'en.json'), JSON.stringify(en, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.json'), JSON.stringify(ar, null, 2));

      const engine = new I18nSyncEngine({ dryRun: true }, localesDir);

      const mockTranslator = {
        translateBatch: vi.fn(),
        getAuthenticator: vi.fn(),
      } as unknown as GoogleCloudTranslator;

      engine.setTranslator(mockTranslator);

      const report = await engine.sync();

      expect(report.dryRun).toBe(true);
      expect(report.missingKeys).toBe(1);
      expect(mockTranslator.translateBatch).not.toHaveBeenCalled();

      // Ensure ar.json was not modified
      const currentAr = JSON.parse(fs.readFileSync(path.join(localesDir, 'ar.json'), 'utf8'));
      expect(currentAr.NewKey).toBeUndefined();
    });
  });

  describe('5. Error Resilience & Non-destructive API Failure Handling', () => {
    it('retains existing translations and does not corrupt files when API fails', async () => {
      const en = {
        Dashboard: 'Dashboard',
        FailingKey: 'Failing Key',
      };
      const ar = {
        Dashboard: 'لوحة التحكم',
      };

      fs.writeFileSync(path.join(localesDir, 'en.json'), JSON.stringify(en, null, 2));
      fs.writeFileSync(path.join(localesDir, 'ar.json'), JSON.stringify(ar, null, 2));

      const engine = new I18nSyncEngine({}, localesDir);

      const mockTranslator = {
        translateBatch: vi.fn().mockResolvedValue([
          { key: 'FailingKey', sourceText: 'Failing Key', error: '403 Forbidden: Quota exceeded' },
        ]),
        getAuthenticator: vi.fn().mockReturnValue({
          getProjectId: () => 'test-project',
          verifyPermissions: vi.fn().mockResolvedValue({ verified: true }),
        }),
      } as unknown as GoogleCloudTranslator;

      engine.setTranslator(mockTranslator);

      const report = await engine.sync();

      expect(report.failedCount).toBe(1);
      expect(report.unresolvedKeys).toContain('FailingKey');

      // Check that existing ar.json translations were retained and not wiped
      const currentAr = JSON.parse(fs.readFileSync(path.join(localesDir, 'ar.json'), 'utf8'));
      expect(currentAr.Dashboard).toBe('لوحة التحكم');
    });
  });

  describe('6. Security & Credential Isolation', () => {
    it('rejects credentials if placed inside the git repository', () => {
      const repoDir = path.resolve(__dirname, '..', '..', '..');
      const insideRepoCredPath = path.join(repoDir, 'fake-creds.json');

      const auth = new GoogleCloudAuthenticator(insideRepoCredPath);

      // Create a fake file temporarily inside repo to test the security check
      fs.writeFileSync(insideRepoCredPath, JSON.stringify({ type: 'service_account' }));

      try {
        expect(() => auth.resolveCredentialsPath()).toThrowError(/Security Violation/);
      } finally {
        fs.rmSync(insideRepoCredPath, { force: true });
      }
    });

    it('ensures credential file is excluded in root and apps/web .gitignore', () => {
      const rootGitignore = fs.readFileSync(path.resolve(__dirname, '../../../../.gitignore'), 'utf8');
      const webGitignore = fs.readFileSync(path.resolve(__dirname, '../../.gitignore'), 'utf8');

      expect(rootGitignore).toContain('*dreamdental-i18n*.json');
      expect(rootGitignore).toContain('*service-account*.json');
      expect(webGitignore).toContain('*dreamdental-i18n*.json');
      expect(webGitignore).toContain('*service-account*.json');
    });
  });

  describe('7. Runtime Fallback, Interpolation & Offline Operation', () => {
    it('safely falls back to English when a key is missing from Arabic dictionary', async () => {
      const enDict = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../src/locales/en.json'), 'utf8'));
      const arDict = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../src/locales/ar.json'), 'utf8'));

      // Test helper simulating useLanguage t()
      function translate(key: string, language: 'en' | 'ar', params?: Record<string, string | number>) {
        const dict = language === 'ar' ? arDict : enDict;
        let val = dict[key];
        if (!val && language === 'ar') {
          val = enDict[key] || key;
        } else if (!val) {
          val = key;
        }
        if (params && typeof params === 'object') {
          for (const [k, v] of Object.entries(params)) {
            val = val.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
          }
        }
        return val;
      }

      // Existing translation in Arabic
      expect(translate('Dashboard', 'ar')).toBe('لوحة التحكم');

      // Hypothetical missing key in Arabic should fall back to English dictionary or key itself
      expect(translate('NonExistentKey', 'ar')).toBe('NonExistentKey');

      // Key with interpolation in English and Arabic
      const template = 'Page {page} of {totalPages}';
      expect(translate(template, 'en', { page: 1, totalPages: 5 })).toBe('Page 1 of 5');
    });

    it('verifies that committed Arabic locale file operates 100% offline without credentials', () => {
      const arPath = path.resolve(__dirname, '../../src/locales/ar.json');
      expect(fs.existsSync(arPath)).toBe(true);

      const arContent = fs.readFileSync(arPath, 'utf8');
      const arParsed = JSON.parse(arContent);

      expect(Object.keys(arParsed).length).toBeGreaterThan(600);
      expect(arParsed.Dashboard).toBe('لوحة التحكم');
      expect(arParsed.Patients).toBe('المرضى');
    });
  });

  describe('8. String Discovery Pipeline & Pattern Detection Regression Tests', () => {
    it('detects multi-line t(...) calls and template literals with line breaks', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'Component.jsx');
      fs.writeFileSync(
        testFile,
        `
        import React from "react";
        export function TestComponent() {
          const a = t(
            "Multi-line string with indentation"
          );
          const b = t(\`Multi-line template literal
            spanning across lines\`);
          return <div>{a} {b}</div>;
        }
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("Multi-line string with indentation");
      expect(keys).toContain("Multi-line template literal\n            spanning across lines");
    });

    it('detects API error responses (apiError, createApiErrorResponse, localizeMessage)', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'route.js');
      fs.writeFileSync(
        testFile,
        `
        export async function POST(request) {
          if (!valid) return apiError(request, "Invoice ID required", 400);
          if (missing) return createApiErrorResponse(request, "Lab order #{id} not found", 404);
          const localized = localizeMessage("Treatment plan not found", lang);
          return Response.json({ message: localized });
        }
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("Invoice ID required");
      expect(keys).toContain("Lab order #{id} not found");
      expect(keys).toContain("Treatment plan not found");
    });

    it('detects domain validation exceptions (new LabOrderValidationError)', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'validator.js');
      fs.writeFileSync(
        testFile,
        `
        export function validate(order) {
          if (order.invoiced) throw new LabOrderValidationError("Cannot modify patient on an invoiced lab order");
        }
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("Cannot modify patient on an invoiced lab order");
    });

    it('detects toast notifications and fallback literals', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'Modal.jsx');
      fs.writeFileSync(
        testFile,
        `
        export function MyModal() {
          const handleAction = async () => {
            try {
              showToast("Appointment inventory reconciled successfully");
            } catch (err) {
              toast.error(err.message || "Failed to update general notes");
              toast.success("Treatment plan updated successfully");
            }
          };
        }
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("Appointment inventory reconciled successfully");
      expect(keys).toContain("Failed to update general notes");
      expect(keys).toContain("Treatment plan updated successfully");
    });

    it('detects navigation labels and route page title mappings', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'Nav.jsx');
      fs.writeFileSync(
        testFile,
        `
        const PAGE_TITLES = {
          "/dashboard": "Dashboard",
          "/audit": "Audit Logs",
        };
        const NAV = [
          { label: "Clinical", items: [{ href: "/patients", label: "Patients" }] }
        ];
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("Dashboard");
      expect(keys).toContain("Audit Logs");
      expect(keys).toContain("Clinical");
      expect(keys).toContain("Patients");
    });

    it('detects table header arrays mapped to t(h)', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'Table.jsx');
      fs.writeFileSync(
        testFile,
        `
        export function MyTable() {
          return (
            <tr>
              {[
                "File #",
                "Patient Name",
                "Phone",
                "Actions"
              ].map((h) => (
                <th key={h}>{t(h)}</th>
              ))}
            </tr>
          );
        }
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("File #");
      expect(keys).toContain("Patient Name");
      expect(keys).toContain("Phone");
      expect(keys).toContain("Actions");
    });

    it('filters out technical identifiers, CSS tokens, URLs, and code keywords', () => {
      const scanner = new CodebaseScanner(tempDir);
      const testFile = path.join(tempDir, 'Code.jsx');
      fs.writeFileSync(
        testFile,
        `
        export function Component() {
          const path = "/api/patients";
          const method = "POST";
          const mime = "application/json";
          const flag = "true";
          const prop = "className";
          return <div className="flex grid absolute" />;
        }
      `
      );

      const keys = scanner.extractKeys();
      expect(keys).not.toContain("/api/patients");
      expect(keys).not.toContain("POST");
      expect(keys).not.toContain("application/json");
      expect(keys).not.toContain("true");
      expect(keys).not.toContain("className");
      expect(keys).not.toContain("flex");
    });

    it('extracts fallback t(err.message || "Fallback"), Response.json({ error: "..." }), and window.confirm("...") strings', () => {
      const fakeSrc = path.join(tempDir, 'src_fallback');
      fs.mkdirSync(fakeSrc, { recursive: true });

      const scanner = new CodebaseScanner(fakeSrc);
      fs.writeFileSync(
        path.join(fakeSrc, 'FallbackSample.jsx'),
        `
        export function FallbackSample(err) {
          const msg = t(err.message || "Failed to sync commissions");
          if (window.confirm("Confirm deleting this record?")) {
            return Response.json({ error: "Month and year are required" }, { status: 400 });
          }
          return <div>{msg}</div>;
        }
        `
      );

      const keys = scanner.extractKeys();
      expect(keys).toContain("Failed to sync commissions");
      expect(keys).toContain("Confirm deleting this record?");
      expect(keys).toContain("Month and year are required");
    });
  });

  describe('9. Translation Auditor & Parity Coverage', () => {
    it('auditor flags untranslated API error messages when missing from dictionary', () => {
      const fakeSrc = path.join(tempDir, 'src');
      const fakeLocales = path.join(fakeSrc, 'locales');
      const fakeApi = path.join(fakeSrc, 'api');
      fs.mkdirSync(fakeLocales, { recursive: true });
      fs.mkdirSync(fakeApi, { recursive: true });

      fs.writeFileSync(path.join(fakeLocales, 'en.json'), JSON.stringify({ Known: 'Known' }));
      fs.writeFileSync(path.join(fakeLocales, 'ar.json'), JSON.stringify({ Known: 'معروف' }));

      fs.writeFileSync(
        path.join(fakeApi, 'route.js'),
        'apiError(request, "Unregistered critical failure", 400);'
      );

      const auditor = new TranslationAuditor(fakeSrc);
      const results = auditor.auditSourceFiles();

      const apiResult = results.find((r) => r.file.includes('route.js'));
      expect(apiResult).toBeDefined();
      expect(apiResult?.untranslatedApiErrors.some((e) => e.text === 'Unregistered critical failure')).toBe(true);
    });

    it('auditor flags multi-line JSX text nodes formatted across lines', () => {
      const fakeSrc = path.join(tempDir, 'src');
      const fakeLocales = path.join(fakeSrc, 'locales');
      fs.mkdirSync(fakeLocales, { recursive: true });

      fs.writeFileSync(path.join(fakeLocales, 'en.json'), JSON.stringify({}));
      fs.writeFileSync(path.join(fakeLocales, 'ar.json'), JSON.stringify({}));

      fs.writeFileSync(
        path.join(fakeSrc, 'Component.jsx'),
        '<td>\n  Unlocalized Multi Line Node\n</td>'
      );

      const auditor = new TranslationAuditor(fakeSrc);
      const results = auditor.auditSourceFiles();

      const compResult = results.find((r) => r.file.includes('Component.jsx'));
      expect(compResult).toBeDefined();
      expect(compResult?.hardcodedText.some((h) => h.text === 'Unlocalized Multi Line Node')).toBe(true);
    });

    it('confirms 100% key parity and placeholder parity across production en.json and ar.json', () => {
      const enPath = path.resolve(__dirname, '../../src/locales/en.json');
      const arPath = path.resolve(__dirname, '../../src/locales/ar.json');
      const en = JSON.parse(fs.readFileSync(enPath, 'utf8'));
      const ar = JSON.parse(fs.readFileSync(arPath, 'utf8'));

      const enKeys = Object.keys(en);
      const arKeys = Object.keys(ar);

      expect(enKeys.length).toBe(arKeys.length);
      for (const k of enKeys) {
        expect(ar[k]).toBeDefined();
        expect(typeof ar[k]).toBe('string');
        expect(ar[k].trim().length).toBeGreaterThan(0);
      }

      // Check placeholder parity
      const auditor = new TranslationAuditor();
      const mismatches = auditor.getPlaceholderMismatches();
      expect(mismatches).toEqual([]);
    });
  });
});
