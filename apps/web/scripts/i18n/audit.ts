import fs from 'node:fs';
import path from 'node:path';

interface AuditResult {
  file: string;
  hardcodedText: Array<{ line: number; text: string; context: string }>;
  untranslatedToasts: Array<{ line: number; text: string }>;
}

export class TranslationAuditor {
  private srcDir: string;
  private enJson: Record<string, string>;
  private arJson: Record<string, string>;

  constructor(srcDir?: string) {
    this.srcDir = srcDir || path.resolve(__dirname, '..', '..', 'src');
    const localesDir = path.join(this.srcDir, 'locales');
    this.enJson = JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8'));
    this.arJson = JSON.parse(fs.readFileSync(path.join(localesDir, 'ar.json'), 'utf8'));
  }

  public getMissingKeys(): string[] {
    return Object.keys(this.enJson).filter(
      (k) => !(k in this.arJson) || !this.arJson[k] || this.arJson[k].trim() === ''
    );
  }

  public getPlaceholderMismatches(): Array<{ key: string; enTokens: string[]; arTokens: string[] }> {
    const mismatches: Array<{ key: string; enTokens: string[]; arTokens: string[] }> = [];
    const tokenRegex = /(?:\{\{[^}]+\}\}|\{[a-zA-Z0-9_]+(?::[^}]*)?\}|\{\d+\}|%(?:\d+\$)?[+-]?\d*(?:\.\d+)?[a-zA-Z%])/g;

    for (const [key, enVal] of Object.entries(this.enJson)) {
      const arVal = this.arJson[key];
      if (!arVal) continue;

      const enTokens = (enVal.match(tokenRegex) || []).sort();
      const arTokens = (arVal.match(tokenRegex) || []).sort();

      if (enTokens.length !== arTokens.length || enTokens.some((t, i) => t !== arTokens[i])) {
        mismatches.push({ key, enTokens, arTokens });
      }
    }
    return mismatches;
  }

  public auditSourceFiles(): AuditResult[] {
    const results: AuditResult[] = [];
    const files = this.walk(this.srcDir);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split(/\r?\n/);
      const hardcodedText: Array<{ line: number; text: string; context: string }> = [];
      const untranslatedToasts: Array<{ line: number; text: string }> = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNum = i + 1;

        // Skip import lines, comments, console, and log lines
        if (/^\s*(import\s|\/\/|\/\*|\*|console\.)/.test(line)) continue;

        // 1. Check toast calls without t()
        const toastMatch = /toast\.(?:error|success|info|warning)\(\s*(["'])(.+?)\1/g;
        let tm: RegExpExecArray | null;
        while ((tm = toastMatch.exec(line)) !== null) {
          const msg = tm[2].trim();
          if (msg && !msg.startsWith('t(') && !/^[0-9\s.,!?:;_-]+$/.test(msg)) {
            untranslatedToasts.push({ line: lineNum, text: msg });
          }
        }

        // 2. Check placeholder="..." or title="..." or label="..." without t(...)
        const attrMatch = /(?:placeholder|title|aria-label)\s*=\s*(["'])(.+?)\1/g;
        let am: RegExpExecArray | null;
        while ((am = attrMatch.exec(line)) !== null) {
          const val = am[2].trim();
          if (
            val &&
            !val.startsWith('{') &&
            !val.startsWith('/') &&
            !/^(text|button|submit|checkbox|radio|hidden|password|number|date|email|tel)$/i.test(val) &&
            /[a-zA-Z]{2,}/.test(val)
          ) {
            hardcodedText.push({ line: lineNum, text: val, context: `attr: ${val}` });
          }
        }

        // 3. Check JSX text nodes: >Text<
        const jsxTextMatch = />\s*([A-Za-z][A-Za-z0-9\s.,!?:;()/'"#-]{2,})\s*</g;
        let jm: RegExpExecArray | null;
        while ((jm = jsxTextMatch.exec(line)) !== null) {
          const txt = jm[1].trim();
          // Filter out CSS/JS identifiers, tags, and code
          if (
            txt &&
            !/^(true|false|null|undefined|className|style|id|key|ref|onChange|onClick|hidden|relative|absolute|flex|grid|block)$/i.test(txt) &&
            !/^[0-9.,\s]+$/.test(txt) &&
            txt.length > 2
          ) {
            hardcodedText.push({ line: lineNum, text: txt, context: `jsx: >${txt}<` });
          }
        }
      }

      if (hardcodedText.length > 0 || untranslatedToasts.length > 0) {
        results.push({
          file: path.relative(this.srcDir, file),
          hardcodedText,
          untranslatedToasts,
        });
      }
    }

    return results;
  }

  private walk(dir: string): string[] {
    let results: string[] = [];
    if (!fs.existsSync(dir)) return results;

    const list = fs.readdirSync(dir);
    for (const file of list) {
      if (
        file === 'node_modules' ||
        file === '.vitest' ||
        file === 'build' ||
        file === '.react-router' ||
        file === '__create' ||
        file === 'api' // Skip server backend API routes
      ) {
        continue;
      }

      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        results = results.concat(this.walk(fullPath));
      } else if (
        /\.(jsx|tsx)$/.test(file) &&
        !file.includes('.test.') &&
        !file.includes('.spec.')
      ) {
        results.push(fullPath);
      }
    }
    return results;
  }
}
