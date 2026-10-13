export interface ServiceAccountCredentials {
  type: string;
  project_id: string;
  private_key_id?: string;
  private_key: string;
  client_email: string;
  client_id?: string;
  auth_uri?: string;
  token_uri?: string;
  auth_provider_x509_cert_url?: string;
  client_x509_cert_url?: string;
}

export interface AuthConfig {
  credentialsPath?: string;
  projectId?: string;
  clientEmail?: string;
}

export interface I18nMetaEntry {
  sourceHash: string;
  sourceText: string;
  translatedAt?: string;
  method?: 'manual' | 'google-cloud-v3' | 'google-cloud-v2' | 'cached';
  glossaryUsed?: string | null;
}

export interface I18nMetadata {
  version: number;
  sourceLocale: string;
  targetLocale: string;
  lastSync?: string;
  entries: Record<string, I18nMetaEntry>;
}

export interface SyncOptions {
  dryRun?: boolean;
  force?: boolean;
  scan?: boolean;
  credentialsPath?: string;
  glossaryResource?: string;
  verbose?: boolean;
}

export interface SyncReport {
  totalSourceKeys: number;
  cacheHits: number;
  missingKeys: number;
  staleKeys: number;
  translatedCount: number;
  failedCount: number;
  unresolvedKeys: string[];
  dryRun: boolean;
}
