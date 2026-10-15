import fs from 'node:fs';
import path from 'node:path';

export class CodebaseScanner {
  private srcDir: string;

  constructor(srcDir?: string) {
    this.srcDir = srcDir || path.resolve(__dirname, '..', '..', 'src');
  }

  /**
   * Recursively walks the source directory and returns all source files.
   */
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
        file === '.cache'
      ) {
        continue;
      }

      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat && stat.isDirectory()) {
        results = results.concat(this.walk(fullPath));
      } else if (
        /\.(jsx?|tsx?)$/.test(file) &&
        !file.includes('.test.') &&
        !file.includes('.spec.')
      ) {
        results.push(fullPath);
      }
    }
    return results;
  }

  /**
   * Validates whether an extracted string is genuine user-facing text
   * rather than an identifier, URL, code keyword, or CSS token.
   */
  private isValidKey(raw: string | undefined): boolean {
    if (!raw) return false;
    const k = raw.trim();
    if (k.length < 2) return false;
    if (k.includes('${') || k.startsWith('//') || k.startsWith('/*')) return false;
    if (/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)$/i.test(k)) return false;
    if (/^(application\/json|text\/plain|multipart\/form-data)/i.test(k)) return false;
    if (/^(true|false|null|undefined|NaN)$/i.test(k)) return false;
    if (/^(className|style|id|key|ref|onChange|onClick|type|name|value)$/.test(k)) return false;
    if (/^[a-z0-9_-]+:[a-z0-9_-]+$/i.test(k)) return false;
    if (/^\/[a-z0-9_/-]+$/i.test(k)) return false;
    if (/^[0-9.,\s%#$*+-]+$/.test(k)) return false;
    return /[a-zA-Z]{2,}/.test(k);
  }

  /**
   * Normalizes an extracted key by unescaping quotes and trimming whitespace.
   */
  private cleanKey(raw: string): string {
    return raw.replace(/\\"/g, '"').replace(/\\'/g, "'").trim();
  }

  /**
   * Extracts static string literals passed to t(...) calls, API error handlers,
   * validation exceptions, toasts, navigation structures, and mapped table headers.
   */
  public extractKeys(): string[] {
    const files = this.walk(this.srcDir);
    const keys = new Set<string>();

    const patterns = [
      // 1. Standard, multi-line, and fallback t(...) calls (including t(err.message || "Fallback"))
      /\bt\(\s*(?:[a-zA-Z0-9_?.()\[\]\s]+\|\|\s*)*(["'])((?:\\.|(?!\1)[\s\S])*?)\1\s*[\),]/g,
      /\bt\(\s*(?:[a-zA-Z0-9_?.()\[\]\s]+\|\|\s*)*`([^`$]+)`\s*[\),]/g,

      // 2. API error helpers (apiError, createApiErrorResponse, localizeMessage, Response.json({ error: "..." }))
      /\b(?:apiError|createApiErrorResponse)\s*\(\s*[^,]+?,\s*(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,
      /\b(?:apiError|createApiErrorResponse)\s*\(\s*[^,]+?,\s*`([^`$]+)`/g,
      /\blocalizeMessage\s*\(\s*(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,
      /\blocalizeMessage\s*\(\s*`([^`$]+)`/g,
      /\bResponse\.json\(\s*\{\s*error:\s*(?:[a-zA-Z0-9_?.()\[\]\s]+\|\|\s*)*(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,

      // 3. Domain validation errors & browser dialogs (confirm / alert)
      /\bnew\s+LabOrderValidationError\(\s*(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,
      /\bnew\s+LabOrderValidationError\(\s*`([^`$]+)`/g,
      /\b(?:window\.)?(?:confirm|alert)\(\s*(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,

      // 4. Toast notifications & showToast
      /\btoast\.(?:error|success|info|warning)\(\s*(?:(?:[a-zA-Z0-9_?.()\[\]\s]+\|\|\s*)*)(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,
      /\bshowToast\(\s*(?:t\(\s*)?(["'])((?:\\.|(?!\1)[\s\S])*?)\1/g,

      // 5. Navigation labels (e.g. label: "Dashboard")
      /\blabel:\s*(["'])([A-Z][a-zA-Z0-9\s/&()\-–—]+)\1/g,

      // 6. Route page title maps (e.g. "/dashboard": "Dashboard")
      /["']\/[a-zA-Z0-9_\/-]+["']\s*:\s*(["'])([A-Z][a-zA-Z0-9\s/&()\-–—]+)\1/g,
    ];

    const arrayMapRegex = /\[([^\[\]]+)\]\s*\.map\s*\(\s*(?:\(?\s*([a-zA-Z0-9_]+))[\s\S]*?=>/g;

    for (const file of files) {
      try {
        const content = fs.readFileSync(file, 'utf8');

        for (const pattern of patterns) {
          pattern.lastIndex = 0;
          let match: RegExpExecArray | null;
          while ((match = pattern.exec(content)) !== null) {
            const raw = match[2] !== undefined ? match[2] : match[1];
            if (this.isValidKey(raw)) {
              keys.add(this.cleanKey(raw));
            }
          }
        }

        // Extract array literals mapped to t(item)
        arrayMapRegex.lastIndex = 0;
        let arrMatch: RegExpExecArray | null;
        while ((arrMatch = arrayMapRegex.exec(content)) !== null) {
          const rawArray = arrMatch[1];
          const paramName = arrMatch[2];
          const mapStart = arrMatch.index + arrMatch[0].length;
          const mapBodyChunk = content.slice(mapStart, mapStart + 600);
          if (new RegExp(`\\bt\\(\\s*${paramName}\\s*\\)`).test(mapBodyChunk)) {
            const items = rawArray.match(/(["'])(.+?)\1/g) || [];
            for (const item of items) {
              const unquoted = item.slice(1, -1);
              if (this.isValidKey(unquoted)) {
                keys.add(this.cleanKey(unquoted));
              }
            }
          }
        }
      } catch (err: any) {
        console.warn(`[Scanner Warning] Failed to read ${file}: ${err.message}`);
      }
    }

    return Array.from(keys).sort();
  }
}
