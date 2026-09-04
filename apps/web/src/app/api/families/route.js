import sql from "../utils/sql.js";
import { getAuthUser, requirePermission } from "../utils/auth-helper.js";

export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_patients");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { name, primary_contact_id, member_ids } = body;

    if (!name || !primary_contact_id) {
      return Response.json(
        { error: "Family name and primary contact are required" },
        { status: 400 },
      );
    }

    // Create the family
    const family = await sql`
      INSERT INTO dental_families (name, primary_contact_id)
      VALUES (${name}, ${primary_contact_id})
      RETURNING *
    `;

    const familyId = family[0].id;
    
    // Add members
    const idsToUpdate = [primary_contact_id, ...(member_ids || [])];
    
    await sql`
      UPDATE dental_patients
      SET family_id = ${familyId}
      WHERE id = ANY(${idsToUpdate})
    `;

    return Response.json({ family: family[0] });
  } catch (error) {
    console.error("Family creation error:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PUT(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_patients");
  if (denied) return denied;

  try {
    const body = await request.json();
    const { family_id, patient_id } = body;

    if (!family_id || !patient_id) {
      return Response.json(
        { error: "family_id and patient_id required" },
        { status: 400 },
      );
    }

    await sql`
      UPDATE dental_patients
      SET family_id = ${family_id}
      WHERE id = ${patient_id}
    `;

    return Response.json({ success: true });
  } catch (error) {
    console.error("Family update error:", error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
