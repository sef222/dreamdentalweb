import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Fix __dirname in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Import SQL utility
import sql from '../src/app/api/utils/sql.js';

async function migrate() {
  console.log('Starting X-Ray migration...');
  
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS dental_patient_xrays (
        id SERIAL PRIMARY KEY,
        patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
        relative_path TEXT NOT NULL,
        xray_type TEXT NOT NULL,
        date_taken DATE NOT NULL,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;
    console.log('Successfully created dental_patient_xrays table.');
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }
  
  process.exit(0);
}

migrate();
