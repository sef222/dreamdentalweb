import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";

// Surface normalization mapping
const SURFACE_CODE_MAP = {
  MESIAL: "M",
  M: "M",
  DISTAL: "D",
  D: "D",
  OCCLUSAL: "O",
  O: "O",
  INCISAL: "O",
  I: "O",
  BUCCAL: "B",
  B: "B",
  FACIAL: "B",
  F: "B",
  LABIAL: "B",
  LINGUAL: "L",
  L: "L",
  PALATAL: "L",
  P: "L",
};

export function normalizeSurfaces(surfacesInput) {
  if (!surfacesInput) return [];
  let parts = [];
  if (Array.isArray(surfacesInput)) {
    parts = surfacesInput;
  } else if (typeof surfacesInput === "string") {
    parts = surfacesInput.split(/[, /]+/).map((s) => s.trim()).filter(Boolean);
  }
  const codes = parts
    .map((p) => SURFACE_CODE_MAP[String(p).toUpperCase()] || String(p).toUpperCase())
    .filter((p) => ["M", "D", "O", "I", "B", "F", "L", "P"].includes(p));
  return [...new Set(codes)];
}

export function formatSurfaces(surfaces) {
  if (Array.isArray(surfaces)) {
    return surfaces.filter(Boolean).join(", ") || null;
  }
  if (typeof surfaces === "string" && surfaces.trim().length > 0) {
    return surfaces.trim();
  }
  return null;
}

export function normalizeStateType(typeOrCondition) {
  if (!typeOrCondition) return "healthy";
  const map = {
    decay: "caries",
    caries: "caries",
    filled: "filled",
    crown: "crown",
    root_canal: "root_canal",
    missing: "missing",
    extraction_planned: "extraction_planned",
    planned: "extraction_planned",
    implant: "implant",
    bridge: "bridge",
    fracture: "fracture",
    watch: "watch",
    deciduous: "deciduous",
    healthy: "healthy",
  };
  return map[typeOrCondition.toLowerCase()] || typeOrCondition.toLowerCase();
}

// Helper to get or create chart for patient
async function getOrCreateChart(patientId) {
  const numericPatientId = parseInt(patientId, 10);
  if (isNaN(numericPatientId) || numericPatientId <= 0) {
    return null;
  }
  const patientRows = await sql`SELECT id FROM dental_patients WHERE id = ${numericPatientId}`;
  if (!patientRows.length) {
    return null;
  }
  let chartRows = await sql`SELECT * FROM dental_charts WHERE patient_id = ${numericPatientId}`;
  if (chartRows.length > 0) return chartRows[0];
  const newChart = await sql`
    INSERT INTO dental_charts (patient_id, status)
    VALUES (${numericPatientId}, 'active')
    RETURNING *
  `;
  return newChart[0];
}

// Helper to get or create tooth record in a chart
async function getOrCreateTooth(chartId, patientId, toothNumber) {
  const toothNum = String(toothNumber);
  const isPrimary = parseInt(toothNum, 10) >= 51 && parseInt(toothNum, 10) <= 85;
  let toothRows = await sql`
    SELECT * FROM dental_chart_teeth
    WHERE chart_id = ${chartId} AND tooth_number = ${toothNum}
  `;
  if (toothRows.length > 0) return toothRows[0];
  const newTooth = await sql`
    INSERT INTO dental_chart_teeth (chart_id, patient_id, tooth_number, is_primary)
    VALUES (${chartId}, ${patientId}, ${toothNum}, ${isPrimary})
    RETURNING *
  `;
  return newTooth[0];
}

export async function GET(request) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "dental_charting");
    if (denied) return denied;

    const url = new URL(request.url);
    const patient_id = url.searchParams.get("patient_id");
    if (!patient_id)
      return Response.json({ error: "patient_id required" }, { status: 400 });

    // 1. Ensure chart exists (validating patient existence)
    const chart = await getOrCreateChart(patient_id);
    if (!chart) {
      return Response.json({ error: "Patient not found" }, { status: 404 });
    }

    // 2. Fetch all active tooth states with definition details and author
    const states = await sql`
      SELECT s.*,
             u.first_name || ' ' || u.last_name as created_by_name,
             d.label as state_label,
             d.color as state_color,
             d.category as state_category,
             d.supports_surfaces,
             d.visual_marker
      FROM dental_tooth_states s
      LEFT JOIN dental_users u ON s.created_by = u.id
      LEFT JOIN dental_tooth_state_definitions d ON s.state_type = d.key
      WHERE s.patient_id = ${chart.patient_id} AND s.is_active = true
      ORDER BY s.created_at ASC
    `;

    // 3. Fetch teeth records
    const teeth = await sql`
      SELECT * FROM dental_chart_teeth
      WHERE chart_id = ${chart.id}
      ORDER BY id ASC
    `;

    // 4. Fetch configurable definitions
    const definitions = await sql`
      SELECT * FROM dental_tooth_state_definitions
      WHERE is_active = true
      ORDER BY sort_order ASC
    `;

    // 5. Fetch audit history without duplicate cross-joins
    const history = await sql`
      SELECT h.*,
             u.first_name || ' ' || u.last_name as changed_by_name,
             COALESCE(d_new.label, d_prev.label) as state_label,
             COALESCE(d_new.color, d_prev.color) as state_color
      FROM dental_tooth_state_history h
      LEFT JOIN dental_users u ON h.changed_by = u.id
      LEFT JOIN dental_tooth_state_definitions d_new ON h.new_state->>'state_type' = d_new.key
      LEFT JOIN dental_tooth_state_definitions d_prev ON h.previous_state->>'state_type' = d_prev.key
      WHERE h.patient_id = ${chart.patient_id}
      ORDER BY h.changed_at DESC
      LIMIT 100
    `;

    return Response.json({
      chart,
      teeth,
      states,
      definitions,
      history,
      entries: [],
    });
  } catch (e) {
    console.error("Dental chart GET error:", e);
    return Response.json({ error: "Failed to load dental chart" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "dental_charting");
    if (denied) return denied;

    const body = await request.json();
    const { patient_id, tooth_number } = body;

    if (!patient_id || !tooth_number) {
      return Response.json(
        { error: "patient_id and tooth_number are required" },
        { status: 400 },
      );
    }

    const toothNum = String(tooth_number);
    const chart = await getOrCreateChart(patient_id);
    if (!chart) {
      return Response.json({ error: "Patient not found" }, { status: 404 });
    }
    const tooth = await getOrCreateTooth(chart.id, patient_id, toothNum);

    // MODE A: Batch saving all states for a specific tooth (used by ToothStateEditor)
    if (Array.isArray(body.states)) {
      const inputStates = body.states;
      const existingStates = await sql`
        SELECT * FROM dental_tooth_states
        WHERE tooth_id = ${tooth.id} AND is_active = true
      `;

      const existingMap = new Map(existingStates.map((s) => [Number(s.id), s]));
      const retainedIds = new Set();
      const finalStates = [];

      for (const item of inputStates) {
        const stateType = normalizeStateType(item.state_type || item.condition);
        const surfaces = normalizeSurfaces(item.surfaces || item.surface);
        const notes = item.notes !== undefined && item.notes !== null ? String(item.notes).trim() : null;

        const rawId = item.id;
        const isDbId = rawId && !String(rawId).startsWith("temp_") && !String(rawId).startsWith("opt_") && !isNaN(Number(rawId));
        const numericId = isDbId ? Number(rawId) : null;

        if (numericId && existingMap.has(numericId)) {
          // UPDATE existing state
          retainedIds.add(numericId);
          const oldState = existingMap.get(numericId);

          const updated = await sql`
            UPDATE dental_tooth_states
            SET state_type = ${stateType},
                surfaces = ${surfaces},
                notes = ${notes || null},
                updated_by = ${user.id},
                updated_at = NOW()
            WHERE id = ${numericId}
            RETURNING *
          `;

          finalStates.push(updated[0]);

          // Record history
          await sql`
            INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, change_reason)
            VALUES (${item.id}, ${tooth.id}, ${chart.id}, ${patient_id}, ${toothNum}, 'UPDATE', ${JSON.stringify(oldState)}, ${JSON.stringify(updated[0])}, ${user.id}, 'Updated via tooth state editor')
          `;
        } else {
          // INSERT new state
          const inserted = await sql`
            INSERT INTO dental_tooth_states (tooth_id, chart_id, patient_id, tooth_number, state_type, surfaces, notes, created_by, updated_by)
            VALUES (${tooth.id}, ${chart.id}, ${patient_id}, ${toothNum}, ${stateType}, ${surfaces}, ${notes}, ${user.id}, ${user.id})
            RETURNING *
          `;

          finalStates.push(inserted[0]);

          // Record history
          await sql`
            INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, change_reason)
            VALUES (${inserted[0].id}, ${tooth.id}, ${chart.id}, ${patient_id}, ${toothNum}, 'CREATE', NULL, ${JSON.stringify(inserted[0])}, ${user.id}, 'Added via tooth state editor')
          `;
        }
      }

      // REMOVE any states that were active previously but omitted in this save
      for (const oldState of existingStates) {
        if (!retainedIds.has(oldState.id)) {
          await sql`
            UPDATE dental_tooth_states
            SET is_active = false, updated_by = ${user.id}, updated_at = NOW()
            WHERE id = ${oldState.id}
          `;

          await sql`
            INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, change_reason)
            VALUES (${oldState.id}, ${tooth.id}, ${chart.id}, ${patient_id}, ${toothNum}, 'DELETE', ${JSON.stringify(oldState)}, NULL, ${user.id}, 'Removed via tooth state editor')
          `;
        }
      }

      await logAudit(
        user.id,
        "SAVE_TOOTH_STATES",
        "dental_tooth_states",
        tooth.id,
        existingStates,
        finalStates,
        request,
      );

      return Response.json(
        {
          success: true,
          tooth_number: toothNum,
          states: finalStates,
          entry: finalStates[0] || null,
        },
        { status: 200 },
      );
    }

    // MODE B: Single state addition (supports legacy POST & individual additions)
    const stateType = normalizeStateType(body.state_type || body.condition);
    const surfaces = normalizeSurfaces(body.surfaces || body.surface);
    const notes = body.notes || null;

    if (!stateType) {
      return Response.json({ error: "state_type or condition required" }, { status: 400 });
    }

    const inserted = await sql`
      INSERT INTO dental_tooth_states (tooth_id, chart_id, patient_id, tooth_number, state_type, surfaces, notes, created_by, updated_by)
      VALUES (${tooth.id}, ${chart.id}, ${patient_id}, ${toothNum}, ${stateType}, ${surfaces}, ${notes}, ${user.id}, ${user.id})
      RETURNING *
    `;

    await sql`
      INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, change_reason)
      VALUES (${inserted[0].id}, ${tooth.id}, ${chart.id}, ${patient_id}, ${toothNum}, 'CREATE', NULL, ${JSON.stringify(inserted[0])}, ${user.id}, 'Single state added')
    `;

    await logAudit(
      user.id,
      "CREATE_TOOTH_STATE",
      "dental_tooth_states",
      inserted[0].id,
      null,
      inserted[0],
      request,
    );

    return Response.json(
      {
        success: true,
        state: inserted[0],
        entry: inserted[0],
      },
      { status: 201 },
    );
  } catch (e) {
    console.error("Dental chart POST error:", e);
    return Response.json({ error: "Failed to save dental chart state" }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "dental_charting");
    if (denied) return denied;

    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const state_id = url.searchParams.get("state_id") || id;

    if (!state_id) {
      return Response.json({ error: "State id required" }, { status: 400 });
    }

    const body = await request.json();
    const stateType = normalizeStateType(body.state_type || body.condition);
    const surfaces = normalizeSurfaces(body.surfaces || body.surface);
    const notes = body.notes !== undefined ? body.notes : null;

    // Try updating dental_tooth_states first
    const oldRows = await sql`SELECT * FROM dental_tooth_states WHERE id = ${state_id}`;
    if (oldRows.length > 0) {
      const oldState = oldRows[0];
      const txResults = await sql.transaction((tx) => [
        tx`
          UPDATE dental_tooth_states
          SET state_type = ${stateType},
              surfaces = ${surfaces},
              notes = ${notes},
              updated_by = ${user.id},
              updated_at = NOW()
          WHERE id = ${state_id}
          RETURNING *
        `,
        tx`
          INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, change_reason)
          VALUES (${state_id}, ${oldState.tooth_id}, ${oldState.chart_id}, ${oldState.patient_id}, ${oldState.tooth_number}, 'UPDATE', ${JSON.stringify(oldState)}, ${JSON.stringify({ ...oldState, state_type: stateType, surfaces, notes })}, ${user.id}, 'Updated via API')
        `,
      ]);
      const updated = txResults[0] || [];

      await logAudit(
        user.id,
        "UPDATE_TOOTH_STATE",
        "dental_tooth_states",
        parseInt(state_id),
        oldState,
        updated[0],
        request,
      );

      return Response.json({ success: true, state: updated[0], entry: updated[0] });
    }

    return Response.json({ error: "State entry not found" }, { status: 404 });
  } catch (e) {
    console.error("Dental chart PUT error:", e);
    return Response.json({ error: "Failed to update dental chart state" }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "dental_charting");
    if (denied) return denied;

    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const state_id = url.searchParams.get("state_id") || id;

    if (!state_id) {
      return Response.json({ error: "id required" }, { status: 400 });
    }

    // 1. Check dental_tooth_states
    const oldRows = await sql`SELECT * FROM dental_tooth_states WHERE id = ${state_id}`;
    if (oldRows.length > 0) {
      const oldState = oldRows[0];
      await sql.transaction((tx) => [
        tx`
          UPDATE dental_tooth_states
          SET is_active = false, updated_by = ${user.id}, updated_at = NOW()
          WHERE id = ${state_id}
        `,
        tx`
          INSERT INTO dental_tooth_state_history (state_id, tooth_id, chart_id, patient_id, tooth_number, action, previous_state, new_state, changed_by, change_reason)
          VALUES (${state_id}, ${oldState.tooth_id}, ${oldState.chart_id}, ${oldState.patient_id}, ${oldState.tooth_number}, 'DELETE', ${JSON.stringify(oldState)}, NULL, ${user.id}, 'Deleted via API')
        `,
      ]);

      await logAudit(
        user.id,
        "DELETE_TOOTH_STATE",
        "dental_tooth_states",
        parseInt(state_id),
        oldState,
        null,
        request,
      );

      return Response.json({ success: true });
    }

    return Response.json({ error: "State entry not found" }, { status: 404 });
  } catch (e) {
    console.error("Dental chart DELETE error:", e);
    return Response.json({ error: "Failed to delete dental chart state" }, { status: 500 });
  }
}
