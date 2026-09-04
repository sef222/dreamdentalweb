import sql from './apps/web/src/app/api/utils/sql.js';
sql`
  SELECT conname, contype, pg_get_constraintdef(c.oid)
  FROM pg_constraint c
  JOIN pg_namespace n ON n.oid = c.connamespace
  WHERE conrelid::regclass::text = 'dental_sessions';
`
  .then(console.log)
  .then(() => process.exit(0))
  .catch(console.error);
