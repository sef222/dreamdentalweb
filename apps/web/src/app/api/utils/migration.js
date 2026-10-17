import sql from "./sql.js";

export let isLabOrderPlanLinkEnabled = false;
export let migrationError = null;

export function checkLabOrderPlanLinkEnabled() {
  return isLabOrderPlanLinkEnabled;
}

let migrationPromise = null;

export async function runLabOrderPlanLinkMigration() {
  if (isLabOrderPlanLinkEnabled) return true;
  if (migrationPromise) return migrationPromise;

  migrationPromise = (async () => {
    const MIGRATION_VERSION = "20261013_lab_order_plan_link_v3";
    const BASIC_MIGRATION_VERSION = "20261013_lab_order_plan_link_v3_basic";
    const ADVISORY_LOCK_KEY = 71429401;

    try {
      await sql.transaction([
        sql`
          DO $$
          DECLARE
            v_srv_num INTEGER;
            v_initial_count INTEGER;
            v_post_count INTEGER;
            v_violator_count INTEGER;
            v_bad_ids INTEGER[];
          BEGIN
            -- 1. Advisory Lock with 5s timeout
            SET LOCAL lock_timeout = '5s';
            PERFORM pg_advisory_xact_lock(71429401);

            -- 2. Create migrations table inside DO block after lock
            CREATE TABLE IF NOT EXISTS dental_schema_migrations (
              version VARCHAR(100) PRIMARY KEY,
              applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
              description TEXT
            );

            -- 3. Check if full migration is already applied
            IF EXISTS (
              SELECT 1 FROM dental_schema_migrations
              WHERE version = '20261013_lab_order_plan_link_v3'
            ) THEN
              RETURN;
            END IF;

            -- 4. Check PostgreSQL server version
            v_srv_num := current_setting('server_version_num')::integer;
            IF v_srv_num < 150000 THEN
              -- Ensure columns exist
              ALTER TABLE dental_lab_orders
                ADD COLUMN IF NOT EXISTS treatment_plan_id INTEGER,
                ADD COLUMN IF NOT EXISTS procedure_id INTEGER;

              CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_treatment_plan
                ON dental_lab_orders (treatment_plan_id);
              CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_procedure
                ON dental_lab_orders (procedure_id);

              INSERT INTO dental_schema_migrations (version, description)
              VALUES ('20261013_lab_order_plan_link_v3_basic', 'Columns added without composite FKs on PG < 15')
              ON CONFLICT (version) DO NOTHING;
              RETURN;
            END IF;

            -- Baseline count before migration
            SELECT count(*) INTO v_initial_count FROM dental_lab_orders;

            -- 5. Add nullable columns to dental_lab_orders
            ALTER TABLE dental_lab_orders
              ADD COLUMN IF NOT EXISTS treatment_plan_id INTEGER,
              ADD COLUMN IF NOT EXISTS procedure_id INTEGER;

            -- 6. Add composite unique constraint on dental_treatment_plans (id, patient_id)
            IF NOT EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conname = 'uq_dental_treatment_plans_id_patient'
                AND conrelid = 'dental_treatment_plans'::regclass
            ) THEN
              ALTER TABLE dental_treatment_plans
                ADD CONSTRAINT uq_dental_treatment_plans_id_patient UNIQUE (id, patient_id);
            END IF;

            -- 7. Add composite unique constraint on dental_treatment_plan_items (id, plan_id)
            IF NOT EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conname = 'uq_dental_treatment_plan_items_id_plan'
                AND conrelid = 'dental_treatment_plan_items'::regclass
            ) THEN
              ALTER TABLE dental_treatment_plan_items
                ADD CONSTRAINT uq_dental_treatment_plan_items_id_plan UNIQUE (id, plan_id);
            END IF;

            -- 8. Data integrity pre-check for any violating existing rows
            SELECT count(*), array_agg(lo.id) INTO v_violator_count, v_bad_ids
            FROM dental_lab_orders lo
            WHERE (lo.treatment_plan_id IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM dental_treatment_plans tp
              WHERE tp.id = lo.treatment_plan_id AND tp.patient_id = lo.patient_id
            )) OR (lo.procedure_id IS NOT NULL AND (
              lo.treatment_plan_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM dental_treatment_plan_items tpi
                WHERE tpi.id = lo.procedure_id AND tpi.plan_id = lo.treatment_plan_id
              )
            ));

            IF v_violator_count > 0 THEN
              RAISE EXCEPTION 'Referential integrity violation: % row(s) in dental_lab_orders violate constraints. Offending order IDs: %', v_violator_count, v_bad_ids;
            END IF;

            -- 9. Drop redundant simple foreign keys if present
            IF EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conname = 'dental_lab_orders_treatment_plan_id_fkey'
                AND conrelid = 'dental_lab_orders'::regclass
            ) THEN
              ALTER TABLE dental_lab_orders DROP CONSTRAINT dental_lab_orders_treatment_plan_id_fkey;
            END IF;

            IF EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conname = 'dental_lab_orders_procedure_id_fkey'
                AND conrelid = 'dental_lab_orders'::regclass
            ) THEN
              ALTER TABLE dental_lab_orders DROP CONSTRAINT dental_lab_orders_procedure_id_fkey;
            END IF;

            -- 10. Add composite foreign key: (treatment_plan_id, patient_id) -> plans(id, patient_id)
            IF NOT EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conname = 'fk_dental_lab_orders_plan_patient'
                AND conrelid = 'dental_lab_orders'::regclass
            ) THEN
              ALTER TABLE dental_lab_orders
                ADD CONSTRAINT fk_dental_lab_orders_plan_patient
                FOREIGN KEY (treatment_plan_id, patient_id)
                REFERENCES dental_treatment_plans (id, patient_id)
                ON DELETE SET NULL (treatment_plan_id);
            END IF;

            -- 11. Add composite foreign key: (procedure_id, treatment_plan_id) -> items(id, plan_id)
            IF NOT EXISTS (
              SELECT 1 FROM pg_constraint
              WHERE conname = 'fk_dental_lab_orders_proc_plan'
                AND conrelid = 'dental_lab_orders'::regclass
            ) THEN
              ALTER TABLE dental_lab_orders
                ADD CONSTRAINT fk_dental_lab_orders_proc_plan
                FOREIGN KEY (procedure_id, treatment_plan_id)
                REFERENCES dental_treatment_plan_items (id, plan_id)
                ON DELETE SET NULL (procedure_id);
            END IF;

            -- 12. Trigger function to auto-nullify procedure_id when treatment_plan_id is NULL
            CREATE OR REPLACE FUNCTION trg_fn_dental_lab_order_sync()
            RETURNS TRIGGER AS $trg$
            BEGIN
              IF NEW.treatment_plan_id IS NULL THEN
                NEW.procedure_id := NULL;
              END IF;
              RETURN NEW;
            END;
            $trg$ LANGUAGE plpgsql;

            DROP TRIGGER IF EXISTS trg_dental_lab_order_sync ON dental_lab_orders;
            CREATE TRIGGER trg_dental_lab_order_sync
              BEFORE INSERT OR UPDATE ON dental_lab_orders
              FOR EACH ROW
              EXECUTE FUNCTION trg_fn_dental_lab_order_sync();

            -- 13. High-performance indexes
            CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_treatment_plan
              ON dental_lab_orders (treatment_plan_id);
            CREATE INDEX IF NOT EXISTS idx_dental_lab_orders_procedure
              ON dental_lab_orders (procedure_id);

            -- 14. Verification: Row count must be unchanged
            SELECT count(*) INTO v_post_count FROM dental_lab_orders;
            IF v_post_count != v_initial_count THEN
              RAISE EXCEPTION 'Row count mismatch: initial=%, post=%', v_initial_count, v_post_count;
            END IF;

            -- 15. Record version in registry
            INSERT INTO dental_schema_migrations (version, description)
            VALUES ('20261013_lab_order_plan_link_v3', 'Composite FKs, sync trigger, and index coverage for lab order plan link')
            ON CONFLICT (version) DO NOTHING;

          END $$;
        `
      ]);

      isLabOrderPlanLinkEnabled = true;
      migrationError = null;
      return true;
    } catch (err) {
      isLabOrderPlanLinkEnabled = false;
      migrationError = err.message || "Failed to apply migration";
      console.error("[Migration Warning] Lab order plan link migration failed. Linking disabled:", migrationError);
      return false;
    }
  })();

  return migrationPromise;
}

export let isInventoryReconciliationEnabled = false;
let inventoryMigrationPromise = null;

export async function runInventoryReconciliationMigration() {
  if (isInventoryReconciliationEnabled) return true;
  if (inventoryMigrationPromise) return inventoryMigrationPromise;

  inventoryMigrationPromise = (async () => {
    try {
      await sql.transaction([
        sql`
          DO $$
          BEGIN
            -- 1. Create schema migrations table if not exists
            CREATE TABLE IF NOT EXISTS dental_schema_migrations (
              version VARCHAR(100) PRIMARY KEY,
              applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
              description TEXT
            );

            -- 2. Check if already applied
            IF EXISTS (
              SELECT 1 FROM dental_schema_migrations
              WHERE version = '20261014_inventory_triage_and_overdue_v1'
            ) THEN
              RETURN;
            END IF;

            -- 3. Add inventory_deducted flag to dental_appointments
            ALTER TABLE dental_appointments
              ADD COLUMN IF NOT EXISTS inventory_deducted BOOLEAN NOT NULL DEFAULT false;

            -- 4. Add current_stock column to dental_inventory_items
            ALTER TABLE dental_inventory_items
              ADD COLUMN IF NOT EXISTS current_stock NUMERIC(12,2);
            UPDATE dental_inventory_items
              SET current_stock = quantity
              WHERE current_stock IS NULL;

            -- 5. Create dental_inventory_movements ledger
            CREATE TABLE IF NOT EXISTS dental_inventory_movements (
              id SERIAL PRIMARY KEY,
              appointment_id INTEGER NOT NULL REFERENCES dental_appointments(id) ON DELETE CASCADE,
              item_id INTEGER NOT NULL REFERENCES dental_inventory_items(id) ON DELETE CASCADE,
              movement_type TEXT NOT NULL,
              quantity NUMERIC(12,2) NOT NULL,
              reason TEXT,
              reconciliation_key TEXT UNIQUE,
              performed_by INTEGER REFERENCES dental_users(id),
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE INDEX IF NOT EXISTS idx_inventory_movements_appt ON dental_inventory_movements(appointment_id);
            CREATE INDEX IF NOT EXISTS idx_inventory_movements_item ON dental_inventory_movements(item_id);
            CREATE INDEX IF NOT EXISTS idx_inventory_movements_type ON dental_inventory_movements(movement_type);

            -- 6. Create view/synonym inventory_movements if not existing
            IF NOT EXISTS (SELECT 1 FROM pg_tables WHERE tablename = 'inventory_movements')
               AND NOT EXISTS (SELECT 1 FROM pg_views WHERE viewname = 'inventory_movements') THEN
              CREATE VIEW inventory_movements AS SELECT * FROM dental_inventory_movements;
            END IF;

            -- 7. Record migration in registry
            INSERT INTO dental_schema_migrations (version, description)
            VALUES ('20261014_inventory_triage_and_overdue_v1', 'Inventory reconciliation movements, inventory_deducted flag, and overdue invoices support')
            ON CONFLICT (version) DO NOTHING;
          END $$;
        `
      ]);

      isInventoryReconciliationEnabled = true;
      return true;
    } catch (err) {
      console.error("[Migration Warning] Inventory reconciliation migration failed:", err);
      return false;
    }
  })();

  return inventoryMigrationPromise;
}

export let isCommissionsHardeningEnabled = false;
export let commissionsMigrationError = null;
let commissionsMigrationPromise = null;

export function checkCommissionsHardeningEnabled() {
  return isCommissionsHardeningEnabled;
}

export async function preflightCommissionsHardeningMigration() {
  const pendingRows = await sql`
    SELECT id, invoice_item_id
    FROM dental_doctor_commissions
    WHERE status = 'pending'
      AND invoice_item_id IN (
        SELECT invoice_item_id
        FROM dental_doctor_commissions
        WHERE status = 'pending'
        GROUP BY invoice_item_id
        HAVING COUNT(*) > 1
      )
    ORDER BY id ASC
  `;

  let reversalRows = [];
  try {
    reversalRows = await sql`
      SELECT id, reversal_of_id
      FROM dental_doctor_commissions
      WHERE reversal_of_id IS NOT NULL
        AND reversal_of_id IN (
          SELECT reversal_of_id
          FROM dental_doctor_commissions
          WHERE reversal_of_id IS NOT NULL
          GROUP BY reversal_of_id
          HAVING COUNT(*) > 1
        )
      ORDER BY id ASC
    `;
  } catch {
    reversalRows = [];
  }

  const pendingDuplicateIds = (pendingRows || []).map((r) => Number(r.id));
  const reversalDuplicateIds = (reversalRows || []).map((r) => Number(r.id));

  return {
    ok: pendingDuplicateIds.length === 0 && reversalDuplicateIds.length === 0,
    pendingDuplicateIds,
    reversalDuplicateIds,
  };
}

export async function runCommissionsHardeningMigration() {
  if (isCommissionsHardeningEnabled) return true;
  if (commissionsMigrationPromise) return commissionsMigrationPromise;

  commissionsMigrationPromise = (async () => {
    try {
      const preflight = await preflightCommissionsHardeningMigration();
      if (!preflight.ok) {
        const msg = `Commission migration preflight aborted: pending duplicate IDs [${preflight.pendingDuplicateIds.join(", ")}]; reversal duplicate IDs [${preflight.reversalDuplicateIds.join(", ")}]`;
        commissionsMigrationError = {
          message: msg,
          pendingDuplicateIds: preflight.pendingDuplicateIds,
          reversalDuplicateIds: preflight.reversalDuplicateIds,
        };
        console.error("[Migration Warning]", msg);
        commissionsMigrationPromise = null;
        return false;
      }

      await sql.transaction([
        sql`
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
        `
      ]);
      isCommissionsHardeningEnabled = true;
      commissionsMigrationError = null;
      return true;
    } catch (err) {
      commissionsMigrationError = {
        message: err?.message || String(err),
        pendingDuplicateIds: [],
        reversalDuplicateIds: [],
      };
      console.error("[Migration Warning] Commissions hardening migration failed:", err);
      commissionsMigrationPromise = null;
      return false;
    }
  })();

  return commissionsMigrationPromise;
}

export function resetCommissionsMigrationState() {
  isCommissionsHardeningEnabled = false;
  commissionsMigrationError = null;
  commissionsMigrationPromise = null;
}

