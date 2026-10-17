import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

// Keep working directory as projectRoot so sql.js resolves data/database.json
process.chdir(projectRoot);

// Dynamic import of sql
const sqlModule = await import(pathToFileURL(path.resolve(webRoot, 'src/app/api/utils/sql.js')).href);
const sql = sqlModule.default;

try {
  const result = await sql`SELECT 1 as test_val, current_database() as db_name`;
  console.log('Database connected successfully. Connected DB:', result[0]?.db_name);
} catch (err) {
  console.error('Database connection failed:', err.message);
}
