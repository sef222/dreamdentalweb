import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');
const webRoot = path.resolve(projectRoot, 'apps/web');

process.chdir(webRoot);

const sqlModule = await import(pathToFileURL(path.resolve(webRoot, 'src/app/api/utils/sql.js')).href);
const sql = sqlModule.default;

const invs = await sql`
  SELECT id, status, total, subtotal, discount, tax_amount, created_at
  FROM dental_invoices
  WHERE id IN (21, 26, 33, 48)
`;
console.log('Invoices 21, 26, 33, 48:');
console.log(invs);

const items48 = await sql`
  SELECT id, invoice_id, description, quantity, unit_price, total
  FROM dental_invoice_items
  WHERE invoice_id = 48
`;
console.log('Invoice 48 items:');
console.log(items48);
