import sql from "../src/app/api/utils/sql.js";

const daysFrom = (d) => new Date(Date.now() + d * 864e5);

async function seedTemplates() {
  console.log("🛠️  Seeding procedure templates…");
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
  const catIds = {};
  for (const c of categories) {
    const [r] = await sql`
      INSERT INTO dental_procedure_categories (name, name_ar, description)
      VALUES (${c.name}, ${c.name_ar}, ${c.description})
      ON CONFLICT (name) DO UPDATE SET name_ar = EXCLUDED.name_ar
      RETURNING id, name`;
    catIds[c.name] = r.id;
  }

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
}

async function seedInventory() {
  console.log("📦  Seeding inventory…");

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
    { cat:"Consumables", name:"Latex Examination Gloves (M)", sku:"GLV-M-100",  qty:450,  min:100, unit:"box",  cost:35,   sell:null, sup:"MedPro Supplies",     exp:exp12m },
    { cat:"Consumables", name:"Surgical Masks (3-ply)",       sku:"MSK-3P-50",  qty:320,  min:100, unit:"box",  cost:25,   sell:null, sup:"SafeGuard Medical",   exp:exp12m },
    { cat:"Consumables", name:"Disposable Saliva Ejectors",   sku:"SAL-EJ-100", qty:800,  min:200, unit:"pcs",  cost:12,   sell:null, sup:"DentSupply Co.",      exp:exp2y  },
    { cat:"Consumables", name:"Dental Bibs",                  sku:"BIB-250",    qty:1200, min:300, unit:"pcs",  cost:18,   sell:null, sup:"DentSupply Co.",      exp:exp2y  },
    { cat:"Consumables", name:"Cotton Rolls",                 sku:"CTN-RL-500", qty:2400, min:500, unit:"pcs",  cost:22,   sell:null, sup:"MedPro Supplies",     exp:exp2y  },
    { cat:"Consumables", name:"Paper Points (Assorted)",      sku:"PPT-AST",    qty:8,    min:10,  unit:"box",  cost:30,   sell:null, sup:"Dentsply Sirona",     exp:exp2y  },
    { cat:"Consumables", name:"Irrigation Syringes 5ml",      sku:"IRR-SYR-50", qty:95,   min:50,  unit:"pcs",  cost:45,   sell:null, sup:"SafeGuard Medical",   exp:exp2y  },
    { cat:"Restorative Materials", name:"Composite Resin A2 (4g)",  sku:"CMP-A2-4G", qty:22, min:5, unit:"syr", cost:85,  sell:350, sup:"3M Dental",           exp:exp12m },
    { cat:"Restorative Materials", name:"Composite Resin A3 (4g)",  sku:"CMP-A3-4G", qty:18, min:5, unit:"syr", cost:85,  sell:350, sup:"3M Dental",           exp:exp12m },
    { cat:"Restorative Materials", name:"Glass Ionomer Cement",      sku:"GIC-STD",   qty:12, min:4, unit:"kit", cost:120, sell:null, sup:"GC Corporation",      exp:exp6m  },
    { cat:"Restorative Materials", name:"Dental Amalgam Capsules",   sku:"ALM-2SP",   qty:140,min:50,unit:"pcs", cost:15,  sell:null, sup:"Dentsply Sirona",     exp:exp12m },
    { cat:"Restorative Materials", name:"Zinc Phosphate Cement",     sku:"ZPC-STD",   qty:6,  min:3, unit:"kit", cost:95,  sell:null, sup:"GC Corporation",      exp:exp6m  },
    { cat:"Restorative Materials", name:"Temporary Filling Material",sku:"TMP-FILL",  qty:9,  min:3, unit:"kit", cost:60,  sell:null, sup:"DentSupply Co.",      exp:exp12m },
    { cat:"Medications", name:"Lidocaine 2% Cartridges",       sku:"LDC-2%-50",  qty:180, min:50,  unit:"pcs",  cost:8,   sell:null, sup:"Septodont",           exp:exp12m },
    { cat:"Medications", name:"Articaine 4% Cartridges",       sku:"ART-4%-50",  qty:120, min:40,  unit:"pcs",  cost:12,  sell:null, sup:"Septodont",           exp:exp12m },
    { cat:"Medications", name:"Amoxicillin 500mg (20s)",       sku:"AMX-500-20", qty:35,  min:10,  unit:"strip",cost:18,  sell:null, sup:"Al-Nahdi Pharmacy",   exp:exp6m  },
    { cat:"Medications", name:"Ibuprofen 400mg (20s)",         sku:"IBU-400-20", qty:40,  min:10,  unit:"strip",cost:12,  sell:null, sup:"Al-Nahdi Pharmacy",   exp:exp6m  },
    { cat:"Medications", name:"Chlorhexidine 0.2% Mouthwash",  sku:"CHX-02-500", qty:24,  min:6,   unit:"btl",  cost:25,  sell:null, sup:"Colgate Professional",exp:exp12m },
    { cat:"Instruments", name:"Dental Probe (Williams)",       sku:"PRB-WLM",   qty:15, min:5, unit:"pcs", cost:45,   sell:null, sup:"Hu-Friedy",   exp:null },
    { cat:"Instruments", name:"Excavator Set (5-piece)",       sku:"EXC-5PC",   qty:8,  min:3, unit:"set", cost:120,  sell:null, sup:"Hu-Friedy",   exp:null },
    { cat:"Instruments", name:"Dental Mirror #5",              sku:"MIR-5",     qty:25, min:8, unit:"pcs", cost:18,   sell:null, sup:"Hu-Friedy",   exp:null },
    { cat:"Instruments", name:"High-Speed Handpiece (NSK)",    sku:"HS-HP-NSK", qty:4,  min:2, unit:"pcs", cost:1200, sell:null, sup:"NSK Dental",  exp:null },
    { cat:"Instruments", name:"Low-Speed Handpiece (NSK)",     sku:"LS-HP-NSK", qty:3,  min:2, unit:"pcs", cost:800,  sell:null, sup:"NSK Dental",  exp:null },
    { cat:"Protective Equipment", name:"Safety Eyewear (Patient)", sku:"EYE-PAT", qty:20, min:5, unit:"pcs", cost:25,  sell:null, sup:"SafeGuard Medical", exp:null },
    { cat:"Protective Equipment", name:"Lead Apron (Adult)",        sku:"LAP-ADT", qty:4,  min:2, unit:"pcs", cost:450, sell:null, sup:"Dentsply Sirona",   exp:null },
    { cat:"Protective Equipment", name:"Thyroid Collar",             sku:"THY-COL", qty:3,  min:2, unit:"pcs", cost:120, sell:null, sup:"Dentsply Sirona",   exp:null },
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
}

async function run() {
  await seedTemplates();
  await seedInventory();
  console.log("All done!");
}
run();
