-- DreamDental Schema Migration
-- Version: 20261014_inventory_triage_and_overdue_v1
-- Description: Inventory reconciliation movements, inventory_deducted flag, and overdue invoices support

-- 1. Create schema migrations tracking table if not exists
CREATE TABLE IF NOT EXISTS dental_schema_migrations (
  version VARCHAR(100) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT
);

-- 2. Add inventory_deducted flag to dental_appointments
ALTER TABLE dental_appointments
  ADD COLUMN IF NOT EXISTS inventory_deducted BOOLEAN NOT NULL DEFAULT false;

-- Backfill inventory_deducted for existing completed appointments
UPDATE dental_appointments
SET inventory_deducted = true
WHERE status = 'completed' AND inventory_deducted = false;

-- 3. Add current_stock column to dental_inventory_items for explicit balance tracking
ALTER TABLE dental_inventory_items
  ADD COLUMN IF NOT EXISTS current_stock NUMERIC(12,2);

UPDATE dental_inventory_items
SET current_stock = quantity
WHERE current_stock IS NULL;

-- 4. Create dental_inventory_movements ledger for granular clinical waste and return tracking
CREATE TABLE IF NOT EXISTS dental_inventory_movements (
  id SERIAL PRIMARY KEY,
  appointment_id INTEGER NOT NULL REFERENCES dental_appointments(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES dental_inventory_items(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL, -- 'clinical_waste' or 'stock_return'
  quantity NUMERIC(12,2) NOT NULL,
  reason TEXT,
  reconciliation_key TEXT UNIQUE, -- Composite idempotency key: ${appointment_id}:${item_id}:reconciliation
  performed_by INTEGER REFERENCES dental_users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance and query indexes
CREATE INDEX IF NOT EXISTS idx_inventory_movements_appt ON dental_inventory_movements(appointment_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON dental_inventory_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type ON dental_inventory_movements(movement_type);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_reconciliation_key ON dental_inventory_movements(reconciliation_key);

-- 5. Compatibility view for queries referring to inventory_movements
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'inventory_movements')
     AND NOT EXISTS (SELECT 1 FROM pg_views WHERE viewname = 'inventory_movements') THEN
    CREATE VIEW inventory_movements AS SELECT * FROM dental_inventory_movements;
  END IF;
END $$;

-- 6. Indexes for overdue invoices lookup performance
CREATE INDEX IF NOT EXISTS idx_dental_invoices_status_due_date
  ON dental_invoices (status, due_date)
  WHERE status IN ('pending', 'partial');

-- 7. Record version in migration registry
INSERT INTO dental_schema_migrations (version, description)
VALUES ('20261014_inventory_triage_and_overdue_v1', 'Inventory reconciliation movements, inventory_deducted flag, and overdue invoices support')
ON CONFLICT (version) DO NOTHING;
