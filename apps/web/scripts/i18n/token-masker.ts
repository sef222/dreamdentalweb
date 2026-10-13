export interface MaskedResult {
  maskedText: string;
  tokens: string[];
}

export class TokenMasker {
  // Regex to detect placeholders, formatting tokens, and HTML tags
  private static readonly TOKEN_PATTERN =
    /(?:<[^>]+>|\{\{[^}]+\}\}|\{[a-zA-Z0-9_]+(?::[^}]*)?\}|\{\d+\}|%(?:\d+\$)?[+-]?\d*(?:\.\d+)?[a-zA-Z%])/g;

  /**
   * Masks tokens and placeholders into protected HTML elements that Google Cloud Translation respects.
   */
  public static mask(text: string): MaskedResult {
    if (!text || typeof text !== 'string') {
      return { maskedText: text || '', tokens: [] };
    }

    const tokens: string[] = [];
    const maskedText = text.replace(this.TOKEN_PATTERN, (match) => {
      const idx = tokens.length;
      tokens.push(match);
      return `<span translate="no" class="notranslate" id="ddtok_${idx}">${this.escapeXml(match)}</span>`;
    });

    return { maskedText, tokens };
  }

  /**
   * Unmasks and restores the protected tokens back to their original forms.
   */
  public static unmask(translatedText: string, tokens: string[]): string {
    if (!translatedText || tokens.length === 0) {
      return this.decodeHtmlEntities(translatedText || '');
    }

    let result = translatedText;

    // Restore each token by id
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const idPattern = new RegExp(
        `<span[^>]*id=["']ddtok_${i}["'][^>]*>[\\s\\S]*?<\\/span>`,
        'gi'
      );
      if (idPattern.test(result)) {
        result = result.replace(idPattern, () => token);
      } else {
        // Fallback: check if span tag was stripped or modified but token text remained
        const contentPattern = new RegExp(
          `<span[^>]*translate=["']no["'][^>]*>[\\s\\S]*?<\\/span>`,
          'i'
        );
        if (contentPattern.test(result)) {
          result = result.replace(contentPattern, () => token);
        }
      }
    }

    // Clean up any remaining loose wrapper spans
    result = result.replace(/<span[^>]*class=["']notranslate["'][^>]*>([\s\S]*?)<\/span>/gi, '$1');
    result = result.replace(/<span[^>]*translate=["']no["'][^>]*>([\s\S]*?)<\/span>/gi, '$1');

    // Decode HTML entities that the translation API might have encoded
    result = this.decodeHtmlEntities(result);

    // Verify token retention
    for (const token of tokens) {
      if (!result.includes(token)) {
        console.warn(`[Token Warning] Placeholder token "${token}" was not found in translated output: "${result}"`);
      }
    }

    return result;
  }

  private static escapeXml(unsafe: string): string {
    return unsafe
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private static decodeHtmlEntities(str: string): string {
    return str
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  }
}
