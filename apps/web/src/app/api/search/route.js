import sql from "../utils/sql.js";
import { getAuthUser } from "../utils/auth-helper.js";

export async function GET(request) {
  const user = await getAuthUser(request);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";

  if (q.length < 2) {
    return Response.json({ Patients: [], Appointments: [], Procedures: [] });
  }

  const searchStr = `%${q}%`;
  
  try {
    const canViewPatients = user.role_name === "Administrator" || (user.permissions && user.permissions.includes("view_patients"));
    const canViewProcedures = user.role_name === "Administrator" || (user.permissions && user.permissions.includes("view_procedures"));

    // Fetch currency from settings
    const currencyRes = await sql`SELECT value FROM dental_clinic_settings WHERE key = 'currency' LIMIT 1`;
    const currency = currencyRes.length && currencyRes[0].value ? currencyRes[0].value : "SAR";

    // Search Patients only if authorized
    let patients = [];
    if (canViewPatients) {
      patients = await sql`
        SELECT id, first_name, last_name, national_id, file_number
        FROM dental_patients
        WHERE first_name ILIKE ${searchStr}
           OR last_name ILIKE ${searchStr}
           OR national_id ILIKE ${searchStr}
           OR file_number ILIKE ${searchStr}
        LIMIT 5
      `;
    }

    // Search Procedures only if authorized
    let procedures = [];
    if (canViewProcedures) {
      procedures = await sql`
        SELECT id, name, emoji, default_cost
        FROM dental_procedure_templates
        WHERE name ILIKE ${searchStr}
        LIMIT 5
      `;
    }

    // Prepare Results
    const results = {
      Patients: patients.map(p => ({
        id: p.id,
        title: `${p.first_name} ${p.last_name}`,
        subtitle: `File: ${p.file_number} | ID: ${p.national_id || '-'}`,
        url: `/patients/${p.id}`
      })),
      Procedures: procedures.map(p => ({
        id: p.id,
        title: p.name,
        subtitle: `Default Cost: ${p.default_cost} ${currency}`,
        url: `/procedures`
      }))
    };

    return Response.json(results);
  } catch (e) {
    console.error("Search error:", e);
    return Response.json({ error: "Search failed" }, { status: 500 });
  }
}
