import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

const stringsInventory = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'docs/audit/strings-inventory.json'), 'utf8')
);

const en = JSON.parse(fs.readFileSync(path.join(webRoot, 'src/locales/en.json'), 'utf8'));
const ar = JSON.parse(fs.readFileSync(path.join(webRoot, 'src/locales/ar.json'), 'utf8'));

const findings = [];

// 1. Missing keys / identical Arabic to English
for (const item of stringsInventory.arIdenticalToEn) {
  // Flag non-brand identical Arabic
  if (!['Dream Dental', 'CAD/CAM', 'FDI', 'PDF', 'PNG', 'JPEG', 'DICOM'].includes(item.value)) {
    findings.push({
      id: `I18N-IDENTICAL-AR-EN-${item.key.slice(0, 30).replace(/[^a-zA-Z0-9]/g, '-')}`,
      category: 'LOCALIZATION',
      severity: 'LOW',
      status: 'CONFIRMED',
      file: 'apps/web/src/locales/ar.json',
      description: `Arabic translation is identical to English: "${item.key}" => "${item.value}".`,
      evidence: `In ar.json, key "${item.key}" has untranslated English text "${item.value}".`,
      fixSize: 'S',
    });
  }
}

// 2. Unwrapped raw strings in UI
for (const raw of stringsInventory.rawHardcodedStrings) {
  // Ignore short punctuation, icons, numbers
  if (raw.text.length > 2 && !/^[0-9\s:.,/%$-]+$/.test(raw.text)) {
    findings.push({
      id: `I18N-RAW-TEXT-${path.basename(raw.file)}-L${raw.line}`,
      category: 'LOCALIZATION',
      severity: 'LOW',
      status: 'CONFIRMED',
      file: `${raw.file}:${raw.line}`,
      description: `User-facing text not wrapped in t(): "${raw.text}" (${raw.context}).`,
      evidence: `Hardcoded string "${raw.text}" rendered directly at ${raw.file}:${raw.line}.`,
      fixSize: 'S',
    });
  }
}

// 3. Scan for hardcoded currency "USD", hardcoded locale "en-US", or toLocaleString without locale
function getAllSourceFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'test' || entry.name === '__tests__') continue;
      files.push(...getAllSourceFiles(full));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      if (!entry.name.includes('.test.')) {
        files.push(full);
      }
    }
  }
  return files;
}

const allFiles = getAllSourceFiles(path.join(webRoot, 'src'));

const hardcodedFormatting = [];
const concatenationPatterns = [];
const rawEnumDisplay = [];

for (const file of allFiles) {
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');
  const lines = code.split('\n');

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;

    // Check "USD"
    if (line.includes('"USD"') || line.includes("'USD'")) {
      hardcodedFormatting.push({ file: relPath, line: lineNum, issue: 'Hard-coded currency "USD"' });
      findings.push({
        id: `I18N-HARDCODED-USD-${path.basename(relPath)}-L${lineNum}`,
        category: 'LOCALIZATION',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:${lineNum}`,
        description: 'Hard-coded currency code "USD" instead of clinic settings currency.',
        evidence: `Literal 'USD' found in ${relPath}:${lineNum}.`,
        fixSize: 'S',
      });
    }

    // Check "en-US"
    if (line.includes('"en-US"') || line.includes("'en-US'")) {
      // Ignore fallback inside time-service or i18n tooling
      if (!relPath.includes('time-service.js') && !relPath.includes('i18n')) {
        hardcodedFormatting.push({ file: relPath, line: lineNum, issue: 'Hard-coded locale "en-US"' });
        findings.push({
          id: `I18N-HARDCODED-LOCALE-${path.basename(relPath)}-L${lineNum}`,
          category: 'LOCALIZATION',
          severity: 'LOW',
          status: 'CONFIRMED',
          file: `${relPath}:${lineNum}`,
          description: 'Hard-coded locale "en-US" ignores active Arabic language context.',
          evidence: `Hardcoded "en-US" in ${relPath}:${lineNum}.`,
          fixSize: 'S',
        });
      }
    }

    // Check toLocaleString() without arguments
    if (/toLocaleString\s*\(\s*\)/.test(line)) {
      hardcodedFormatting.push({ file: relPath, line: lineNum, issue: 'toLocaleString() without locale argument' });
      findings.push({
        id: `I18N-TOLOCALESTRING-${path.basename(relPath)}-L${lineNum}`,
        category: 'LOCALIZATION',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:${lineNum}`,
        description: 'toLocaleString() called with no locale arguments, falling back to OS system locale.',
        evidence: `Call to toLocaleString() at ${relPath}:${lineNum}.`,
        fixSize: 'S',
      });
    }

    // Check raw enum display without t() or map (e.g. {order.status}, {item.status})
    if (/\{[a-zA-Z_]+\.(status|state_type|employment_type)\}/.test(line)) {
      rawEnumDisplay.push({ file: relPath, line: lineNum, code: line.trim() });
      findings.push({
        id: `I18N-RAW-ENUM-${path.basename(relPath)}-L${lineNum}`,
        category: 'LOCALIZATION',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:${lineNum}`,
        description: 'Raw database enum value rendered directly to user without translation.',
        evidence: `Pattern like {order.status} rendered in JSX without t() at ${relPath}:${lineNum}.`,
        fixSize: 'S',
      });
    }

    // Check string concatenation with t() that breaks RTL or grammar: e.g. t(...) + " " + ...
    if (/t\([^)]+\)\s*\+\s*['"`]/.test(line) || /['"`]\s*\+\s*t\(/.test(line)) {
      concatenationPatterns.push({ file: relPath, line: lineNum, code: line.trim() });
      findings.push({
        id: `I18N-STRING-CONCAT-${path.basename(relPath)}-L${lineNum}`,
        category: 'LOCALIZATION',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:${lineNum}`,
        description: 'String built by concatenation with t() that breaks grammar or RTL bi-directional order.',
        evidence: `Concatenation with t() at ${relPath}:${lineNum}: "${line.trim()}".`,
        fixSize: 'S',
      });
    }
  });
}

// 4. Server error messages displayed in English only
// Find client components calling toast.error(err.message) or showing server error
const serverErrorsDisplayed = [];
for (const file of allFiles) {
  if (file.includes('/src/app/api/')) continue;
  const code = fs.readFileSync(file, 'utf8');
  const relPath = path.relative(projectRoot, file).replace(/\\/g, '/');
  const lines = code.split('\n');
  lines.forEach((line, idx) => {
    if (line.includes('toast.error(') && (line.includes('err.message') || line.includes('error.message') || line.includes('data.error'))) {
      serverErrorsDisplayed.push({ file: relPath, line: idx + 1, code: line.trim() });
      findings.push({
        id: `I18N-SERVER-ERROR-TOAST-${path.basename(relPath)}-L${idx + 1}`,
        category: 'LOCALIZATION',
        severity: 'LOW',
        status: 'CONFIRMED',
        file: `${relPath}:${idx + 1}`,
        description: 'Raw English server error message passed directly to toast.error() without localization.',
        evidence: `Displays un-localized server error message at ${relPath}:${idx + 1}: "${line.trim()}".`,
        fixSize: 'S',
      });
    }
  });
}

const output = {
  hardcodedFormatting,
  concatenationPatterns,
  rawEnumDisplay,
  serverErrorsDisplayed,
  findings,
};

fs.writeFileSync(
  path.join(projectRoot, 'docs/audit/pass4-strings-results.json'),
  JSON.stringify(output, null, 2)
);

console.log(`Pass 4 Strings & Localization audit complete. Total findings: ${findings.length}`);
console.log(`Hardcoded formatting occurrences: ${hardcodedFormatting.length}`);
console.log(`String concatenation patterns: ${concatenationPatterns.length}`);
console.log(`Raw enum displays: ${rawEnumDisplay.length}`);
console.log(`Raw server error toast displays: ${serverErrorsDisplayed.length}`);
