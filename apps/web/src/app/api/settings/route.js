import sql from "../utils/sql.js";
import {
  getAuthUser,
  requirePermission,
  logAudit,
} from "../utils/auth-helper.js";
import {
  isValidTimezone,
  setCachedClinicTimezone,
  DEFAULT_CLINIC_TIMEZONE,
} from "../utils/time-service.js";

export async function GET(request) {
  try {
    const user = await getAuthUser(request);
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    const settings =
      await sql`SELECT * FROM dental_clinic_settings ORDER BY category, key`;
    const chairs = await sql`SELECT * FROM dental_chairs ORDER BY name`;
    const obj = {};
    for (const s of settings) obj[s.key] = s.value;
    if (!obj.timezone) {
      obj.timezone = DEFAULT_CLINIC_TIMEZONE;
    }
    return Response.json({ settings: obj, raw: settings, chairs });
  } catch (e) {
    console.error("Get settings error:", e);
    return Response.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const user = await getAuthUser(request);
    const denied = requirePermission(user, "settings_access");
    if (denied) return denied;

    const body = await request.json();
    const { settings, chairs } = body;

    if (settings && Object.keys(settings).length > 0) {
      if (settings.timezone !== undefined) {
        if (!isValidTimezone(settings.timezone)) {
          return Response.json(
            { error: `Invalid IANA timezone identifier: "${settings.timezone}". Please select a valid timezone (e.g. Africa/Cairo, Europe/London, America/New_York).` },
            { status: 400 }
          );
        }
        setCachedClinicTimezone(settings.timezone);
      }

      const entries = Object.entries(settings);

      // Batch insert settings
      const query = `
        INSERT INTO dental_clinic_settings (key, value, updated_at)
        VALUES ${entries.map((_, i) => `($${i * 2 + 1}, $${i * 2 + 2}, NOW())`).join(", ")}
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;

      const values = entries.flatMap(([k, v]) => [k, String(v)]);
      await sql(query, values);
    }

    if (chairs) {
      const activeIds = [];

      // Separate new chairs from updates
      const chairsToUpdate = chairs.filter(c => c.id && c.name?.trim());
      const chairsToInsert = chairs.filter(c => !c.id && c.name?.trim());

      if (chairsToUpdate.length > 0) {
        const updateQuery = `
          UPDATE dental_chairs AS c
          SET name = v.name, room = v.room, is_active = v.is_active::boolean, updated_at = NOW()
          FROM (VALUES ${chairsToUpdate.map((_, i) => `($${i * 4 + 1}::int, $${i * 4 + 2}::text, $${i * 4 + 3}::text, $${i * 4 + 4}::boolean)`).join(", ")}) AS v(id, name, room, is_active)
          WHERE c.id = v.id
        `;
        const updateValues = chairsToUpdate.flatMap(c => [c.id, c.name.trim(), c.room || null, c.is_active !== false]);
        await sql(updateQuery, updateValues);
        activeIds.push(...chairsToUpdate.map(c => Number(c.id)));
      }

      if (chairsToInsert.length > 0) {
        const insertQuery = `
          INSERT INTO dental_chairs (name, room, is_active)
          VALUES ${chairsToInsert.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`).join(", ")}
          ON CONFLICT (name) DO UPDATE SET
            room = EXCLUDED.room,
            is_active = EXCLUDED.is_active,
            updated_at = NOW()
          RETURNING id
        `;
        const insertValues = chairsToInsert.flatMap(c => [c.name.trim(), c.room || null, c.is_active !== false]);
        const inserted = await sql(insertQuery, insertValues);
        activeIds.push(...inserted.map(row => Number(row.id)));
      }

      if (activeIds.length) {
        await sql(
          `UPDATE dental_chairs SET is_active = false, updated_at = NOW() WHERE id <> ALL($1::int[])`,
          [activeIds],
        );
      } else {
        await sql`UPDATE dental_chairs SET is_active = false, updated_at = NOW()`;
      }
    }

    await logAudit(
      user.id,
      "UPDATE_SETTINGS",
      "settings",
      0,
      null,
      settings,
      request,
    );

    const savedSettings =
      await sql`SELECT * FROM dental_clinic_settings ORDER BY category, key`;
    const savedChairs = await sql`SELECT * FROM dental_chairs ORDER BY name`;
    const settingsObj = {};
    for (const s of savedSettings) settingsObj[s.key] = s.value;
    return Response.json({
      success: true,
      settings: settingsObj,
      chairs: savedChairs,
    });
  } catch (e) {
    console.error("Save settings error:", e);
    return Response.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
