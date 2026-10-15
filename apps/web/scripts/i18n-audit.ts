#!/usr/bin/env bun
import { TranslationAuditor } from './i18n/audit.js';

const auditor = new TranslationAuditor();

console.log('🔍 Auditing DreamDental application for missing translations...');

// 1. Check Missing Keys in ar.json
const missingKeys = auditor.getMissingKeys();
console.log(`\n1. Missing or empty keys in ar.json: ${missingKeys.length}`);
if (missingKeys.length > 0) {
  missingKeys.forEach((k) => console.log(`   - "${k}"`));
}

// 2. Check Placeholder Mismatches
const mismatches = auditor.getPlaceholderMismatches();
console.log(`\n2. Placeholder token mismatches: ${mismatches.length}`);
if (mismatches.length > 0) {
  mismatches.forEach((m) => {
    console.log(`   - "${m.key}": EN=[${m.enTokens.join(', ')}] vs AR=[${m.arTokens.join(', ')}]`);
  });
}

// 3. Check Hardcoded UI Strings in Components
const fileResults = auditor.auditSourceFiles();
console.log(`\n3. Files containing hardcoded UI text or untranslated messages: ${fileResults.length}`);

let totalHardcoded = 0;
let totalToasts = 0;
let totalApiErrors = 0;

for (const res of fileResults) {
  totalHardcoded += res.hardcodedText.length;
  totalToasts += res.untranslatedToasts.length;
  totalApiErrors += res.untranslatedApiErrors.length;
  console.log(`\n📄 ${res.file}:`);
  if (res.untranslatedApiErrors.length > 0) {
    console.log(`   [API Errors (${res.untranslatedApiErrors.length})]:`);
    res.untranslatedApiErrors.slice(0, 5).forEach((a) => console.log(`     L${a.line}: "${a.text}"`));
    if (res.untranslatedApiErrors.length > 5) console.log(`     ... and ${res.untranslatedApiErrors.length - 5} more`);
  }
  if (res.untranslatedToasts.length > 0) {
    console.log(`   [Toasts (${res.untranslatedToasts.length})]:`);
    res.untranslatedToasts.slice(0, 5).forEach((t) => console.log(`     L${t.line}: toast("${t.text}")`));
    if (res.untranslatedToasts.length > 5) console.log(`     ... and ${res.untranslatedToasts.length - 5} more`);
  }
  if (res.hardcodedText.length > 0) {
    console.log(`   [Hardcoded Text (${res.hardcodedText.length})]:`);
    res.hardcodedText.slice(0, 10).forEach((h) => console.log(`     L${h.line}: ${h.context}`));
    if (res.hardcodedText.length > 10) console.log(`     ... and ${res.hardcodedText.length - 10} more`);
  }
}

console.log(`\n========================================`);
console.log(`Total untranslated API errors: ${totalApiErrors}`);
console.log(`Total untranslated toasts:     ${totalToasts}`);
console.log(`Total hardcoded UI nodes:      ${totalHardcoded}`);
console.log(`Missing locale keys:           ${missingKeys.length}`);
console.log(`Placeholder mismatches:        ${mismatches.length}`);
console.log(`========================================`);
