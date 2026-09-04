import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';

const NullishQueryFunction = () => {
  throw new Error(
    'No database connection string was provided to `neon()`. Perhaps process.env.DATABASE_URL has not been set'
  );
};
NullishQueryFunction.transaction = () => {
  throw new Error(
    'No database connection string was provided to `neon()`. Perhaps process.env.DATABASE_URL has not been set'
  );
};
const configPath = path.resolve(process.cwd(), 'data', 'database.json');
let cachedUrl = null;
let cachedClient = null;

function readConfiguredUrl() {
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed.databaseUrl || process.env.DATABASE_URL || '';
  } catch {
    return process.env.DATABASE_URL || '';
  }
}

export function maskDatabaseUrl(url = readConfiguredUrl()) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = '********';
    return parsed.toString();
  } catch {
    return url.replace(/:\/\/([^:]+):([^@]+)@/, '://$1:********@');
  }
}

export function setDatabaseUrl(databaseUrl) {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(
    configPath,
    JSON.stringify({ databaseUrl, updatedAt: new Date().toISOString() }, null, 2),
  );
  cachedUrl = null;
  cachedClient = null;
}

function getClient() {
  const url = readConfiguredUrl();
  if (!url) return NullishQueryFunction;
  if (url !== cachedUrl || !cachedClient) {
    cachedUrl = url;
    cachedClient = neon(url);
  }
  return cachedClient;
}

function sql(strings, ...values) {
  const client = getClient();
  return client(strings, ...values);
}

sql.transaction = (...args) => getClient().transaction(...args);

export default sql;
