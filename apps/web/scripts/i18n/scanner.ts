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
   * Extracts static string literals passed to t(...) calls.
   */
  public extractKeys(): string[] {
    const files = this.walk(this.srcDir);
    const keys = new Set<string>();

    const patterns = [
      /\bt\(\s*(["'])(.*?)\1\s*[\),]/g,
      /\bt\(\s*`([^`$\r\n]+)`\s*[\),]/g,
    ];

    for (const file of files) {
      try {
        const content = fs.readFileSync(file, 'utf8');
        for (const pattern of patterns) {
          pattern.lastIndex = 0;
          let match: RegExpExecArray | null;
          while ((match = pattern.exec(content)) !== null) {
            const rawKey = match[2] ? match[2].trim() : match[1]?.trim();
            if (rawKey && !rawKey.includes('${') && !rawKey.startsWith('//')) {
              keys.add(rawKey);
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
