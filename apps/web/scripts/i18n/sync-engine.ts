import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { I18nMetadata, SyncOptions, SyncReport } from './types.js';
import { GoogleCloudTranslator, type TranslationItem } from './translator.js';
import { CodebaseScanner } from './scanner.js';

export class I18nSyncEngine {
  private localesDir: string;
  private enJsonPath: string;
  private arJsonPath: string;
  private metaJsonPath: string;
  private options: SyncOptions;
  private translator?: GoogleCloudTranslator;

  constructor(options: SyncOptions = {}, localesDir?: string) {
    this.options = options;
    this.localesDir =
      localesDir || path.resolve(__dirname, '..', '..', 'src', 'locales');
    this.enJsonPath = path.join(this.localesDir, 'en.json');
    this.arJsonPath = path.join(this.localesDir, 'ar.json');
    this.metaJsonPath = path.join(this.localesDir, 'ar.meta.json');
  }

  public setTranslator(translator: GoogleCloudTranslator): void {
    this.translator = translator;
  }

  public getTranslator(): GoogleCloudTranslator {
    if (!this.translator) {
      this.translator = new GoogleCloudTranslator({
        credentialsPath: this.options.credentialsPath,
        glossaryResource: this.options.glossaryResource,
      });
    }
    return this.translator;
  }

  public computeHash(text: string): string {
    return crypto.createHash('sha256').update(text.trim(), 'utf8').digest('hex');
  }

  public loadJson<T>(filePath: string, fallback: T): T {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
      }
    } catch (err: any) {
      console.warn(`[SyncEngine] Warning reading "${filePath}": ${err.message}. Using fallback.`);
    }
    return fallback;
  }

  public saveJson(filePath: string, data: any): void {
    const parent = path.dirname(filePath);
    if (!fs.existsSync(parent)) {
      fs.mkdirSync(parent, { recursive: true });
    }
    const formatted = JSON.stringify(data, null, 2) + '\n';
    const tmpPath = `${filePath}.tmp.${Date.now()}`;
    fs.writeFileSync(tmpPath, formatted, 'utf8');
    fs.renameSync(tmpPath, filePath);
  }

  /**
   * Run the full translation synchronization pipeline.
   */
  public async sync(): Promise<SyncReport> {
    const enDict = this.loadJson<Record<string, string>>(this.enJsonPath, {});
    const arDict = this.loadJson<Record<string, string>>(this.arJsonPath, {});
    const meta: I18nMetadata = this.loadJson<I18nMetadata>(this.metaJsonPath, {
      version: 1,
      sourceLocale: 'en',
      targetLocale: 'ar',
      entries: {},
    });

    if (!meta.entries) {
      meta.entries = {};
    }

    // 1. Scan codebase for static UI keys if scan option is enabled
    if (this.options.scan) {
      const scanner = new CodebaseScanner();
      const codeKeys = scanner.extractKeys();
      let addedFromCode = 0;
      for (const key of codeKeys) {
        if (!(key in enDict)) {
          enDict[key] = key;
          addedFromCode++;
        }
      }
      if (addedFromCode > 0 && !this.options.dryRun) {
        console.log(`[i18n:sync] Added ${addedFromCode} static UI strings discovered in code to en.json`);
      }
    }

    // Ensure all existing keys in arDict are represented in enDict
    for (const key of Object.keys(arDict)) {
      if (!(key in enDict)) {
        enDict[key] = key;
      }
    }

    const totalSourceKeys = Object.keys(enDict).length;
    const itemsToTranslate: TranslationItem[] = [];
    let cacheHits = 0;
    let staleKeys = 0;
    let missingKeys = 0;

    // 2. Identify Cache Hits, Stale Translations, and Missing Keys
    for (const [key, sourceText] of Object.entries(enDict)) {
      const currentHash = this.computeHash(sourceText);
      const existingAr = arDict[key];
      const existingMeta = meta.entries[key];

      if (this.options.force) {
        itemsToTranslate.push({ key, sourceText });
        continue;
      }

      if (existingAr && typeof existingAr === 'string' && existingAr.trim().length > 0) {
        if (existingMeta && existingMeta.sourceHash === currentHash) {
          // Valid cache hit: source text is unchanged
          cacheHits++;
        } else if (!existingMeta) {
          // Existing translation in ar.json without metadata: bootstrap metadata and preserve translation
          meta.entries[key] = {
            sourceHash: currentHash,
            sourceText,
            translatedAt: new Date().toISOString(),
            method: 'cached',
          };
          cacheHits++;
        } else {
          // Hash mismatch: English source text changed, translation is stale
          staleKeys++;
          itemsToTranslate.push({ key, sourceText });
        }
      } else {
        // Missing translation
        missingKeys++;
        itemsToTranslate.push({ key, sourceText });
      }
    }

    const report: SyncReport = {
      totalSourceKeys,
      cacheHits,
      missingKeys,
      staleKeys,
      translatedCount: 0,
      failedCount: 0,
      unresolvedKeys: [],
      dryRun: !!this.options.dryRun,
    };

    if (this.options.verbose || this.options.dryRun) {
      console.log(`\n--- DreamDental i18n Sync Summary ---`);
      console.log(`Canonical English Keys: ${totalSourceKeys}`);
      console.log(`Cache Hits (Unchanged): ${cacheHits}`);
      console.log(`Missing in Arabic:      ${missingKeys}`);
      console.log(`Stale (Source Changed): ${staleKeys}`);
      console.log(`Pending Translation:    ${itemsToTranslate.length}`);
    }

    // 3. Dry-Run early return
    if (this.options.dryRun) {
      if (itemsToTranslate.length > 0) {
        console.log(`\n[Dry Run] The following keys would be translated via Google Cloud:`);
        itemsToTranslate.slice(0, 20).forEach((item) => {
          console.log(`  - "${item.key}": "${item.sourceText}"`);
        });
        if (itemsToTranslate.length > 20) {
          console.log(`  ... and ${itemsToTranslate.length - 20} more keys.`);
        }
      } else {
        console.log('\n[Dry Run] All Arabic translations are up to date! 100% cache hit.');
      }
      return report;
    }

    // If no translations needed, save updated metadata if modified and return
    if (itemsToTranslate.length === 0) {
      meta.lastSync = new Date().toISOString();
      this.saveJson(this.enJsonPath, enDict);
      this.saveJson(this.metaJsonPath, meta);
      return report;
    }

    // 4. Authenticate and translate missing/stale keys
    const translator = this.getTranslator();
    const auth = translator.getAuthenticator();

    console.log(`\n[i18n:sync] Authenticating Google Cloud Translation for project "${auth.getProjectId()}"...`);
    await auth.verifyPermissions();
    console.log(`[i18n:sync] Permission verified! Translating ${itemsToTranslate.length} missing/stale keys...`);

    const results = await translator.translateBatch(itemsToTranslate);

    for (const res of results) {
      if (res.translatedText && !res.error) {
        arDict[res.key] = res.translatedText;
        meta.entries[res.key] = {
          sourceHash: this.computeHash(res.sourceText),
          sourceText: res.sourceText,
          translatedAt: new Date().toISOString(),
          method: 'google-cloud-v3',
          glossaryUsed: this.options.glossaryResource || null,
        };
        report.translatedCount++;
      } else {
        report.failedCount++;
        report.unresolvedKeys.push(res.key);
        console.error(`[Translation Failure] Failed to translate "${res.key}": ${res.error}`);
      }
    }

    // 5. Persist updated locale files and metadata atomically
    meta.lastSync = new Date().toISOString();
    this.saveJson(this.enJsonPath, enDict);
    this.saveJson(this.arJsonPath, arDict);
    this.saveJson(this.metaJsonPath, meta);

    console.log(`[i18n:sync] Translation complete: ${report.translatedCount} translated, ${report.failedCount} failed.`);
    if (report.unresolvedKeys.length > 0) {
      console.warn(`[i18n:sync] Unresolved keys retained in English fallback: ${report.unresolvedKeys.join(', ')}`);
    }

    return report;
  }
}
