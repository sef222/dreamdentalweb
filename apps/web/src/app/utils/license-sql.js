import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';

let _sql = null;
let _cachedUrl = null;

function readFallbackUrl() {
  try {
    const configPath = path.resolve(process.cwd(), 'data', 'database.json');
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw);
      return parsed.databaseUrl || '';
    }
  } catch {}
  return '';
}

export function getLicenseSql() {
  const url = process.env.LICENSE_DATABASE_URL || process.env.DATABASE_URL || readFallbackUrl();
  if (!url) {
    throw new Error('No license database connection string configured. Set LICENSE_DATABASE_URL or DATABASE_URL.');
  }
  if (!_sql || _cachedUrl !== url) {
    _cachedUrl = url;
    _sql = neon(url);
  }
  return _sql;
}

