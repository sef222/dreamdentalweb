import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { ServiceAccountCredentials } from './types.js';

export const DEFAULT_CREDENTIALS_PATH = 'C:\\Users\\seifs\\Downloads\\dreamdental-i18n-511014-b39008da6f1f.json';
export const EXPECTED_PROJECT_ID = 'dreamdental-i18n-511014';

interface CachedToken {
  token: string;
  expiresAt: number;
}

export class GoogleCloudAuthenticator {
  private credentialsPath: string;
  private cachedCredentials: ServiceAccountCredentials | null = null;
  private tokenCache: CachedToken | null = null;
  private repoRootDir: string;

  constructor(customPath?: string) {
    this.repoRootDir = path.resolve(__dirname, '..', '..', '..');
    this.credentialsPath =
      customPath ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      DEFAULT_CREDENTIALS_PATH;
  }

  /**
   * Resolve and securely validate the credentials file location.
   */
  public resolveCredentialsPath(): string {
    const credPath = path.resolve(this.credentialsPath);

    if (!fs.existsSync(credPath)) {
      throw new Error(
        `[Security & Auth Error] Google Cloud service account credential file was not found at:\n  "${credPath}"\n` +
        `Ensure GOOGLE_APPLICATION_CREDENTIALS is set or provide the path via --credentials.`
      );
    }

    // Security assertion: Credential file must NEVER be located inside the git repository
    const relativeToRepo = path.relative(this.repoRootDir, credPath);
    const isInsideRepo = !relativeToRepo.startsWith('..') && !path.isAbsolute(relativeToRepo);
    if (isInsideRepo) {
      throw new Error(
        `[Security Violation] Credential file is located INSIDE the repository (${credPath}).\n` +
        `To prevent credential leakage in git commits, release packages, or installer builds,\n` +
        `move the service account JSON outside the repository (e.g. to your user Downloads or home folder).`
      );
    }

    return credPath;
  }

  /**
   * Load and validate the service account credential without printing sensitive data.
   */
  public loadCredentials(): ServiceAccountCredentials {
    if (this.cachedCredentials) {
      return this.cachedCredentials;
    }

    const credPath = this.resolveCredentialsPath();
    let rawContent: string;
    try {
      rawContent = fs.readFileSync(credPath, 'utf8');
    } catch (err: any) {
      throw new Error(`Failed to read credential file: ${err.message}`);
    }

    let parsed: any;
    try {
      parsed = JSON.parse(rawContent);
    } catch {
      throw new Error(`Credential file at "${credPath}" is not valid JSON.`);
    }

    if (parsed.type !== 'service_account') {
      throw new Error(
        `Invalid credential type: expected "service_account", received "${parsed.type}".`
      );
    }

    if (!parsed.project_id || typeof parsed.project_id !== 'string') {
      throw new Error('Credential JSON is missing a valid "project_id".');
    }

    if (!parsed.client_email || typeof parsed.client_email !== 'string') {
      throw new Error('Credential JSON is missing a valid "client_email".');
    }

    if (!parsed.private_key || typeof parsed.private_key !== 'string') {
      throw new Error('Credential JSON is missing a valid "private_key".');
    }

    this.cachedCredentials = {
      type: parsed.type,
      project_id: parsed.project_id,
      private_key_id: parsed.private_key_id,
      private_key: parsed.private_key,
      client_email: parsed.client_email,
      client_id: parsed.client_id,
      token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
    };

    return this.cachedCredentials;
  }

  public getProjectId(): string {
    return this.loadCredentials().project_id;
  }

  public getClientEmail(): string {
    return this.loadCredentials().client_email;
  }

  /**
   * Create an RS256 signed JWT for Google OAuth2 token endpoint.
   */
  private createSignedJwt(creds: ServiceAccountCredentials): string {
    const header = { alg: 'RS256', typ: 'JWT' };
    const now = Math.floor(Date.now() / 1000);
    const payload = {
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-translation https://www.googleapis.com/auth/cloud-platform',
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    };

    const b64 = (obj: any) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const unsigned = `${b64(header)}.${b64(payload)}`;

    const sign = crypto.createSign('RSA-SHA256');
    sign.update(unsigned);
    const signature = sign.sign(creds.private_key, 'base64url');

    return `${unsigned}.${signature}`;
  }

  /**
   * Exchange signed JWT assertion for a short-lived access token.
   */
  public async getAccessToken(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.tokenCache && this.tokenCache.expiresAt > now + 300) {
      return this.tokenCache.token;
    }

    const creds = this.loadCredentials();
    const jwt = this.createSignedJwt(creds);

    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }).toString();

    const response = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!response.ok) {
      const errText = await response.text();
      let msg = response.statusText;
      try {
        const parsed = JSON.parse(errText);
        msg = parsed.error_description || parsed.error || msg;
      } catch {
        // use statusText
      }
      throw new Error(`Google OAuth2 token exchange failed (${response.status}): ${msg}`);
    }

    const data: any = await response.json();
    const token = data.access_token;
    const expiresIn = data.expires_in || 3600;

    this.tokenCache = {
      token,
      expiresAt: now + expiresIn,
    };

    return token;
  }

  /**
   * Verify credential authentication and translation API permissions.
   */
  public async verifyPermissions(): Promise<{ verified: boolean; projectId: string; clientEmail: string }> {
    const creds = this.loadCredentials();
    const token = await this.getAccessToken();

    // Test a lightweight translation check to verify Cloud Translation API permission
    const testUrl = `https://translation.googleapis.com/v3/projects/${creds.project_id}:translateText`;
    const res = await fetch(testUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: ['Verification check'],
        targetLanguageCode: 'ar',
        sourceLanguageCode: 'en',
      }),
    });

    if (!res.ok) {
      const errData: any = await res.json().catch(() => ({}));
      const errMsg = errData.error?.message || res.statusText;
      throw new Error(
        `Cloud Translation API permission verification failed (${res.status}): ${errMsg}\n` +
        `Verify that Cloud Translation API is enabled on project "${creds.project_id}" ` +
        `and that the service account has "Cloud Translation API User" role.`
      );
    }

    return {
      verified: true,
      projectId: creds.project_id,
      clientEmail: creds.client_email,
    };
  }
}
