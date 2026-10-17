-- DreamDental Schema Migration
-- Version: 20261015_commission_integrity_and_reversals_v1
-- Description: Non-destructive commission voiding/reversal columns, payroll period lookup indexes, and idempotency unique constraints.
--
-- Rollback Strategy (Safe & Data-Preserving):
--   DROP INDEX IF EXISTS uq_dental_doctor_commissions_pending_item;
--   DROP INDEX IF EXISTS uq_dental_doctor_commissions_reversal_of;
--   DROP INDEX IF EXISTS idx_dental_doctor_commissions_item_status;
--   DROP INDEX IF EXISTS idx_dental_doctor_commissions_doctor_created;
--   -- Note: Columns voided_at, void_reason, and reversal_of_id are nullable and backward-compatible;
--   -- retain them on rollback to preserve audit history, or drop only if zero rows are voided/reversed:
--   -- ALTER TABLE dental_doctor_commissions DROP COLUMN IF EXISTS reversal_of_id, DROP COLUMN IF EXISTS void_reason, DROP COLUMN IF EXISTS voided_at;
--   DELETE FROM dental_schema_migrations WHERE version = '20261015_commission_integrity_and_reversals_v1';

DO $$
DECLARE
  v_pending_bad_ids INTEGER[];
  v_reversal_bad_ids INTEGER[];
BEGIN
  SET LOCAL lock_timeout = '5s';
  PERFORM pg_advisory_xact_lock(71429403);

  CREATE TABLE IF NOT EXISTS dental_schema_migrations (
    version VARCHAR(100) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description TEXT
  );

  IF EXISTS (
    SELECT 1 FROM dental_schema_migrations
    WHERE version = '20261015_commission_integrity_and_reversals_v1'
  ) THEN
    RETURN;
  END IF;

  ALTER TABLE dental_doctor_commissions
    ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS void_reason TEXT,
    ADD COLUMN IF NOT EXISTS reversal_of_id INTEGER REFERENCES dental_doctor_commissions(id) ON DELETE SET NULL;

  SELECT array_agg(id ORDER BY id) INTO v_pending_bad_ids
  FROM dental_doctor_commissions
  WHERE status = 'pending'
    AND invoice_item_id IN (
      SELECT invoice_item_id FROM dental_doctor_commissions
      WHERE status = 'pending' GROUP BY invoice_item_id HAVING COUNT(*) > 1
    );

  SELECT array_agg(id ORDER BY id) INTO v_reversal_bad_ids
  FROM dental_doctor_commissions
  WHERE reversal_of_id IS NOT NULL
    AND reversal_of_id IN (
      SELECT reversal_of_id FROM dental_doctor_commissions
      WHERE reversal_of_id IS NOT NULL GROUP BY reversal_of_id HAVING COUNT(*) > 1
    );

  IF COALESCE(array_length(v_pending_bad_ids, 1), 0) > 0
     OR COALESCE(array_length(v_reversal_bad_ids, 1), 0) > 0 THEN
    RAISE EXCEPTION 'Commission unique index preflight failed. Pending duplicate IDs: %, Reversal duplicate IDs: %',
      COALESCE(v_pending_bad_ids, '{}'::int[]),
      COALESCE(v_reversal_bad_ids, '{}'::int[]);
  END IF;

  CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_doctor_created
    ON dental_doctor_commissions (doctor_id, created_at);

  CREATE INDEX IF NOT EXISTS idx_dental_doctor_commissions_item_status
    ON dental_doctor_commissions (invoice_item_id, status);

  CREATE UNIQUE INDEX IF NOT EXISTS uq_dental_doctor_commissions_reversal_of
    ON dental_doctor_commissions (reversal_of_id)
    WHERE reversal_of_id IS NOT NULL;

  CREATE UNIQUE INDEX IF NOT EXISTS uq_dental_doctor_commissions_pending_item
    ON dental_doctor_commissions (invoice_item_id)
    WHERE status = 'pending';

  INSERT INTO dental_schema_migrations (version, description)
  VALUES (
    '20261015_commission_integrity_and_reversals_v1',
    'Non-destructive commission voiding/reversal columns, payroll period lookup indexes, and idempotency unique constraints'
  )
  ON CONFLICT (version) DO NOTHING;
END $$;
