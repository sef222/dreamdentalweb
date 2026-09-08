import sql from './src/app/api/utils/sql.js';

async function migrate() {
  console.log("Starting dental chart migration...");
  try {
    // 1. dental_charts: 1 per patient
    await sql`
      CREATE TABLE IF NOT EXISTS dental_charts (
        id SERIAL PRIMARY KEY,
        patient_id INTEGER NOT NULL UNIQUE REFERENCES dental_patients(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'active',
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    console.log("✓ dental_charts table ready");

    // 2. dental_chart_teeth: normalized tooth entity in a chart
    await sql`
      CREATE TABLE IF NOT EXISTS dental_chart_teeth (
        id SERIAL PRIMARY KEY,
        chart_id INTEGER NOT NULL REFERENCES dental_charts(id) ON DELETE CASCADE,
        patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
        tooth_number TEXT NOT NULL,
        is_primary BOOLEAN NOT NULL DEFAULT false,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT dental_chart_teeth_chart_tooth_unique UNIQUE (chart_id, tooth_number)
      )
    `;
    console.log("✓ dental_chart_teeth table ready");

    // 3. dental_tooth_state_definitions: configurable states master
    await sql`
      CREATE TABLE IF NOT EXISTS dental_tooth_state_definitions (
        id SERIAL PRIMARY KEY,
        key TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'condition',
        color TEXT NOT NULL,
        supports_surfaces BOOLEAN NOT NULL DEFAULT false,
        visual_marker TEXT NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT true,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    console.log("✓ dental_tooth_state_definitions table ready");

    // Seed default state definitions
    const definitions = [
      { key: 'healthy', label: 'Healthy', category: 'status', color: '#10B981', supports_surfaces: false, visual_marker: 'healthy', sort_order: 1 },
      { key: 'caries', label: 'Caries / Cavity', category: 'condition', color: '#EF4444', supports_surfaces: true, visual_marker: 'surface_fill', sort_order: 2 },
      { key: 'filled', label: 'Filled / Restoration', category: 'restoration', color: '#2F6F6A', supports_surfaces: true, visual_marker: 'surface_fill', sort_order: 3 },
      { key: 'crown', label: 'Crown', category: 'prosthetics', color: '#8B5CF6', supports_surfaces: false, visual_marker: 'crown_outline', sort_order: 4 },
      { key: 'root_canal', label: 'Root Canal', category: 'endodontics', color: '#F59E0B', supports_surfaces: false, visual_marker: 'canal_line', sort_order: 5 },
      { key: 'missing', label: 'Missing', category: 'status', color: '#6B7280', supports_surfaces: false, visual_marker: 'cross_out', sort_order: 6 },
      { key: 'extraction_planned', label: 'Extraction Planned', category: 'surgery', color: '#F97316', supports_surfaces: false, visual_marker: 'slash', sort_order: 7 },
      { key: 'implant', label: 'Implant', category: 'prosthetics', color: '#14B8A6', supports_surfaces: false, visual_marker: 'implant_post', sort_order: 8 },
      { key: 'bridge', label: 'Bridge', category: 'prosthetics', color: '#EC4899', supports_surfaces: false, visual_marker: 'bridge_span', sort_order: 9 },
      { key: 'fracture', label: 'Fracture', category: 'condition', color: '#DC2626', supports_surfaces: true, visual_marker: 'fracture_line', sort_order: 10 },
      { key: 'watch', label: 'Watch / Monitor', category: 'condition', color: '#EAB308', supports_surfaces: true, visual_marker: 'watch_indicator', sort_order: 11 },
      { key: 'deciduous', label: 'Deciduous / Primary', category: 'status', color: '#06B6D4', supports_surfaces: false, visual_marker: 'primary_badge', sort_order: 12 },
    ];

    for (const def of definitions) {
      await sql`
        INSERT INTO dental_tooth_state_definitions (key, label, category, color, supports_surfaces, visual_marker, sort_order, is_active)
        VALUES (${def.key}, ${def.label}, ${def.category}, ${def.color}, ${def.supports_surfaces}, ${def.visual_marker}, ${def.sort_order}, true)
        ON CONFLICT (key) DO UPDATE SET
          label = EXCLUDED.label,
          category = EXCLUDED.category,
          color = EXCLUDED.color,
          supports_surfaces = EXCLUDED.supports_surfaces,
          visual_marker = EXCLUDED.visual_marker,
          sort_order = EXCLUDED.sort_order,
          updated_at = NOW()
      `;
    }
    console.log("✓ dental_tooth_state_definitions seeded");

    // 4. dental_tooth_states: specific state assigned to a tooth
    await sql`
      CREATE TABLE IF NOT EXISTS dental_tooth_states (
        id SERIAL PRIMARY KEY,
        tooth_id INTEGER NOT NULL REFERENCES dental_chart_teeth(id) ON DELETE CASCADE,
        chart_id INTEGER NOT NULL REFERENCES dental_charts(id) ON DELETE CASCADE,
        patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
        tooth_number TEXT NOT NULL,
        state_type TEXT NOT NULL,
        surfaces TEXT[] NOT NULL DEFAULT '{}',
        severity TEXT,
        notes TEXT,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by INTEGER REFERENCES dental_users(id),
        updated_by INTEGER REFERENCES dental_users(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_dental_tooth_states_patient ON dental_tooth_states(patient_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_dental_tooth_states_chart_tooth ON dental_tooth_states(chart_id, tooth_number)`;
    console.log("✓ dental_tooth_states table ready");

    // 5. dental_tooth_state_history: audit trail for previous state, new state, who, when
    await sql`
      CREATE TABLE IF NOT EXISTS dental_tooth_state_history (
        id SERIAL PRIMARY KEY,
        state_id INTEGER REFERENCES dental_tooth_states(id) ON DELETE SET NULL,
        tooth_id INTEGER NOT NULL REFERENCES dental_chart_teeth(id) ON DELETE CASCADE,
        chart_id INTEGER NOT NULL REFERENCES dental_charts(id) ON DELETE CASCADE,
        patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
        tooth_number TEXT NOT NULL,
        action TEXT NOT NULL,
        previous_state JSONB,
        new_state JSONB,
        changed_by INTEGER REFERENCES dental_users(id),
        changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        change_reason TEXT
      )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_dental_tooth_state_history_patient ON dental_tooth_state_history(patient_id)`;
    console.log("✓ dental_tooth_state_history table ready");

    // 6. Migrate existing rows from dental_chart_entries to preserve all existing patient data
    const existingEntries = await sql`SELECT * FROM dental_chart_entries ORDER BY id ASC`;
    console.log(`Found ${existingEntries.length} existing dental_chart_entries to migrate.`);

    for (const entry of existingEntries) {
      // 1. Ensure chart exists
      let chartRows = await sql`SELECT id FROM dental_charts WHERE patient_id = ${entry.patient_id}`;
      let chartId;
      if (chartRows.length === 0) {
        const newChart = await sql`
          INSERT INTO dental_charts (patient_id, status, created_at, updated_at)
          VALUES (${entry.patient_id}, 'active', ${entry.recorded_at || new Date()}, ${entry.recorded_at || new Date()})
          RETURNING id
        `;
        chartId = newChart[0].id;
      } else {
        chartId = chartRows[0].id;
      }

      // 2. Ensure tooth exists
      const toothNum = String(entry.tooth_number);
      const isPrimary = parseInt(toothNum, 10) >= 51 && parseInt(toothNum, 10) <= 85;
      let toothRows = await sql`
        SELECT id FROM dental_chart_teeth
        WHERE chart_id = ${chartId} AND tooth_number = ${toothNum}
      `;
      let toothId;
      if (toothRows.length === 0) {
        const newTooth = await sql`
          INSERT INTO dental_chart_teeth (chart_id, patient_id, tooth_number, is_primary, created_at, updated_at)
          VALUES (${chartId}, ${entry.patient_id}, ${toothNum}, ${isPrimary}, ${entry.recorded_at || new Date()}, ${entry.recorded_at || new Date()})
          RETURNING id
        `;
        toothId = newTooth[0].id;
      } else {
        toothId = toothRows[0].id;
      }

      // 3. Normalize state_type: "decay" -> "caries", etc.
      let stateType = entry.condition || 'healthy';
      if (stateType === 'decay') stateType = 'caries';
      if (stateType === 'planned') stateType = 'extraction_planned';

      // 4. Parse surfaces
      let surfaces = [];
      if (entry.surface) {
        const parts = String(entry.surface).split(/[, /]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
        const codeMap = {
          'MESIAL': 'M', 'M': 'M',
          'DISTAL': 'D', 'D': 'D',
          'OCCLUSAL': 'O', 'O': 'O', 'INCISAL': 'O', 'I': 'O',
          'BUCCAL': 'B', 'B': 'B', 'FACIAL': 'B', 'F': 'B', 'LABIAL': 'B',
          'LINGUAL': 'L', 'L': 'L', 'PALATAL': 'L', 'P': 'L',
        };
        surfaces = [...new Set(parts.map(p => codeMap[p] || p))];
      }

      // Check if state already exists for this tooth
      const existingState = await sql`
        SELECT id FROM dental_tooth_states
        WHERE tooth_id = ${toothId} AND state_type = ${stateType}
      `;

      if (existingState.length === 0) {
        const insertedState = await sql`
          INSERT INTO dental_tooth_states (tooth_id, chart_id, patient_id, tooth_number, state_type, surfaces, notes, created_by, created_at, updated_at)
          VALUES (${toothId}, ${chartId}, ${entry.patient_id}, ${toothNum}, ${stateType}, ${surfaces}, ${entry.notes || null}, ${entry.recorded_by || null}, ${entry.recorded_at || new Date()}, ${entry.recorded_at || new Date()})
          RETURNING *
        `;

        // Record initial history
        await sql`
          INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, changed_at, change_reason)
          VALUES (${insertedState[0].id}, ${toothId}, ${chartId}, ${entry.patient_id}, ${toothNum}, 'CREATE', NULL, ${JSON.stringify(insertedState[0])}, ${entry.recorded_by || null}, ${entry.recorded_at || new Date()}, 'Migrated from legacy dental_chart_entries')
        `;
      }
    }
    console.log("✓ Existing entries migration complete!");

    console.log("ALL MIGRATIONS COMPLETED SUCCESSFULLY");
    process.exit(0);
  } catch (err) {
    console.error("Migration error:", err);
    process.exit(1);
  }
}

migrate();
