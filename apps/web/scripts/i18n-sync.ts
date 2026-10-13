#!/usr/bin/env bun
import { I18nSyncEngine } from './i18n/sync-engine.js';
import type { SyncOptions } from './i18n/types.js';

function parseArgs(): SyncOptions {
  const args = process.argv.slice(2);
  const options: SyncOptions = {
    dryRun: false,
    force: false,
    scan: true, // Default to true to keep en.json up to date with code
    verbose: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--no-scan') {
      options.scan = false;
    } else if (arg === '--scan') {
      options.scan = true;
    } else if (arg === '--verbose') {
      options.verbose = true;
    } else if (arg === '--credentials' && i + 1 < args.length) {
      options.credentialsPath = args[++i];
    } else if (arg === '--glossary' && i + 1 < args.length) {
      options.glossaryResource = args[++i];
    } else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    }
  }

  return options;
}

function printHelp(): void {
  console.log(`
DreamDental Google Cloud Translation Synchronization CLI
Usage:
  bun run i18n:sync [options]

Options:
  --dry-run             Analyze locale files and report diffs without calling API or modifying files.
  --credentials <path>  Path to Google Cloud service account JSON key file.
                        Defaults to GOOGLE_APPLICATION_CREDENTIALS or local development path.
  --glossary <id>       Google Cloud Translation API v3 glossary resource name.
  --force               Force re-translation of all keys even if source hash matches.
  --no-scan             Do not scan codebase for new static t("...") keys.
  --verbose             Show detailed progress for each key.
  --help, -h            Show this help message.

Examples:
  bun run i18n:sync --dry-run
  bun run i18n:sync
  bun run i18n:sync --credentials C:\\keys\\my-key.json
`);
}

async function main(): Promise<void> {
  const options = parseArgs();

  console.log('🌐 DreamDental Localization — Google Cloud Translation Sync');
  console.log(`Mode: ${options.dryRun ? 'DRY-RUN (Inspection only)' : 'LIVE SYNC'}`);

  try {
    const engine = new I18nSyncEngine(options);
    const report = await engine.sync();

    console.log('\n========================================');
    console.log('✅ Synchronization Summary:');
    console.log(`- Canonical English Keys: ${report.totalSourceKeys}`);
    console.log(`- Unchanged (Cache Hits): ${report.cacheHits}`);
    console.log(`- Missing Keys:           ${report.missingKeys}`);
    console.log(`- Stale Keys:             ${report.staleKeys}`);
    if (!report.dryRun) {
      console.log(`- Translated via Google:  ${report.translatedCount}`);
      console.log(`- Failed Translations:    ${report.failedCount}`);
    }
    console.log('========================================');

    if (report.failedCount > 0) {
      console.error(`\n⚠️  Completed with ${report.failedCount} failed translations.`);
      process.exit(1);
    }

    process.exit(0);
  } catch (err: any) {
    console.error(`\n❌ [Fatal Error] i18n:sync failed: ${err.message}`);
    process.exit(1);
  }
}

main();
