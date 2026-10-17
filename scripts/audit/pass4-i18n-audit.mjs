import fs from 'node:fs';
import path from 'node:path';

const stringsData = JSON.parse(fs.readFileSync(path.resolve('docs/audit/pass0-strings.json'), 'utf8'));

const findings = [
  {
    id: 'P4-001',
    pass: 4,
    severity: 'low',
    status: 'open',
    category: 'i18n',
    file: 'apps/web/src/utils/i18n.js',
    line: 1,
    role: 'all (Arabic locale)',
    title: `${stringsData.summary.missingTKeysCount} t(...) Keys Used Across Pages Lack Exact Entries in Arabic Dictionary`,
    description: `Static scan of all ${stringsData.summary.totalPagesScanned} UI pages found ${stringsData.summary.totalTKeysUsed} distinct t("...") keys, of which ${stringsData.summary.translatedTKeysCount} are present in apps/web/src/utils/i18n.js (${stringsData.summary.totalI18nDictionaryKeys} total dictionary entries) and ${stringsData.summary.missingTKeysCount} keys fall back to English in Arabic mode.`,
    reproduction: 'Switch language to Arabic (العربية) and visit pages containing untranslated t(...) keys such as /patients/[id], /financial, /treatment-plans, and /payroll.',
    impact: 'Mixed English/Arabic labels on secondary modals and status messages when using the app in Arabic.',
    recommended_fix: 'Add Arabic translations for the remaining 101 t(...) keys in apps/web/src/utils/i18n.js.'
  },
  {
    id: 'P4-002',
    pass: 4,
    severity: 'low',
    status: 'open',
    category: 'i18n',
    file: 'apps/web/src/app/financial/page.jsx',
    line: 280,
    role: 'all (Arabic locale)',
    title: `${stringsData.summary.totalHardcodedCandidates} Hardcoded JSX Text/Placeholder/Toast Strings Bypass t(...)`,
    description: `Across the 29 route pages, ${stringsData.summary.totalHardcodedCandidates} user-visible strings (JSX text nodes, input placeholders, and error/toast literals such as "Record Payment" at financial/page.jsx:922 or "Successfully synced ... new commission(s)!" at payroll/page.jsx:86) are hardcoded in English without calling t(...).`,
    reproduction: 'Switch language to Arabic and inspect action buttons on /financial ("Record Payment") or sync toasts on /payroll.',
    impact: 'Hardcoded English text remains untranslated even when i18n.js is updated.',
    recommended_fix: 'Wrap remaining user-facing JSX strings, placeholders, and toast notifications in t(...) and add their Arabic equivalents to apps/web/src/utils/i18n.js.'
  }
];

const resolvedFindings = [
  {
    id: 'P4-RES-001',
    pass: 4,
    severity: 'medium',
    status: 'resolved',
    category: 'i18n',
    file: 'apps/web/src/utils/i18n.js',
    line: 1,
    title: 'Arabic Dictionary Expanded From 735 to 1,093 Entries Covering Core Clinical and Financial Flows',
    verification: `Confirmed resolved in apps/web/src/utils/i18n.js (${stringsData.summary.totalI18nDictionaryKeys} keys) and verified by apps/web/src/app/api/__tests__/localization-hardening.test.ts.`
  },
  {
    id: 'P4-RES-002',
    pass: 4,
    severity: 'medium',
    status: 'resolved',
    category: 'i18n',
    file: 'apps/web/src/app/api/utils/api-error.js',
    line: 119,
    title: 'API Error Responses Automatically Localize to Arabic When Accept-Language or x-language Is ar',
    verification: 'Confirmed resolved in apps/web/src/app/api/utils/api-error.js (lines 1-165) and verified in apps/web/src/app/api/__tests__/localization-hardening.test.ts.'
  },
  {
    id: 'P4-RES-003',
    pass: 4,
    severity: 'low',
    status: 'resolved',
    category: 'ui_ux',
    file: 'apps/web/src/utils/currency.js',
    line: 1,
    title: 'useCurrency Hook Caches Settings and Supports Locale-Aware Formatting Without Duplicate Fetches',
    verification: 'Confirmed resolved in apps/web/src/utils/currency.js and verified in apps/web/src/utils/__tests__/currency-performance.test.jsx.'
  }
];

fs.writeFileSync(
  path.resolve('docs/audit/pass4-findings.json'),
  JSON.stringify({ findings, resolvedFindings }, null, 2)
);
fs.writeFileSync(
  path.resolve('docs/audit/pass4-i18n-findings.json'),
  JSON.stringify({ findings, resolvedFindings, summary: stringsData.summary }, null, 2)
);
console.log(`Pass 4 findings recorded: ${findings.length} open, ${resolvedFindings.length} resolved`);
