const { readFileSync } = require("fs");
const { neon } = require("c:/Users/seifs/Downloads/anything/apps/web/node_modules/@neondatabase/serverless");

const envPath = "c:/Users/seifs/Downloads/anything/apps/web/.env";
const env = readFileSync(envPath, "utf8");
const dbUrl = env
  .split(/\r?\n/)
  .find((line) => line.startsWith("DATABASE_URL="))
  ?.split("=")
  .slice(1)
  .join("=")
  .replace(/^["']|["']$/g, "");

if (!dbUrl) {
  throw new Error("DATABASE_URL not found");
}

const sql = neon(dbUrl);

console.log("🚀 Starting dashboard & template info seeding...");

async function run() {
  // 1. Get or verify Admin user
  const adminRows = await sql`
    SELECT u.id FROM dental_users u
    JOIN dental_roles r ON u.role_id = r.id
    WHERE r.name = 'Administrator'
    LIMIT 1
  `;
  const adminId = adminRows[0]?.id || 1;
  console.log(`Admin user ID: ${adminId}`);

  // 2. Ensure Procedure Categories exist
  console.log("📂 Checking procedure categories...");
  const categories = [
    { name: "Preventive",     name_ar: "الوقاية",          description: "Routine checkups and cleaning" },
    { name: "Restorative",    name_ar: "علاج العصب والحشوات",description: "Fillings and crowns" },
    { name: "Endodontics",    name_ar: "علاج العصب",       description: "Root canal treatments" },
    { name: "Oral Surgery",   name_ar: "جراحة الفم",       description: "Extractions and implants" },
    { name: "Orthodontics",   name_ar: "تقويم الأسنان",    description: "Braces and aligners" },
    { name: "Prosthodontics", name_ar: "التعويضات السنية", description: "Prosthetic dental work" },
    { name: "Periodontics",   name_ar: "أمراض اللثة",      description: "Gum and bone treatments" },
    { name: "Cosmetic",       name_ar: "تجميل الأسنان",    description: "Cosmetic dental procedures" },
  ];

  const catMap = {};
  for (const c of categories) {
    const [r] = await sql`
      INSERT INTO dental_procedure_categories (name, name_ar, description)
      VALUES (${c.name}, ${c.name_ar}, ${c.description})
      ON CONFLICT (name) DO UPDATE SET name_ar = EXCLUDED.name_ar, description = EXCLUDED.description
      RETURNING id, name
    `;
    catMap[r.name] = r.id;
  }

  // 3. Ensure Procedure Templates exist
  console.log("🦷 Checking procedure templates...");
  const templates = [
    // Preventive
    { cat:"Preventive",     name:"Routine Cleaning",            emoji:"🪥", cost:250,   dur:45,  recall:180, desc:"Prophylaxis and oral hygiene instruction" },
    { cat:"Preventive",     name:"Deep Cleaning (Scaling)",     emoji:"🧹", cost:600,   dur:60,  recall:90,  desc:"Full mouth scaling and root planing" },
    { cat:"Preventive",     name:"Fluoride Treatment",          emoji:"💧", cost:120,   dur:20,  recall:180, desc:"Topical fluoride application" },
    { cat:"Preventive",     name:"Dental X-rays (Full Set)",    emoji:"📸", cost:300,   dur:30,  recall:365, desc:"Full mouth radiograph series" },
    { cat:"Preventive",     name:"Oral Cancer Screening",       emoji:"🔍", cost:180,   dur:20,  recall:365, desc:"Soft tissue examination and screening" },
    { cat:"Preventive",     name:"Sealants (per tooth)",        emoji:"🛡️", cost:150,   dur:30,  recall:null, desc:"Protective pit and fissure sealants" },
    // Restorative
    { cat:"Restorative",    name:"Composite Filling",           emoji:"🔧", cost:350,   dur:45,  recall:null, desc:"Tooth-colored composite resin restoration" },
    { cat:"Restorative",    name:"Amalgam Filling",             emoji:"⚙️", cost:250,   dur:40,  recall:null, desc:"Silver amalgam restoration" },
    { cat:"Restorative",    name:"Inlay / Onlay",               emoji:"🧩", cost:1800,  dur:90,  recall:null, desc:"Indirect ceramic or composite restoration" },
    { cat:"Restorative",    name:"Dental Crown (Zirconia)",     emoji:"👑", cost:3500,  dur:90,  recall:null, desc:"Full-coverage zirconia crown" },
    { cat:"Restorative",    name:"Dental Crown (PFM)",          emoji:"🦷", cost:2200,  dur:90,  recall:null, desc:"Porcelain-fused-to-metal crown" },
    { cat:"Restorative",    name:"Dental Bridge (3 unit)",      emoji:"🌉", cost:5500,  dur:120, recall:null, desc:"Three-unit fixed dental bridge" },
    // Endodontics
    { cat:"Endodontics",    name:"Root Canal (Anterior)",       emoji:"🩺", cost:1200,  dur:60,  recall:null, desc:"Anterior single-canal root canal treatment" },
    { cat:"Endodontics",    name:"Root Canal (Premolar)",       emoji:"🩺", cost:1500,  dur:75,  recall:null, desc:"Premolar root canal treatment" },
    { cat:"Endodontics",    name:"Root Canal (Molar)",          emoji:"🩺", cost:1800,  dur:90,  recall:null, desc:"Multi-canal molar root canal treatment" },
    { cat:"Endodontics",    name:"Re-treatment Root Canal",     emoji:"🔄", cost:2200,  dur:90,  recall:null, desc:"Root canal re-treatment for failed cases" },
    // Oral Surgery
    { cat:"Oral Surgery",   name:"Simple Extraction",           emoji:"🔪", cost:400,   dur:30,  recall:null, desc:"Routine tooth extraction" },
    { cat:"Oral Surgery",   name:"Surgical Extraction",         emoji:"⚕️", cost:800,   dur:60,  recall:null, desc:"Surgical removal of impacted tooth" },
    { cat:"Oral Surgery",   name:"Wisdom Tooth Removal",        emoji:"🦷", cost:1200,  dur:60,  recall:null, desc:"Extraction of third molar" },
    { cat:"Oral Surgery",   name:"Dental Implant (Fixture)",    emoji:"🔩", cost:5000,  dur:90,  recall:null, desc:"Titanium implant fixture placement" },
    { cat:"Oral Surgery",   name:"Implant Abutment & Crown",    emoji:"👑", cost:4000,  dur:60,  recall:null, desc:"Implant abutment placement and crown delivery" },
    { cat:"Oral Surgery",   name:"Bone Grafting",               emoji:"🦴", cost:3500,  dur:90,  recall:null, desc:"Bone augmentation for implant site" },
    // Orthodontics
    { cat:"Orthodontics",   name:"Metal Braces (Full)",         emoji:"😁", cost:8000,  dur:60,  recall:30,  desc:"Full arch metal bracket orthodontic treatment" },
    { cat:"Orthodontics",   name:"Ceramic Braces (Full)",       emoji:"😄", cost:11000, dur:60,  recall:30,  desc:"Tooth-colored ceramic bracket treatment" },
    { cat:"Orthodontics",   name:"Invisalign (Full)",           emoji:"🦷", cost:18000, dur:45,  recall:42,  desc:"Full Invisalign clear aligner treatment" },
    { cat:"Orthodontics",   name:"Retainer",                    emoji:"📎", cost:800,   dur:20,  recall:null, desc:"Post-orthodontic retention appliance" },
    { cat:"Orthodontics",   name:"Orthodontic Consultation",    emoji:"📋", cost:200,   dur:30,  recall:null, desc:"Initial orthodontic assessment and records" },
    // Prosthodontics
    { cat:"Prosthodontics", name:"Full Denture (Upper)",        emoji:"😬", cost:4500,  dur:60,  recall:365, desc:"Complete upper denture fabrication" },
    { cat:"Prosthodontics", name:"Full Denture (Lower)",        emoji:"😬", cost:4500,  dur:60,  recall:365, desc:"Complete lower denture fabrication" },
    { cat:"Prosthodontics", name:"Partial Denture",             emoji:"🦷", cost:3000,  dur:60,  recall:365, desc:"Removable partial denture" },
    // Periodontics
    { cat:"Periodontics",   name:"Gum Treatment (Quadrant)",    emoji:"🌿", cost:700,   dur:60,  recall:90,  desc:"Quadrant scaling and root planing" },
    { cat:"Periodontics",   name:"Gum Grafting",                emoji:"🌱", cost:3000,  dur:90,  recall:null, desc:"Connective tissue graft for recession" },
    { cat:"Periodontics",   name:"Pocket Reduction Surgery",    emoji:"✂️", cost:4000,  dur:90,  recall:null, desc:"Osseous surgery for deep pockets" },
    // Cosmetic
    { cat:"Cosmetic",       name:"Teeth Whitening (In-Office)", emoji:"✨", cost:1200,  dur:90,  recall:365, desc:"Professional in-office bleaching" },
    { cat:"Cosmetic",       name:"Teeth Whitening (Take-Home)", emoji:"🏠", cost:600,   dur:20,  recall:180, desc:"Custom tray home bleaching kit" },
    { cat:"Cosmetic",       name:"Porcelain Veneer (per tooth)",emoji:"💎", cost:2500,  dur:90,  recall:null, desc:"Feldspathic or pressed porcelain veneer" },
    { cat:"Cosmetic",       name:"Composite Bonding",           emoji:"🎨", cost:800,   dur:60,  recall:null, desc:"Direct composite resin bonding" },
  ];

  const tmplMap = {};
  for (const t of templates) {
    const existing = await sql`SELECT id FROM dental_procedure_templates WHERE name = ${t.name} LIMIT 1`;
    if (existing.length > 0) {
      tmplMap[t.name] = existing[0].id;
    } else {
      const [r] = await sql`
        INSERT INTO dental_procedure_templates
          (category_id, name, emoji, default_cost, estimated_duration_minutes, description, is_active, recall_interval_days)
        VALUES
          (${catMap[t.cat]}, ${t.name}, ${t.emoji}, ${t.cost}, ${t.dur}, ${t.desc}, true, ${t.recall || null})
        RETURNING id
      `;
      tmplMap[t.name] = r.id;
    }
  }
  console.log(`✓ ${Object.keys(tmplMap).length} procedure templates active`);

  // 4. Link Procedure Templates to Inventory Materials
  console.log("🔗 Linking procedure templates to materials...");
  const inventoryItems = await sql`SELECT id, name FROM dental_inventory_items`;
  const itemMap = Object.fromEntries(inventoryItems.map(i => [i.name, i.id]));

  const templateMaterialsLinks = [
    { template: "Composite Filling", item: "Composite Resin A2 (4g)", qty: 1 },
    { template: "Composite Filling", item: "Cotton Rolls", qty: 4 },
    { template: "Composite Filling", item: "Disposable Saliva Ejectors", qty: 1 },
    { template: "Composite Filling", item: "Latex Examination Gloves (M)", qty: 2 },
    { template: "Routine Cleaning", item: "Dental Bibs", qty: 1 },
    { template: "Routine Cleaning", item: "Disposable Saliva Ejectors", qty: 1 },
    { template: "Routine Cleaning", item: "Latex Examination Gloves (M)", qty: 2 },
    { template: "Deep Cleaning (Scaling)", item: "Chlorhexidine 0.2% Mouthwash", qty: 1 },
    { template: "Deep Cleaning (Scaling)", item: "Latex Examination Gloves (M)", qty: 2 },
    { template: "Root Canal (Molar)", item: "Lidocaine 2% Cartridges", qty: 2 },
    { template: "Root Canal (Molar)", item: "Paper Points (Assorted)", qty: 1 },
    { template: "Root Canal (Molar)", item: "Irrigation Syringes 5ml", qty: 2 },
    { template: "Simple Extraction", item: "Lidocaine 2% Cartridges", qty: 2 },
    { template: "Simple Extraction", item: "Latex Examination Gloves (M)", qty: 2 },
    { template: "Simple Extraction", item: "Cotton Rolls", qty: 4 },
    { template: "Dental Crown (Zirconia)", item: "Glass Ionomer Cement", qty: 1 },
    { template: "Dental Crown (Zirconia)", item: "Cotton Rolls", qty: 4 },
    { template: "Teeth Whitening (In-Office)", item: "Dental Bibs", qty: 1 },
    { template: "Teeth Whitening (In-Office)", item: "Disposable Saliva Ejectors", qty: 2 },
  ];

  await sql`DELETE FROM dental_procedure_template_materials`;
  for (const link of templateMaterialsLinks) {
    const tid = tmplMap[link.template];
    const iid = itemMap[link.item];
    if (tid && iid) {
      await sql`
        INSERT INTO dental_procedure_template_materials (template_id, inventory_item_id, quantity_used)
        VALUES (${tid}, ${iid}, ${link.qty})
      `;
    }
  }
  console.log("✓ Procedure template materials linked successfully");

  // 5. Ensure Patients exist
  const patients = await sql`SELECT id, first_name, last_name FROM dental_patients WHERE is_active = true ORDER BY id ASC`;
  if (patients.length === 0) {
    console.error("No patients found! Please run seed-demo.mjs first.");
    return;
  }
  console.log(`Found ${patients.length} patients`);

  // Ensure Dentists and Chairs exist
  const dentists = await sql`
    SELECT u.id, u.first_name, u.last_name FROM dental_users u
    JOIN dental_roles r ON u.role_id = r.id
    WHERE r.name = 'Dentist' OR r.name = 'Administrator'
    ORDER BY u.id ASC
  `;
  const chairs = await sql`SELECT id, name FROM dental_chairs WHERE is_active = true ORDER BY id ASC`;
  console.log(`Found ${dentists.length} dentists and ${chairs.length} chairs`);

  // 6. Refresh Appointments for TODAY
  console.log("📅 Seeding TODAY's appointments & live clinic activity...");

  // Remove existing today appointments cleanly respecting FKs
  const todayApptIds = (await sql`SELECT id FROM dental_appointments WHERE DATE(scheduled_at) = CURRENT_DATE`).map(a => a.id);
  if (todayApptIds.length > 0) {
    await sql`UPDATE dental_invoices SET appointment_id = NULL WHERE appointment_id = ANY(${todayApptIds})`;
    await sql`DELETE FROM dental_appointment_procedures WHERE appointment_id = ANY(${todayApptIds})`;
    await sql`DELETE FROM dental_appointments WHERE id = ANY(${todayApptIds})`;
  }

  const makeTodayDate = (hour, minute) => {
    const d = new Date();
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  const todaySchedule = [
    {
      patIdx: 0, denIdx: 0, chairIdx: 0,
      time: makeTodayDate(8, 30), dur: 45,
      type: "Routine Cleaning", status: "completed",
      note: "Routine 6-month cleaning, no complications",
      price: 250, payMethod: "cash"
    },
    {
      patIdx: 1, denIdx: 0, chairIdx: 1,
      time: makeTodayDate(9, 15), dur: 45,
      type: "Composite Filling", status: "completed",
      note: "Mesial restoration on tooth 36",
      price: 350, payMethod: "card"
    },
    {
      patIdx: 2, denIdx: 1, chairIdx: 2,
      time: makeTodayDate(10, 0), dur: 90,
      type: "Root Canal (Molar)", status: "in_treatment",
      note: "Tooth 46 pulpectomy in progress",
      price: 1800, payMethod: "card", partialPaid: 600
    },
    {
      patIdx: 3, denIdx: 0, chairIdx: 0,
      time: makeTodayDate(10, 30), dur: 45,
      type: "Orthodontic Consultation", status: "arrived",
      note: "Patient waiting in reception area",
      price: 200, payMethod: null
    },
    {
      patIdx: 4, denIdx: 2, chairIdx: 3,
      time: makeTodayDate(11, 0), dur: 30,
      type: "Dental X-rays (Full Set)", status: "arrived",
      note: "Pre-treatment panoramic and bitewings",
      price: 300, payMethod: null
    },
    {
      patIdx: 5, denIdx: 1, chairIdx: 2,
      time: makeTodayDate(11, 45), dur: 60,
      type: "Deep Cleaning (Scaling)", status: "scheduled",
      note: "Upper right quadrant scaling",
      price: 600, payMethod: null
    },
    {
      patIdx: 6, denIdx: 0, chairIdx: 1,
      time: makeTodayDate(13, 0), dur: 90,
      type: "Dental Crown (Zirconia)", status: "scheduled",
      note: "Crown fitting and cementation",
      price: 3500, payMethod: null
    },
    {
      patIdx: 7, denIdx: 2, chairIdx: 4,
      time: makeTodayDate(14, 15), dur: 60,
      type: "Teeth Whitening (In-Office)", status: "confirmed",
      note: "Full session with home kit",
      price: 1200, payMethod: null
    },
    {
      patIdx: 8, denIdx: 1, chairIdx: 0,
      time: makeTodayDate(15, 30), dur: 45,
      type: "Composite Filling", status: "scheduled",
      note: "Class II occlusal composite",
      price: 350, payMethod: null
    },
    {
      patIdx: 9, denIdx: 0, chairIdx: 1,
      time: makeTodayDate(16, 30), dur: 45,
      type: "Routine Cleaning", status: "scheduled",
      note: "Periodic checkup and polishing",
      price: 250, payMethod: null
    },
  ];

  let todayInvoiceNum = Math.floor(Math.random() * 5000) + 5000;
  for (const item of todaySchedule) {
    todayInvoiceNum++;
    const pat = patients[item.patIdx % patients.length];
    const den = dentists[item.denIdx % dentists.length];
    const chr = chairs[item.chairIdx % chairs.length];

    const [appt] = await sql`
      INSERT INTO dental_appointments
        (patient_id, dentist_id, chair_id, scheduled_at, duration_minutes,
         treatment_type, status, notes, created_by, created_at, updated_at)
      VALUES
        (${pat.id}, ${den.id}, ${chr.id}, ${item.time.toISOString()}, ${item.dur},
         ${item.type}, ${item.status}, ${item.note}, ${adminId}, ${item.time.toISOString()}, ${item.time.toISOString()})
      RETURNING id
    `;

    // Link appointment procedure
    const tid = tmplMap[item.type];
    if (tid) {
      await sql`
        INSERT INTO dental_appointment_procedures (appointment_id, template_id, status, created_at)
        VALUES (${appt.id}, ${tid}, ${item.status}, ${item.time.toISOString()})
        ON CONFLICT DO NOTHING
      `;
    }

    // Invoices & Payments for completed/partial items today
    if (item.status === "completed" || item.partialPaid) {
      const isFull = item.status === "completed";
      const paidAmt = isFull ? item.price : item.partialPaid;
      const invStatus = isFull ? "paid" : "partial";

      const [inv] = await sql`
        INSERT INTO dental_invoices
          (invoice_number, patient_id, appointment_id, subtotal, discount, discount_type,
           tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
        VALUES
          (${`INV-${todayInvoiceNum}`}, ${pat.id}, ${appt.id}, ${item.price}, 0, 'fixed',
           0, 0, ${item.price}, ${paidAmt}, ${invStatus}, ${item.time.toISOString().slice(0, 10)},
           ${adminId}, ${item.time.toISOString()}, ${item.time.toISOString()})
        RETURNING id
      `;

      await sql`
        INSERT INTO dental_invoice_items (invoice_id, description, quantity, unit_price, total, created_at)
        VALUES (${inv.id}, ${item.type}, 1, ${item.price}, ${item.price}, ${item.time.toISOString()})
      `;

      if (paidAmt > 0 && item.payMethod) {
        await sql`
          INSERT INTO dental_payments (invoice_id, patient_id, amount, method, received_by, created_at)
          VALUES (${inv.id}, ${pat.id}, ${paidAmt}, ${item.payMethod}, ${adminId}, ${item.time.toISOString()})
        `;
      }
    }
  }
  console.log(`✓ Seeded ${todaySchedule.length} appointments for today with realistic statuses`);

  // 7. Ensure Daily Revenue for the past 7 days (Days -1 to -7)
  console.log("📈 Seeding daily payments for the past 7 days...");
  for (let d = 1; d <= 7; d++) {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - d);
    pastDate.setHours(11, 0, 0, 0);

    const checkExisting = await sql`
      SELECT count(*) FROM dental_payments
      WHERE DATE(created_at) = DATE(${pastDate.toISOString()})
    `;
    if (Number(checkExisting[0].count) === 0) {
      const pat = patients[d % patients.length];
      const dailyAmount = 1800 + (d * 340);
      const [inv] = await sql`
        INSERT INTO dental_invoices
          (invoice_number, patient_id, subtotal, discount, discount_type,
           tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
        VALUES
          (${`INV-HIST-${d}-${Date.now()}`}, ${pat.id}, ${dailyAmount}, 0, 'fixed',
           0, 0, ${dailyAmount}, ${dailyAmount}, 'paid', ${pastDate.toISOString().slice(0, 10)},
           ${adminId}, ${pastDate.toISOString()}, ${pastDate.toISOString()})
        RETURNING id
      `;
      await sql`
        INSERT INTO dental_payments (invoice_id, patient_id, amount, method, received_by, created_at)
        VALUES (${inv.id}, ${pat.id}, ${dailyAmount}, 'card', ${adminId}, ${pastDate.toISOString()})
      `;
    }
  }
  console.log("✓ Past 7 days daily payments verified");

  // 8. Ensure Monthly Revenue for the past 6 months
  console.log("📊 Seeding monthly revenue trend for past 6 months...");
  for (let m = 1; m <= 6; m++) {
    const monthDate = new Date();
    monthDate.setMonth(monthDate.getMonth() - m);
    monthDate.setDate(15);
    monthDate.setHours(14, 0, 0, 0);

    const checkMonth = await sql`
      SELECT count(*) FROM dental_payments
      WHERE DATE_TRUNC('month', created_at) = DATE_TRUNC('month', ${monthDate.toISOString()}::timestamptz)
    `;
    if (Number(checkMonth[0].count) < 3) {
      const amounts = [14000, 18500, 21000];
      for (let i = 0; i < amounts.length; i++) {
        const pDate = new Date(monthDate);
        pDate.setDate(5 + i * 8);
        const pat = patients[(m + i) % patients.length];
        const [inv] = await sql`
          INSERT INTO dental_invoices
            (invoice_number, patient_id, subtotal, discount, discount_type,
             tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
          VALUES
            (${`INV-M${m}-${i}-${Date.now()}`}, ${pat.id}, ${amounts[i]}, 0, 'fixed',
             0, 0, ${amounts[i]}, ${amounts[i]}, 'paid', ${pDate.toISOString().slice(0, 10)},
             ${adminId}, ${pDate.toISOString()}, ${pDate.toISOString()})
          RETURNING id
        `;
        await sql`
          INSERT INTO dental_payments (invoice_id, patient_id, amount, method, received_by, created_at)
          VALUES (${inv.id}, ${pat.id}, ${amounts[i]}, 'bank_transfer', ${adminId}, ${pDate.toISOString()})
        `;
      }
    }
  }
  console.log("✓ 6-month revenue trend verified");

  // 9. Ensure Inventory Alert items (low stock + expiring soon)
  console.log("📦 Verifying inventory item alerts...");
  await sql`
    UPDATE dental_inventory_items
    SET quantity = 5, min_quantity = 15
    WHERE name LIKE '%Paper Points%' OR name LIKE '%Cotton Rolls%'
  `;
  await sql`
    UPDATE dental_inventory_items
    SET expiry_date = CURRENT_DATE + INTERVAL '12 days'
    WHERE name LIKE '%Temporary Filling%' OR name LIKE '%Glass Ionomer%'
  `;
  console.log("✓ Inventory alerts configured");

  console.log("🎉 All dashboard and template data successfully seeded!");
}

run().catch(err => {
  console.error("Error during seeding:", err);
  process.exit(1);
});
