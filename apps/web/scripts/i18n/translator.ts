import fs from 'node:fs';
import path from 'node:path';
import { GoogleCloudAuthenticator } from './authenticator.js';
import { TokenMasker } from './token-masker.js';

export interface TranslationItem {
  key: string;
  sourceText: string;
}

export interface TranslationResult {
  key: string;
  sourceText: string;
  translatedText?: string;
  error?: string;
}

export interface TranslatorOptions {
  authenticator?: GoogleCloudAuthenticator;
  credentialsPath?: string;
  glossaryResource?: string;
  batchSize?: number;
}

export class GoogleCloudTranslator {
  private authenticator: GoogleCloudAuthenticator;
  private glossaryResource?: string;
  private batchSize: number;
  private dentalGlossary: Record<string, string> = {};

  constructor(options: TranslatorOptions = {}) {
    this.authenticator =
      options.authenticator ||
      new GoogleCloudAuthenticator(options.credentialsPath);
    this.glossaryResource =
      options.glossaryResource || process.env.GOOGLE_TRANSLATION_GLOSSARY;
    this.batchSize = options.batchSize || 50;
    this.loadDentalGlossary();
  }

  private loadDentalGlossary(): void {
    try {
      const glossaryPath = path.resolve(__dirname, 'dental-glossary.json');
      if (fs.existsSync(glossaryPath)) {
        this.dentalGlossary = JSON.parse(fs.readFileSync(glossaryPath, 'utf8'));
      }
    } catch {
      this.dentalGlossary = {};
    }
  }

  public getAuthenticator(): GoogleCloudAuthenticator {
    return this.authenticator;
  }

  /**
   * Translate a batch of items from English to Arabic.
   */
  public async translateBatch(items: TranslationItem[]): Promise<TranslationResult[]> {
    if (items.length === 0) return [];

    const results: TranslationResult[] = [];
    const itemsToApi: { item: TranslationItem; index: number; maskedText: string; tokens: string[] }[] = [];

    // Check local dental glossary for exact matches first
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const trimmedSource = item.sourceText.trim();

      if (this.dentalGlossary[trimmedSource]) {
        results.push({
          key: item.key,
          sourceText: item.sourceText,
          translatedText: this.dentalGlossary[trimmedSource],
        });
      } else {
        const { maskedText, tokens } = TokenMasker.mask(item.sourceText);
        itemsToApi.push({ item, index: i, maskedText, tokens });
      }
    }

    if (itemsToApi.length === 0) {
      return results;
    }

    const projectId = this.authenticator.getProjectId();
    const token = await this.authenticator.getAccessToken();

    // Process in chunks of batchSize
    for (let chunkStart = 0; chunkStart < itemsToApi.length; chunkStart += this.batchSize) {
      const chunk = itemsToApi.slice(chunkStart, chunkStart + this.batchSize);
      const contents = chunk.map((c) => c.maskedText);

      try {
        const requestBody: any = {
          contents,
          targetLanguageCode: 'ar',
          sourceLanguageCode: 'en',
          mimeType: 'text/html',
        };

        if (this.glossaryResource) {
          requestBody.glossaryConfig = {
            glossary: this.glossaryResource,
            ignoreCase: true,
          };
        }

        const endpoint = `https://translation.googleapis.com/v3/projects/${projectId}:translateText`;
        const response = await this.fetchWithRetry(endpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        });

        if (!response.ok) {
          const errData: any = await response.json().catch(() => ({}));
          const errMsg = errData.error?.message || response.statusText;
          throw new Error(`Cloud Translation API error (${response.status}): ${errMsg}`);
        }

        const data: any = await response.json();
        const apiTranslations: Array<{ translatedText: string }> =
          data.translations || [];

        if (apiTranslations.length !== chunk.length) {
          throw new Error(
            `Cloud Translation returned ${apiTranslations.length} translations for ${chunk.length} inputs.`
          );
        }

        for (let i = 0; i < chunk.length; i++) {
          const rawTranslated = apiTranslations[i].translatedText;
          const unmasked = TokenMasker.unmask(rawTranslated, chunk[i].tokens);

          results.push({
            key: chunk[i].item.key,
            sourceText: chunk[i].item.sourceText,
            translatedText: unmasked,
          });
        }
      } catch (err: any) {
        // Record failure for this entire chunk
        for (const c of chunk) {
          results.push({
            key: c.item.key,
            sourceText: c.item.sourceText,
            error: err.message,
          });
        }
      }
    }

    return results;
  }

  private async fetchWithRetry(url: string, options: RequestInit, retries = 3): Promise<Response> {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, options);
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
          return res;
        }
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, attempt * 1000));
        } else {
          return res;
        }
      } catch (err) {
        if (attempt >= retries) throw err;
        await new Promise((r) => setTimeout(r, attempt * 1000));
      }
    }
    throw new Error('Fetch failed after maximum retries');
  }
}
