/**
 * Dream Dental — Demo Data Seed Script
 * Run with: node scripts/seed-demo.mjs
 *
 * Wipes all clinic data and loads a realistic demo dataset.
 */
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

// Load web/.env
const envPath = join(process.cwd(), ".env");
const env = readFileSync(envPath, "utf8");

const DATABASE_URL = env
  .split(/\r?\n/)
  .find((line) => line.startsWith("DATABASE_URL="))
  ?.split("=")
  .slice(1)
  .join("=")
  .replace(/^["']|["']$/g, "");

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL not found in web/.env");
}

process.env.DATABASE_URL = DATABASE_URL;
const sql = neon(DATABASE_URL);
const { syncCommissionsForInvoices } = await import("../src/app/api/commissions/sync/route.js");

// ─── helpers ───────────────────────────────────────────────────────────────
const daysAgo  = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const daysFrom = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const todayAt  = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };

// ─── 1. WIPE ───────────────────────────────────────────────────────────────
async function wipe() {
  console.log("🗑  Wiping existing data…");
  // TRUNCATE CASCADE handles FK ordering automatically
  const tables = [
    "dental_lab_orders",
    "dental_doctor_commissions",
    "dental_payroll_sheets",
    "dental_procedure_commissions",
    "dental_doctor_schedules",
    "dental_attendance_logs",
    "dental_audit_logs",
    "dental_payments",
    "dental_invoice_items",
    "dental_invoices",
    "dental_appointment_procedures",
    "dental_procedure_template_materials",
    "dental_procedure_templates",
    "dental_procedure_categories",
    "dental_treatment_plan_items",
    "dental_treatment_plans",
    "dental_appointments",
    "dental_patient_timeline",
    "dental_medical_history",
    "dental_patient_addresses",
    "dental_patient_phones",
    "dental_patients",
    "dental_inventory_items",
    "dental_inventory_categories",
    "dental_chairs",
    "dental_sessions",
    "dental_users",
    "dental_roles",
  ];
  for (const t of tables) {
    try {
      await sql("TRUNCATE TABLE " + t + " RESTART IDENTITY CASCADE");
    } catch (e) {
      console.warn(`   ⚠ TRUNCATE failed for ${t}: ${e.message}`);
    }
  }
  console.log("   ✓ Done");
}


// ─── 1b. ROLES & ADMIN ─────────────────────────────────────────────────────
async function seedRolesAndAdmin() {
  console.log("🔐  Seeding roles & admin…");

  // Schema: id, name, description, is_custom, created_at, updated_at
  const roles = [
    { name: "Administrator", description: "Full system access" },
    { name: "Dentist",      description: "Clinical staff with patient access" },
    { name: "Receptionist", description: "Front desk and scheduling" },
    { name: "Assistant",    description: "Dental assistant with limited access" },
  ];

  for (const r of roles) {
    await sql`
      INSERT INTO dental_roles (name, description, is_custom)
      VALUES (${r.name}, ${r.description}, false)
      ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description`;
  }

  const [adminRole] = await sql`SELECT id FROM dental_roles WHERE name = 'Administrator'`;
  const hash = await bcrypt.hash("12345678", 10);
  const [admin] = await sql`
    INSERT INTO dental_users (email, password_hash, first_name, last_name, role_id, phone, is_active)
    VALUES ('admin@dreamdental.com', ${hash}, 'Admin', 'User', ${adminRole.id}, '+966500000000', true)
    ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role_id = EXCLUDED.role_id
    RETURNING id`;

  console.log(`   ✓ Roles created, admin id=${admin.id}`);
  await sql`
  INSERT INTO dental_role_permissions (role_id, permission_id)
  SELECT ${adminRole.id}, id
  FROM dental_permissions
  ON CONFLICT DO NOTHING
  `;
  return admin.id;
}


// ─── 2. CHAIRS ─────────────────────────────────────────────────────────────
async function seedChairs() {
  console.log("🪑  Seeding chairs…");
  const chairs = [
    { name: "Chair 1", room: "Treatment Room A" },
    { name: "Chair 2", room: "Treatment Room A" },
    { name: "Chair 3", room: "Treatment Room B" },
    { name: "Chair 4", room: "Treatment Room B" },
    { name: "Chair 5", room: "Surgical Suite"   },
  ];
  const ids = [];
  for (const c of chairs) {
    const [r] = await sql`
      INSERT INTO dental_chairs (name, room, is_active)
      VALUES (${c.name}, ${c.room}, true)
      ON CONFLICT (name) DO UPDATE SET room = EXCLUDED.room, is_active = true
      RETURNING id`;
    ids.push(r.id);
  }
  console.log(`   ✓ ${ids.length} chairs`);
  return ids;
}

// ─── 3. DENTISTS ───────────────────────────────────────────────────────────
async function seedDentists() {
  console.log("👨‍⚕️  Seeding dentists…");
  const [dentistRole] = await sql`SELECT id FROM dental_roles WHERE name = 'Dentist' LIMIT 1`;
  if (!dentistRole) { console.log("   ⚠ No Dentist role — skipping"); return []; }
  const hash = await bcrypt.hash("Demo@1234", 10);
  const dentists = [
    { first_name: "Sarah",  last_name: "Al-Hassan", email: "sarah@dreamdental.com",  phone: "+966501234001" },
    { first_name: "Omar",   last_name: "Khalid",    email: "omar@dreamdental.com",   phone: "+966501234002" },
    { first_name: "Fatima", last_name: "Nasser",    email: "fatima@dreamdental.com", phone: "+966501234003" },
  ];
  const ids = [];
  for (const d of dentists) {
    const [r] = await sql`
      INSERT INTO dental_users (email, password_hash, first_name, last_name, role_id, phone, is_active)
      VALUES (${d.email}, ${hash}, ${d.first_name}, ${d.last_name}, ${dentistRole.id}, ${d.phone}, true)
      ON CONFLICT (email) DO UPDATE SET first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name
      RETURNING id`;
    ids.push(r.id);
  }
  console.log(`   ✓ ${ids.length} dentists`);
  return ids;
}

// ─── 4. PROCEDURE CATEGORIES & TEMPLATES ───────────────────────────────────
async function seedProcedures() {
  console.log("🦷  Seeding procedures…");

  // Categories — schema: id, name, name_ar, description, created_at
  const categories = [
    { name: "Preventive",     name_ar: "الوقاية",          description: "Preventive dental care" },
    { name: "Restorative",    name_ar: "الترميم",          description: "Restorative treatments" },
    { name: "Orthodontics",   name_ar: "تقويم الأسنان",    description: "Orthodontic treatments" },
    { name: "Oral Surgery",   name_ar: "جراحة الفم",       description: "Surgical procedures" },
    { name: "Endodontics",    name_ar: "علاج العصب",       description: "Root canal and pulp treatments" },
    { name: "Prosthodontics", name_ar: "التعويضات السنية", description: "Prosthetic dental work" },
    { name: "Periodontics",   name_ar: "أمراض اللثة",      description: "Gum and bone treatments" },
    { name: "Cosmetic",       name_ar: "تجميل الأسنان",    description: "Cosmetic dental procedures" },
  ];
  const catIds = {};
  for (const c of categories) {
    const [r] = await sql`
      INSERT INTO dental_procedure_categories (name, name_ar, description)
      VALUES (${c.name}, ${c.name_ar}, ${c.description})
      ON CONFLICT (name) DO UPDATE SET name_ar = EXCLUDED.name_ar
      RETURNING id, name`;
    catIds[c.name] = r.id;
  }

  // Templates — schema: id, name, name_ar, category_id, default_cost, estimated_duration_minutes,
  //             description, emoji, color_tag, is_active, recall_interval_days, created_at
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

  const tmplIds = {};
  for (const t of templates) {
    const [r] = await sql`
      INSERT INTO dental_procedure_templates
        (category_id, name, emoji, default_cost, estimated_duration_minutes, description, is_active, recall_interval_days)
      VALUES
        (${catIds[t.cat]}, ${t.name}, ${t.emoji}, ${t.cost}, ${t.dur}, ${t.desc}, true, ${t.recall || null})
      ON CONFLICT DO NOTHING
      RETURNING id, name`;
    if (r) tmplIds[t.name] = r.id;
  }
  console.log(`   ✓ ${Object.keys(tmplIds).length} procedure templates across ${categories.length} categories`);
  return tmplIds;
}

// ─── 5. INVENTORY ──────────────────────────────────────────────────────────
async function seedInventory() {
  console.log("📦  Seeding inventory…");

  // Schema: id, name, sku, category_id, quantity, unit, min_quantity, unit_cost,
  //         selling_price, expiry_date, supplier_name, is_active, created_at
  const cats = ["Consumables", "Instruments", "Medications", "Restorative Materials", "Protective Equipment", "Imaging"];
  const catIds = {};
  for (const c of cats) {
    const [r] = await sql`
      INSERT INTO dental_inventory_categories (name)
      VALUES (${c}) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id, name`;
    catIds[c] = r.id;
  }

  const exp6m  = daysFrom(180).toISOString().slice(0, 10);
  const exp12m = daysFrom(365).toISOString().slice(0, 10);
  const exp2y  = daysFrom(730).toISOString().slice(0, 10);

  const items = [
    // Consumables
    { cat:"Consumables", name:"Latex Examination Gloves (M)", sku:"GLV-M-100",  qty:450,  min:100, unit:"box",  cost:35,   sell:null, sup:"MedPro Supplies",     exp:exp12m },
    { cat:"Consumables", name:"Surgical Masks (3-ply)",       sku:"MSK-3P-50",  qty:320,  min:100, unit:"box",  cost:25,   sell:null, sup:"SafeGuard Medical",   exp:exp12m },
    { cat:"Consumables", name:"Disposable Saliva Ejectors",   sku:"SAL-EJ-100", qty:800,  min:200, unit:"pcs",  cost:12,   sell:null, sup:"DentSupply Co.",      exp:exp2y  },
    { cat:"Consumables", name:"Dental Bibs",                  sku:"BIB-250",    qty:1200, min:300, unit:"pcs",  cost:18,   sell:null, sup:"DentSupply Co.",      exp:exp2y  },
    { cat:"Consumables", name:"Cotton Rolls",                 sku:"CTN-RL-500", qty:2400, min:500, unit:"pcs",  cost:22,   sell:null, sup:"MedPro Supplies",     exp:exp2y  },
    { cat:"Consumables", name:"Paper Points (Assorted)",      sku:"PPT-AST",    qty:8,    min:10,  unit:"box",  cost:30,   sell:null, sup:"Dentsply Sirona",     exp:exp2y  },
    { cat:"Consumables", name:"Irrigation Syringes 5ml",      sku:"IRR-SYR-50", qty:95,   min:50,  unit:"pcs",  cost:45,   sell:null, sup:"SafeGuard Medical",   exp:exp2y  },
    // Restorative Materials
    { cat:"Restorative Materials", name:"Composite Resin A2 (4g)",  sku:"CMP-A2-4G", qty:22, min:5, unit:"syr", cost:85,  sell:350, sup:"3M Dental",           exp:exp12m },
    { cat:"Restorative Materials", name:"Composite Resin A3 (4g)",  sku:"CMP-A3-4G", qty:18, min:5, unit:"syr", cost:85,  sell:350, sup:"3M Dental",           exp:exp12m },
    { cat:"Restorative Materials", name:"Glass Ionomer Cement",      sku:"GIC-STD",   qty:12, min:4, unit:"kit", cost:120, sell:null, sup:"GC Corporation",      exp:exp6m  },
    { cat:"Restorative Materials", name:"Dental Amalgam Capsules",   sku:"ALM-2SP",   qty:140,min:50,unit:"pcs", cost:15,  sell:null, sup:"Dentsply Sirona",     exp:exp12m },
    { cat:"Restorative Materials", name:"Zinc Phosphate Cement",     sku:"ZPC-STD",   qty:6,  min:3, unit:"kit", cost:95,  sell:null, sup:"GC Corporation",      exp:exp6m  },
    { cat:"Restorative Materials", name:"Temporary Filling Material",sku:"TMP-FILL",  qty:9,  min:3, unit:"kit", cost:60,  sell:null, sup:"DentSupply Co.",      exp:exp12m },
    // Medications
    { cat:"Medications", name:"Lidocaine 2% Cartridges",       sku:"LDC-2%-50",  qty:180, min:50,  unit:"pcs",  cost:8,   sell:null, sup:"Septodont",           exp:exp12m },
    { cat:"Medications", name:"Articaine 4% Cartridges",       sku:"ART-4%-50",  qty:120, min:40,  unit:"pcs",  cost:12,  sell:null, sup:"Septodont",           exp:exp12m },
    { cat:"Medications", name:"Amoxicillin 500mg (20s)",       sku:"AMX-500-20", qty:35,  min:10,  unit:"strip",cost:18,  sell:null, sup:"Al-Nahdi Pharmacy",   exp:exp6m  },
    { cat:"Medications", name:"Ibuprofen 400mg (20s)",         sku:"IBU-400-20", qty:40,  min:10,  unit:"strip",cost:12,  sell:null, sup:"Al-Nahdi Pharmacy",   exp:exp6m  },
    { cat:"Medications", name:"Chlorhexidine 0.2% Mouthwash",  sku:"CHX-02-500", qty:24,  min:6,   unit:"btl",  cost:25,  sell:null, sup:"Colgate Professional",exp:exp12m },
    // Instruments
    { cat:"Instruments", name:"Dental Probe (Williams)",       sku:"PRB-WLM",   qty:15, min:5, unit:"pcs", cost:45,   sell:null, sup:"Hu-Friedy",   exp:null },
    { cat:"Instruments", name:"Excavator Set (5-piece)",       sku:"EXC-5PC",   qty:8,  min:3, unit:"set", cost:120,  sell:null, sup:"Hu-Friedy",   exp:null },
    { cat:"Instruments", name:"Dental Mirror #5",              sku:"MIR-5",     qty:25, min:8, unit:"pcs", cost:18,   sell:null, sup:"Hu-Friedy",   exp:null },
    { cat:"Instruments", name:"High-Speed Handpiece (NSK)",    sku:"HS-HP-NSK", qty:4,  min:2, unit:"pcs", cost:1200, sell:null, sup:"NSK Dental",  exp:null },
    { cat:"Instruments", name:"Low-Speed Handpiece (NSK)",     sku:"LS-HP-NSK", qty:3,  min:2, unit:"pcs", cost:800,  sell:null, sup:"NSK Dental",  exp:null },
    // Protective Equipment
    { cat:"Protective Equipment", name:"Safety Eyewear (Patient)", sku:"EYE-PAT", qty:20, min:5, unit:"pcs", cost:25,  sell:null, sup:"SafeGuard Medical", exp:null },
    { cat:"Protective Equipment", name:"Lead Apron (Adult)",        sku:"LAP-ADT", qty:4,  min:2, unit:"pcs", cost:450, sell:null, sup:"Dentsply Sirona",   exp:null },
    { cat:"Protective Equipment", name:"Thyroid Collar",             sku:"THY-COL", qty:3,  min:2, unit:"pcs", cost:120, sell:null, sup:"Dentsply Sirona",   exp:null },
    // Imaging
    { cat:"Imaging", name:"Dental X-ray Film (Size 2)", sku:"XRF-S2-150", qty:280, min:100, unit:"pcs", cost:3,  sell:null, sup:"Kodak Dental", exp:exp12m },
    { cat:"Imaging", name:"Panoramic X-ray Film",       sku:"PAN-XRF",    qty:45,  min:15,  unit:"pcs", cost:12, sell:null, sup:"Kodak Dental", exp:exp12m },
  ];

  const ids = [];
  for (const it of items) {
    const [r] = await sql`
      INSERT INTO dental_inventory_items
        (category_id, name, sku, quantity, min_quantity, unit,
         unit_cost, selling_price, supplier_name, expiry_date, is_active)
      VALUES
        (${catIds[it.cat]}, ${it.name}, ${it.sku}, ${it.qty}, ${it.min}, ${it.unit},
         ${it.cost}, ${it.sell ?? 0}, ${it.sup}, ${it.exp || null}, true)
      ON CONFLICT DO NOTHING RETURNING id`;
    if (r) ids.push(r.id);
  }
  console.log(`   ✓ ${ids.length} inventory items`);
  return ids;
}

// ─── 6. PATIENTS ───────────────────────────────────────────────────────────
async function seedPatients(createdBy) {
  console.log("👥  Seeding patients…");
  const patients = [
    { file:"PT-0001", first:"Mohammed", last:"Al-Rashid",   dob:"1985-03-15", gender:"male",   blood:"O+",  email:"m.alrashid@gmail.com",  phone:"+966501111001", city:"Riyadh",    notes:"Mild dental anxiety. Prefers morning appointments." },
    { file:"PT-0002", first:"Aisha",    last:"Al-Zahra",    dob:"1992-07-22", gender:"female", blood:"A+",  email:"aisha.z@hotmail.com",    phone:"+966501111002", city:"Riyadh",    notes:"Pregnant (2nd trimester). Avoid X-rays." },
    { file:"PT-0003", first:"Khalid",   last:"Ibn-Saud",    dob:"1978-11-05", gender:"male",   blood:"B+",  email:"khalid.s@yahoo.com",     phone:"+966501111003", city:"Jeddah",    notes:"Diabetic Type 2. Monitor healing carefully." },
    { file:"PT-0004", first:"Fatima",   last:"Al-Otaibi",   dob:"2001-02-18", gender:"female", blood:"AB-", email:"fatima.o@gmail.com",     phone:"+966501111004", city:"Riyadh",    notes:"Orthodontic patient. Currently in Phase 1." },
    { file:"PT-0005", first:"Abdullah", last:"Al-Ghamdi",   dob:"1965-09-30", gender:"male",   blood:"O-",  email:"abd.ghamdi@outlook.com", phone:"+966501111005", city:"Dammam",    notes:"Full denture patient. Recall every 6 months." },
    { file:"PT-0006", first:"Noura",    last:"Al-Sultan",   dob:"1995-04-12", gender:"female", blood:"A-",  email:"noura.s@gmail.com",      phone:"+966501111006", city:"Riyadh",    notes:"Penicillin allergy — use alternative antibiotics." },
    { file:"PT-0007", first:"Omar",     last:"Al-Harbi",    dob:"1988-12-01", gender:"male",   blood:"B-",  email:"omar.h@gmail.com",       phone:"+966501111007", city:"Mecca",     notes:"Smoker. High caries risk." },
    { file:"PT-0008", first:"Maryam",   last:"Al-Shehri",   dob:"1975-06-28", gender:"female", blood:"O+",  email:"maryam.sh@hotmail.com",  phone:"+966501111008", city:"Riyadh",    notes:"Hypertensive. Check BP before procedures." },
    { file:"PT-0009", first:"Faisal",   last:"Al-Dossari",  dob:"2000-08-14", gender:"male",   blood:"A+",  email:"faisal.d@gmail.com",     phone:"+966501111009", city:"Al-Khobar", notes:"Student. Sensitive teeth." },
    { file:"PT-0010", first:"Hessa",    last:"Al-Mutairi",  dob:"1983-01-09", gender:"female", blood:"AB+", email:"hessa.m@gmail.com",      phone:"+966501111010", city:"Riyadh",    notes:"Bruxism — wears night guard." },
    { file:"PT-0011", first:"Tariq",    last:"Al-Qahtani",  dob:"1990-05-17", gender:"male",   blood:"O+",  email:"tariq.q@yahoo.com",      phone:"+966501111011", city:"Riyadh",    notes:"Implant patient. Post-op follow-up required." },
    { file:"PT-0012", first:"Reem",     last:"Al-Anazi",    dob:"1998-10-03", gender:"female", blood:"B+",  email:"reem.a@gmail.com",       phone:"+966501111012", city:"Riyadh",    notes:"First-time patient. Full assessment needed." },
    { file:"PT-0013", first:"Saad",     last:"Al-Malki",    dob:"1955-03-22", gender:"male",   blood:"A+",  email:"saad.m@outlook.com",     phone:"+966501111013", city:"Taif",      notes:"Elderly patient. Multiple restorations needed." },
    { file:"PT-0014", first:"Lujain",   last:"Al-Subaie",   dob:"2005-07-11", gender:"female", blood:"O+",  email:"lujain.s@gmail.com",     phone:"+966501111014", city:"Riyadh",    notes:"Teenager. Cooperative patient." },
    { file:"PT-0015", first:"Hamad",    last:"Al-Bisher",   dob:"1972-02-25", gender:"male",   blood:"B+",  email:"hamad.b@hotmail.com",    phone:"+966501111015", city:"Riyadh",    notes:"Veneers completed. Whitening patient." },
  ];

  const ids = [];
  for (let i = 0; i < patients.length; i++) {
    const p = patients[i];
    const patCreatedAt = daysAgo(i % 14).toISOString();
    const [r] = await sql`
      INSERT INTO dental_patients
        (file_number, first_name, last_name, date_of_birth, gender,
         blood_type, email, notes, created_by, is_active, created_at, updated_at)
      VALUES
        (${p.file}, ${p.first}, ${p.last}, ${p.dob}, ${p.gender},
         ${p.blood}, ${p.email}, ${p.notes}, ${createdBy}, true, ${patCreatedAt}, ${patCreatedAt})
      ON CONFLICT DO NOTHING RETURNING id`;
    if (r) {
      await sql`INSERT INTO dental_patient_phones (patient_id, phone, label, is_primary) VALUES (${r.id}, ${p.phone}, 'Mobile', true) ON CONFLICT DO NOTHING`;
      await sql`INSERT INTO dental_patient_addresses (patient_id, address, city, country, is_primary) VALUES (${r.id}, ${"Street " + Math.ceil(Math.random()*200)}, ${p.city}, 'Saudi Arabia', true) ON CONFLICT DO NOTHING`;
      await sql`INSERT INTO dental_medical_history (patient_id, allergies, chronic_diseases, medications) VALUES (${r.id}, '{}', '{}', '{}') ON CONFLICT (patient_id) DO NOTHING`;
      ids.push(r.id);
    }
  }
  console.log(`   ✓ ${ids.length} patients`);
  return ids;
}

// ─── 7. APPOINTMENTS ───────────────────────────────────────────────────────
async function seedAppointments(patientIds, dentistIds, chairIds, createdBy) {
  console.log("📅  Seeding appointments…");
  const templates = await sql`SELECT id, name FROM dental_procedure_templates`;
  const tmplMap   = Object.fromEntries(templates.map(t => [t.name, t.id]));

  const sched = [
    // TODAY
    { pat:0,  den:0, ch:0, dt:todayAt(8,30),  dur:45,  status:"completed",   type:"Routine Cleaning",            note:"Routine 6-month visit" },
    { pat:1,  den:0, ch:1, dt:todayAt(9,15),  dur:60,  status:"completed",   type:"Composite Filling",           note:"Cavity on tooth 36" },
    { pat:2,  den:1, ch:2, dt:todayAt(9,30),  dur:90,  status:"in_treatment",type:"Root Canal (Molar)",          note:"Patient has mild anxiety" },
    { pat:3,  den:0, ch:0, dt:todayAt(10,30), dur:60,  status:"arrived",     type:"Orthodontic Consultation",    note:"Follow-up on Phase 1" },
    { pat:4,  den:2, ch:3, dt:todayAt(11,0),  dur:30,  status:"arrived",     type:"Dental X-rays (Full Set)",    note:"Annual check-up" },
    { pat:5,  den:1, ch:2, dt:todayAt(12,0),  dur:45,  status:"scheduled",   type:"Teeth Whitening (In-Office)", note:"Pre-bleaching assessment completed" },
    { pat:6,  den:0, ch:0, dt:todayAt(13,30), dur:60,  status:"scheduled",   type:"Deep Cleaning (Scaling)",     note:"Second quadrant" },
    { pat:7,  den:2, ch:4, dt:todayAt(14,0),  dur:90,  status:"scheduled",   type:"Dental Crown (Zirconia)",     note:"Crown cementation" },
    { pat:8,  den:1, ch:1, dt:todayAt(14,30), dur:30,  status:"scheduled",   type:"Composite Filling",           note:"Small mesial cavity" },
    { pat:9,  den:0, ch:0, dt:todayAt(16,0),  dur:45,  status:"scheduled",   type:"Routine Cleaning",            note:"Patient requested late slot" },
    // PAST (Spanning last 6 months for revenue & reporting charts)
    { pat:10, den:1, ch:2, dt:daysAgo(1),    dur:90,  status:"completed",   type:"Dental Implant (Fixture)",    note:"Stage 1 implant placement" },
    { pat:11, den:0, ch:0, dt:daysAgo(2),    dur:45,  status:"completed",   type:"Routine Cleaning",            note:"New patient first visit" },
    { pat:12, den:2, ch:3, dt:daysAgo(3),    dur:30,  status:"completed",   type:"Fluoride Treatment",          note:"Post-cleaning fluoride" },
    { pat:0,  den:0, ch:1, dt:daysAgo(4),    dur:60,  status:"completed",   type:"Root Canal (Anterior)",       note:"Emergency walk-in" },
    { pat:3,  den:0, ch:0, dt:daysAgo(5),    dur:60,  status:"completed",   type:"Metal Braces (Full)",         note:"Brace placement complete" },
    { pat:13, den:1, ch:2, dt:daysAgo(6),    dur:60,  status:"completed",   type:"Simple Extraction",           note:"Lower left molar" },
    { pat:6,  den:2, ch:3, dt:daysAgo(7),    dur:45,  status:"completed",   type:"Deep Cleaning (Scaling)",     note:"Full mouth scaling" },
    { pat:14, den:0, ch:0, dt:daysAgo(10),   dur:90,  status:"completed",   type:"Porcelain Veneer (per tooth)",note:"Upper 4 veneers placed" },
    { pat:7,  den:1, ch:1, dt:daysAgo(14),   dur:45,  status:"completed",   type:"Deep Cleaning (Scaling)",     note:"Second session" },
    { pat:8,  den:2, ch:4, dt:daysAgo(17),   dur:30,  status:"completed",   type:"Composite Filling",           note:"Cavity filled" },
    { pat:9,  den:0, ch:0, dt:daysAgo(21),   dur:45,  status:"completed",   type:"Routine Cleaning",            note:"Periodic recall" },
    { pat:4,  den:2, ch:3, dt:daysAgo(25),   dur:60,  status:"completed",   type:"Dental X-rays (Full Set)",    note:"Panoramic + periapicals" },
    { pat:5,  den:1, ch:2, dt:daysAgo(28),   dur:90,  status:"completed",   type:"Teeth Whitening (In-Office)", note:"Full whitening session" },
    // 1-2 months ago
    { pat:1,  den:0, ch:0, dt:daysAgo(35),   dur:45,  status:"completed",   type:"Routine Cleaning",            note:"6-month recall" },
    { pat:2,  den:1, ch:2, dt:daysAgo(42),   dur:75,  status:"completed",   type:"Root Canal (Premolar)",       note:"Upper premolar RCT" },
    { pat:13, den:0, ch:0, dt:daysAgo(48),   dur:60,  status:"completed",   type:"Dental Crown (PFM)",          note:"Post RCT crown" },
    { pat:0,  den:2, ch:3, dt:daysAgo(55),   dur:30,  status:"completed",   type:"Composite Filling",           note:"Mesial caries tooth 21" },
    // 2-3 months ago
    { pat:14, den:1, ch:1, dt:daysAgo(68),   dur:90,  status:"completed",   type:"Teeth Whitening (In-Office)", note:"Whitening session" },
    { pat:11, den:0, ch:0, dt:daysAgo(75),   dur:45,  status:"completed",   type:"Oral Cancer Screening",       note:"Annual screening — clear" },
    { pat:12, den:2, ch:4, dt:daysAgo(82),   dur:60,  status:"completed",   type:"Gum Treatment (Quadrant)",    note:"Upper right quadrant" },
    // 3-4 months ago
    { pat:3,  den:0, ch:0, dt:daysAgo(98),   dur:60,  status:"completed",   type:"Orthodontic Consultation",    note:"Initial records" },
    { pat:10, den:1, ch:2, dt:daysAgo(105),  dur:90,  status:"completed",   type:"Dental Implant (Fixture)",    note:"Consult & placement" },
    { pat:7,  den:2, ch:4, dt:daysAgo(115),  dur:90,  status:"completed",   type:"Dental Crown (Zirconia)",     note:"Lower molar crown" },
    // 4-5 months ago
    { pat:5,  den:1, ch:2, dt:daysAgo(128),  dur:60,  status:"completed",   type:"Deep Cleaning (Scaling)",     note:"Scaling root planing" },
    { pat:8,  den:0, ch:1, dt:daysAgo(138),  dur:45,  status:"completed",   type:"Composite Filling",           note:"Occlusal restoration" },
    { pat:9,  den:2, ch:3, dt:daysAgo(145),  dur:30,  status:"completed",   type:"Fluoride Treatment",          note:"Preventive care" },
    // 5-6 months ago
    { pat:0,  den:0, ch:0, dt:daysAgo(158),  dur:45,  status:"completed",   type:"Routine Cleaning",            note:"Semi-annual check" },
    { pat:2,  den:1, ch:2, dt:daysAgo(168),  dur:90,  status:"completed",   type:"Root Canal (Molar)",          note:"Emergency pulpectomy" },
    { pat:14, den:0, ch:1, dt:daysAgo(175),  dur:90,  status:"completed",   type:"Porcelain Veneer (per tooth)",note:"Anterior aesthetic consultation" },
    // FUTURE
    { pat:1,  den:0, ch:0, dt:daysFrom(1),   dur:60,  status:"scheduled",   type:"Composite Filling",           note:"Upper molar restoration" },
    { pat:10, den:1, ch:2, dt:daysFrom(2),   dur:30,  status:"scheduled",   type:"Dental Implant (Fixture)",    note:"Stage 2 follow-up" },
    { pat:2,  den:1, ch:2, dt:daysFrom(3),   dur:75,  status:"scheduled",   type:"Root Canal (Premolar)",       note:"Follow-up visit" },
    { pat:11, den:0, ch:1, dt:daysFrom(4),   dur:45,  status:"confirmed",   type:"Routine Cleaning",            note:"6-month recall" },
    { pat:12, den:2, ch:3, dt:daysFrom(5),   dur:60,  status:"confirmed",   type:"Composite Filling",           note:"Multiple cavities" },
    { pat:6,  den:2, ch:3, dt:daysFrom(7),   dur:45,  status:"scheduled",   type:"Deep Cleaning (Scaling)",     note:"Rescheduled no-show" },
    { pat:13, den:1, ch:2, dt:daysFrom(9),   dur:90,  status:"scheduled",   type:"Dental Crown (Zirconia)",     note:"Crown prep" },
    { pat:14, den:0, ch:0, dt:daysFrom(12),  dur:60,  status:"scheduled",   type:"Teeth Whitening (Take-Home)", note:"Kit collection" },
  ];

  const apptIds = [];
  for (const s of sched) {
    const pid = patientIds[s.pat % patientIds.length];
    const did = dentistIds[s.den % dentistIds.length];
    const cid = chairIds[s.ch  % chairIds.length];
    const apptCreatedAt = s.dt > new Date() ? daysAgo(Math.floor(Math.random() * 2) + 1).toISOString() : s.dt.toISOString();
    const [r] = await sql`
      INSERT INTO dental_appointments
        (patient_id, dentist_id, chair_id, scheduled_at, duration_minutes,
         treatment_type, status, notes, created_by, created_at, updated_at)
      VALUES
        (${pid}, ${did}, ${cid}, ${s.dt.toISOString()}, ${s.dur},
         ${s.type}, ${s.status}, ${s.note}, ${createdBy}, ${apptCreatedAt}, ${apptCreatedAt})
      RETURNING id`;
    if (r) {
      let procId = null;
      const tmplId = tmplMap[s.type];
      if (tmplId) {
        try {
          const [apRow] = await sql`INSERT INTO dental_appointment_procedures (appointment_id, template_id) VALUES (${r.id}, ${tmplId}) ON CONFLICT DO NOTHING RETURNING id`;
          if (apRow) procId = apRow.id;
        } catch {}
      }
      apptIds.push({ id: r.id, procId, patientId: pid, status: s.status, type: s.type, dt: s.dt });
    }
  }
  console.log(`   ✓ ${apptIds.length} appointments`);
  return apptIds;
}

// ─── 8. TREATMENT PLANS ────────────────────────────────────────────────────
async function seedTreatmentPlans(patientIds, dentistIds, createdBy) {
  console.log("📋  Seeding treatment plans…");

  const plans = [
    { pat:2,  den:1, title:"Full Mouth Rehabilitation",     status:"active",    desc:"Comprehensive restorative plan for diabetic patient",
      items:[{name:"Root Canal (Molar)", cost:1800},{name:"Dental Crown (Zirconia)", cost:3500},{name:"Deep Cleaning (Scaling)", cost:600}] },
    { pat:3,  den:0, title:"Orthodontic Treatment Plan",    status:"active",    desc:"Phase 1 metal braces — 18-month treatment",
      items:[{name:"Orthodontic Consultation", cost:200},{name:"Metal Braces (Full)", cost:8000},{name:"Retainer", cost:800}] },
    { pat:10, den:1, title:"Implant Restoration (Tooth 36)",status:"active",    desc:"Single implant with zirconia crown",
      items:[{name:"Dental Implant (Fixture)", cost:5000},{name:"Bone Grafting", cost:3500},{name:"Implant Abutment & Crown", cost:4000}] },
    { pat:7,  den:1, title:"Periodontal Treatment Program", status:"approved",  desc:"Full mouth scaling and gum treatment over 4 sessions",
      items:[{name:"Deep Cleaning (Scaling)", cost:600},{name:"Gum Treatment (Quadrant)", cost:700},{name:"Fluoride Treatment", cost:120}] },
    { pat:14, den:0, title:"Smile Makeover",                status:"completed", desc:"Veneers and whitening for anterior teeth",
      items:[{name:"Teeth Whitening (In-Office)", cost:1200},{name:"Porcelain Veneer (per tooth)", cost:2500},{name:"Composite Bonding", cost:800}] },
    { pat:0,  den:0, title:"Caries Management Plan",        status:"approved",  desc:"Multiple restorations across 3 sessions",
      items:[{name:"Composite Filling", cost:350},{name:"Root Canal (Anterior)", cost:1200},{name:"Dental Crown (PFM)", cost:2200}] },
    { pat:5,  den:1, title:"Whitening + Maintenance",       status:"completed", desc:"In-office whitening followed by home kit",
      items:[{name:"Teeth Whitening (In-Office)", cost:1200},{name:"Teeth Whitening (Take-Home)", cost:600}] },
    { pat:13, den:1, title:"Geriatric Restorative Plan",    status:"active",    desc:"Comprehensive care for elderly patient",
      items:[{name:"Dental Crown (PFM)", cost:2200},{name:"Simple Extraction", cost:400},{name:"Partial Denture", cost:3000}] },
  ];

  for (const p of plans) {
    const pid = patientIds[p.pat % patientIds.length];
    const did = dentistIds[p.den % dentistIds.length];
    const totalCost = p.items.reduce((s, it) => s + it.cost, 0);
    const [plan] = await sql`
      INSERT INTO dental_treatment_plans
        (patient_id, dentist_id, title, description, status, estimated_cost)
      VALUES
        (${pid}, ${did}, ${p.title}, ${p.desc}, ${p.status}, ${totalCost})
      RETURNING id`;
    if (plan) {
      for (const it of p.items) {
        await sql`
          INSERT INTO dental_treatment_plan_items (plan_id, procedure_name, cost, notes)
          VALUES (${plan.id}, ${it.name}, ${it.cost}, '') ON CONFLICT DO NOTHING`;
      }
    }
  }
  console.log(`   ✓ ${plans.length} treatment plans`);
}

// ─── 9. INVOICES & PAYMENTS ────────────────────────────────────────────────
async function seedInvoices(patientIds, appointments, createdBy) {
  console.log("💰  Seeding invoices & payments…");

  const prices = {
    "Routine Cleaning":250,"Deep Cleaning (Scaling)":600,"Fluoride Treatment":120,
    "Composite Filling":350,"Root Canal (Molar)":1800,"Root Canal (Anterior)":1200,
    "Root Canal (Premolar)":1500,"Dental Crown (Zirconia)":3500,"Dental Crown (PFM)":2200,
    "Simple Extraction":400,"Surgical Extraction":800,"Wisdom Tooth Removal":1200,
    "Dental Implant (Fixture)":5000,"Implant Abutment & Crown":4000,"Bone Grafting":3500,
    "Dental X-rays (Full Set)":300,"Orthodontic Consultation":200,"Metal Braces (Full)":8000,
    "Teeth Whitening (In-Office)":1200,"Teeth Whitening (Take-Home)":600,
    "Porcelain Veneer (per tooth)":2500,"Composite Bonding":800,"Gum Treatment (Quadrant)":700,
  };

  const billable = appointments.filter(a => !["cancelled","no-show"].includes(a.status));
  let invNum = 1000;
  let invCount = 0, payCount = 0;

  for (const appt of billable) {
    invNum++;
    const unitPrice = prices[appt.type] || 350;
    const discount  = Math.random() > 0.75 ? 50 : 0;
    const subtotal  = unitPrice;
    const taxRate   = 15;
    const taxAmount = parseFloat(((subtotal - discount) * taxRate / 100).toFixed(2));
    const total     = parseFloat((subtotal - discount + taxAmount).toFixed(2));

    // Completed appts are mostly paid; future/scheduled are mostly pending
    const isPaid = appt.status === "completed" ? Math.random() > 0.05 : Math.random() > 0.85;
    const status = isPaid ? "paid" : appt.status === "completed" ? "overdue" : "pending";
    const invCreatedAt = appt.dt > new Date() ? daysAgo(Math.floor(Math.random() * 2) + 1).toISOString() : appt.dt.toISOString();

    const methods = ["cash","card","bank_transfer"];
    const method  = methods[Math.floor(Math.random() * methods.length)];
    const dueDateStr = daysFrom(30).toISOString().slice(0,10);
    const sourceType = appt.procId ? "procedure" : "appointment";
    const sourceId = appt.procId || appt.id;

    if (isPaid) {
      const txRes = await sql.transaction([
        sql`
          WITH inv AS (
            INSERT INTO dental_invoices
              (invoice_number, patient_id, appointment_id, subtotal, discount, discount_type,
               tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
            VALUES
              (${"INV-" + invNum}, ${appt.patientId}, ${appt.id}, ${subtotal}, ${discount}, 'fixed',
               ${taxRate}, ${taxAmount}, ${total}, ${total},
               ${status}, ${dueDateStr}, ${createdBy},
               ${invCreatedAt}, ${invCreatedAt})
            RETURNING id
          ),
          item AS (
            INSERT INTO dental_invoice_items
              (invoice_id, source_type, source_id, appointment_id, description, quantity, unit_price, total, created_at)
            SELECT id, ${sourceType}, ${sourceId}, ${appt.id}, ${appt.type}, 1, ${unitPrice}, ${unitPrice}, ${invCreatedAt}
            FROM inv
            RETURNING id
          )
          INSERT INTO dental_payments
            (invoice_id, patient_id, amount, method, received_by, created_at)
          SELECT id, ${appt.patientId}, ${total}, ${method}, ${createdBy}, ${invCreatedAt}
          FROM inv
          RETURNING invoice_id
        `
      ]);
      if (txRes?.[0]?.[0]?.invoice_id) {
        invCount++;
        payCount++;
      }
    } else {
      const txRes = await sql.transaction([
        sql`
          WITH inv AS (
            INSERT INTO dental_invoices
              (invoice_number, patient_id, appointment_id, subtotal, discount, discount_type,
               tax_rate, tax_amount, total, paid_amount, status, due_date, created_by, created_at, updated_at)
            VALUES
              (${"INV-" + invNum}, ${appt.patientId}, ${appt.id}, ${subtotal}, ${discount}, 'fixed',
               ${taxRate}, ${taxAmount}, ${total}, 0,
               ${status}, ${dueDateStr}, ${createdBy},
               ${invCreatedAt}, ${invCreatedAt})
            RETURNING id
          )
          INSERT INTO dental_invoice_items
            (invoice_id, source_type, source_id, appointment_id, description, quantity, unit_price, total, created_at)
          SELECT id, ${sourceType}, ${sourceId}, ${appt.id}, ${appt.type}, 1, ${unitPrice}, ${unitPrice}, ${invCreatedAt}
          FROM inv
          RETURNING invoice_id
        `
      ]);
      if (txRes?.[0]?.[0]?.invoice_id) {
        invCount++;
      }
    }
  }
  console.log(`   ✓ ${invCount} invoices, ${payCount} payments recorded`);
}

// ─── 10. ATTENDANCE & PAYROLL ──────────────────────────────────────────────
async function seedAttendanceAndPayroll() {
  console.log("⏱️  Seeding attendance, doctor schedules, commissions & payroll…");

  const users = await sql`SELECT id, first_name, last_name, role_id FROM dental_users WHERE is_active = true`;

  const sampleConfigs = [
    { base_salary: 12000, employment_type: "FULL_TIME", mode: "flat_rate", rate: 20, shift_start: "08:00", shift_end: "16:00" },
    { base_salary: 15000, employment_type: "FULL_TIME", mode: "flat_rate", rate: 25, shift_start: "09:00", shift_end: "17:00" },
    { base_salary: 14000, employment_type: "FULL_TIME", mode: "flat_rate", rate: 20, shift_start: "08:00", shift_end: "16:00" },
    { base_salary: 6000,  employment_type: "FULL_TIME", mode: "none",      rate: 0,  shift_start: "08:00", shift_end: "16:00" },
    { base_salary: 4500,  employment_type: "PART_TIME", mode: "none",      rate: 0,  shift_start: "10:00", shift_end: "15:00" },
  ];

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    const cfg = sampleConfigs[i % sampleConfigs.length];
    await sql`
      UPDATE dental_users
      SET base_salary = ${cfg.base_salary},
          employment_type = ${cfg.employment_type},
          commission_mode = ${cfg.mode},
          commission_rate = ${cfg.rate},
          shift_start = ${cfg.shift_start},
          shift_end = ${cfg.shift_end},
          hourly_rate = ${cfg.base_salary / 160}
      WHERE id = ${u.id}
    `;
  }

  // Attendance Logs
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const monthsToSeed = [
    { month: currentMonth, year: currentYear },
    { month: currentMonth === 1 ? 12 : currentMonth - 1, year: currentMonth === 1 ? currentYear - 1 : currentYear }
  ];

  let attendanceCount = 0;
  const attendanceInserts = [];
  for (const mObj of monthsToSeed) {
    const daysInMonth = new Date(mObj.year, mObj.month, 0).getDate();
    for (const u of users) {
      for (let day = 1; day <= Math.min(daysInMonth, 22); day++) {
        const isLate = day % 7 === 0;
        const overtime = day % 5 === 0 ? 60 : 0;

        const clockIn = new Date(mObj.year, mObj.month - 1, day, isLate ? 8 : 8, isLate ? 25 : 0, 0);
        const clockOut = new Date(mObj.year, mObj.month - 1, day, 16 + (overtime / 60), 0, 0);
        const dateStr = `${mObj.year}-${String(mObj.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        attendanceInserts.push({
          user_id: u.id,
          date: dateStr,
          clock_in: clockIn.toISOString(),
          clock_out: clockOut.toISOString(),
          is_late: isLate,
          overtime,
        });
      }
    }
  }

  // Execute in batches of 20
  for (let i = 0; i < attendanceInserts.length; i += 20) {
    const batch = attendanceInserts.slice(i, i + 20);
    await Promise.all(batch.map(item => sql`
      INSERT INTO dental_attendance_logs 
        (user_id, date, clock_in_time, clock_out_time, is_late, overtime_minutes, status, session_type)
      VALUES 
        (${item.user_id}, ${item.date}, ${item.clock_in}, ${item.clock_out}, ${item.is_late}, ${item.overtime}, 'COMPLETED', 'REGULAR')
      ON CONFLICT DO NOTHING
    `));
    attendanceCount += batch.length;
  }

  // Doctor Schedules for 14 days
  const chairs = await sql`SELECT id FROM dental_chairs`;
  const dentists = await sql`SELECT id FROM dental_users WHERE role_id IN (SELECT id FROM dental_roles WHERE name = 'Dentist')`;
  let scheduleCount = 0;

  for (let i = 0; i < 14; i++) {
    const d = daysFrom(i);
    const dateStr = d.toISOString().slice(0, 10);
    for (let j = 0; j < dentists.length; j++) {
      const doc = dentists[j];
      const chair = chairs[j % chairs.length];
      await sql`
        INSERT INTO dental_doctor_schedules (doctor_id, date, shift_start, shift_end, room_id)
        VALUES (${doc.id}, ${dateStr}, '09:00', '17:00', ${chair.id})
        ON CONFLICT DO NOTHING
      `;
      scheduleCount++;
    }
  }

  // Doctor Commissions: sync only fully paid invoices via production commission sync engine
  const paidInvoices = await sql`
    SELECT i.id
    FROM dental_invoices i
    WHERE i.status = 'paid'
      AND COALESCE((SELECT SUM(dp.amount) FROM dental_payments dp WHERE dp.invoice_id = i.id), 0) >= i.total - 0.01
  `;
  const commCount = paidInvoices.length > 0
    ? await syncCommissionsForInvoices(paidInvoices.map((inv) => inv.id))
    : 0;

  // Payroll Sheets
  let sheetCount = 0;
  for (const mObj of monthsToSeed) {
    for (const u of users) {
      const base = 6000 + (u.id * 1500);
      const comm = (u.id % 2 === 0) ? 1450 : 500;
      const ot = (u.id % 3 === 0) ? 350 : 0;
      const late = (u.id % 4 === 0) ? 120 : 0;
      const net = base + comm + ot - late;

      await sql`
        INSERT INTO dental_payroll_sheets 
          (user_id, month, year, base_salary, total_hours, late_deductions, overtime_bonus, net_payout, status)
        VALUES 
          (${u.id}, ${mObj.month}, ${mObj.year}, ${base}, 160.00, ${late}, ${ot}, ${net}, ${mObj.month === currentMonth ? 'draft' : 'approved'})
        ON CONFLICT DO NOTHING
      `;
      sheetCount++;
    }
  }

  console.log(`   ✓ ${attendanceCount} attendance logs, ${scheduleCount} doctor shifts`);
  console.log(`   ✓ ${commCount} doctor commissions, ${sheetCount} payroll sheets`);
}

// ─── 11. LAB ORDERS ────────────────────────────────────────────────────────
async function seedLabOrders(patientIds, dentistIds, createdBy) {
  console.log("🔬  Seeding lab orders…");

  await sql`
    CREATE TABLE IF NOT EXISTS dental_lab_orders (
      id SERIAL PRIMARY KEY,
      patient_id INTEGER NOT NULL REFERENCES dental_patients(id) ON DELETE CASCADE,
      doctor_id INTEGER REFERENCES dental_users(id) ON DELETE SET NULL,
      lab_name TEXT NOT NULL,
      item_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'received', 'delivered')),
      patient_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
      cost NUMERIC(12,2) NOT NULL DEFAULT 0,
      appointment_id INTEGER REFERENCES dental_appointments(id) ON DELETE SET NULL,
      invoice_id INTEGER REFERENCES dental_invoices(id) ON DELETE SET NULL,
      notes TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    )
  `;

  const labs = ["Swiss Dental Lab", "Precision Prosthetics", "Apex Ceramic Lab", "Modern Ortho Lab"];
  const labItems = [
    { name: "Zirconia Crown (Upper Right 6)", cost: 450, fee: 1800, status: "delivered" },
    { name: "PFM Bridge 3-Unit (Lower Left 4-6)", cost: 950, fee: 3200, status: "received" },
    { name: "Invisalign Clear Aligner Set", cost: 2800, fee: 8500, status: "sent" },
    { name: "Acrylic Full Upper Denture", cost: 1200, fee: 4000, status: "delivered" },
    { name: "Custom Night Guard / Splint", cost: 250, fee: 900, status: "draft" },
    { name: "E-max Porcelain Veneer (Upper 11, 21)", cost: 800, fee: 2600, status: "received" },
    { name: "Titanium Implant Abutment", cost: 650, fee: 2200, status: "sent" },
    { name: "Cast Partial Denture Framework", cost: 1100, fee: 3800, status: "delivered" },
  ];

  let labCount = 0;
  const dueDateStr = daysFrom(30).toISOString().slice(0, 10);
  for (let i = 0; i < labItems.length; i++) {
    const item = labItems[i];
    const patientId = patientIds[i % patientIds.length];
    const doctorId  = dentistIds.length > 0 ? dentistIds[i % dentistIds.length] : null;
    const labName   = labs[i % labs.length];

    if (item.status === "delivered" && createdBy) {
      await sql.transaction([
        sql`
          WITH inv AS (
            INSERT INTO dental_invoices
              (invoice_number, patient_id, subtotal, discount, discount_type,
               tax_rate, tax_amount, total, paid_amount, status, due_date, created_by)
            VALUES
              (${"INV-LAB-" + (2000 + i)}, ${patientId}, ${item.fee}, 0, 'fixed',
               0, 0, ${item.fee}, ${item.fee}, 'paid', ${dueDateStr}, ${createdBy})
            RETURNING id
          ),
          lo AS (
            INSERT INTO dental_lab_orders
              (patient_id, doctor_id, lab_name, item_name, status, patient_fee, cost, invoice_id, notes)
            SELECT ${patientId}, ${doctorId}, ${labName}, ${item.name}, ${item.status}, ${item.fee}, ${item.cost}, id, ${'Lab order sample for ' + item.name}
            FROM inv
            RETURNING id, invoice_id
          ),
          ii AS (
            INSERT INTO dental_invoice_items
              (invoice_id, source_type, source_id, description, quantity, unit_price, total)
            SELECT invoice_id, 'lab_order', id, ${'Lab Work: ' + item.name}, 1, ${item.fee}, ${item.fee}
            FROM lo
            RETURNING id
          )
          INSERT INTO dental_payments
            (invoice_id, patient_id, amount, method, received_by)
          SELECT id, ${patientId}, ${item.fee}, 'card', ${createdBy}
          FROM inv
        `
      ]);
    } else {
      await sql`
        INSERT INTO dental_lab_orders
          (patient_id, doctor_id, lab_name, item_name, status, patient_fee, cost, notes)
        VALUES
          (${patientId}, ${doctorId}, ${labName}, ${item.name}, ${item.status}, ${item.fee}, ${item.cost}, ${'Lab order sample for ' + item.name})
      `;
    }
    labCount++;
  }
  console.log(`   ✓ ${labCount} lab orders created`);
}

// ─── MAIN ──────────────────────────────────────────────────────────────────
async function main() {
  console.log("\n🦷  Dream Dental — Demo Seed\n" + "─".repeat(40));
  try {
    await wipe();
    const createdBy = await seedRolesAndAdmin();
    const chairIds   = await seedChairs();
    const dentistIds = await seedDentists();
    await seedProcedures();
    await seedInventory();
    const patientIds = await seedPatients(createdBy);
    const appts      = await seedAppointments(patientIds, dentistIds, chairIds, createdBy);
    await seedTreatmentPlans(patientIds, dentistIds, createdBy);
    await seedInvoices(patientIds, appts, createdBy);
    await seedLabOrders(patientIds, dentistIds, createdBy);
    await seedAttendanceAndPayroll();

    console.log("\n✅  Demo data loaded successfully!\n");
    console.log("   👤 Admin:         admin@dreamdental.com   / 12345678");
    console.log("   🦷 Dr. Sarah:     sarah@dreamdental.com   / 12345678");
    console.log("   🦷 Dr. Omar:      omar@dreamdental.com    / 12345678");
    console.log("   🦷 Dr. Fatima:    fatima@dreamdental.com  / 12345678");
    console.log("   👥 15 patients, 38 appointments, 27 inventory items");
    console.log("   📋 8 treatment plans, 36 procedure templates");
    console.log("   ⏱️  Attendance logs, doctor schedules, payroll sheets & lab orders\n");
  } catch (err) {
    console.error("\n❌  Seed failed:", err.message);
    console.error(err);
    process.exit(1);
  }
}

main();
