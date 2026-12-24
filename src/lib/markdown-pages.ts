const HOME_MARKDOWN = `---
title: Dream Dental — Clinic Management Software for Egypt & MENA
description: Hybrid local-server and cloud-database dental clinic management software built for Egypt and MENA. Unifies patients, appointments, FDI/Universal/Palmer charting, local X-rays, lab orders, finances, and Arabic/English RTL workflows.
url: https://dreamdental.app
version: 1.2.1
---

# Dream Dental — The clinic, connected.

A hybrid **local-server / cloud-database** dental clinic operating system built for practices across **Egypt and MENA**. Runs locally on your clinic's main Windows PC (\`dreamdental.local\`) while storing structured clinical and financial data in an isolated per-clinic cloud database over TLS, keeping X-rays on local clinic disk, and supporting optional AES-256-GCM encrypted Google Drive backups.

## Quick Facts
- **Headquarters & Focus**: Cairo, Egypt (UTC+2) — Egypt & MENA
- **Architecture**: Local Windows host server + isolated per-clinic cloud database (TLS) + local X-ray storage (\`DreamDentalData/\`)
- **Charting**: FDI (11–48 / 51–85), Universal (1–32 / A–T), Palmer (TR/TL/BL/BR 1–8 / A–E), 5 surfaces (M/D/O/B/L), 12 default condition states
- **Localization**: English & Arabic (RTL, \`IBM Plex Sans Arabic\`, 1,064 translation keys)
- **Access Control**: 5 built-in roles & 23 server-enforced permissions + immutable audit logs
- **Backups**: Optional Google Drive OAuth 2.0 + PKCE (\`drive.file\` scope) with client-side AES-256-GCM encryption
- **Scale**: 55 relational tables, 100 REST API endpoints
- **Pricing**: Custom hybrid clinic license — [contact for pricing](https://dreamdental.app/contact)

- [Hybrid Architecture](https://dreamdental.app/architecture)
- [Dental Chart (Odontogram)](https://dreamdental.app/dental-chart)
- [Why Dream Dental (Compare)](https://dreamdental.app/compare)
- [Security, RBAC & Backups](https://dreamdental.app/security)
- [FAQ](https://dreamdental.app/faq)
- [Tooth Numbering Conversion Guide](https://dreamdental.app/guides/tooth-numbering-systems)
- [النسخة العربية (Arabic Hub)](https://dreamdental.app/ar)
- [Request a Demo / Pricing](https://dreamdental.app/contact)

---

## Core Modules

### Clinical
- **Patients**: Demographics, allergies, chronic conditions, medications, prescriptions, and family accounts.
- **Appointments**: Multi-chair scheduling with overlap conflict detection and live queue tracking.
- **Dental Chart**: FDI, Universal & Palmer odontogram (permanent & primary) with 5-surface mapping and 12 default condition states.
- **Procedures & Treatment Plans**: Standardized catalog, package bundles, phased plans, and direct invoice conversion.
- **X-Ray Viewer**: Local radiograph and DICOM viewing (\`.jpg\`, \`.jpeg\`, \`.png\`, \`.webp\`, \`.dcm\`, \`.pdf\`, max 50 MB).

### Operations
- **Lab Orders**: Crowns, bridges, dentures, aligners tracked from draft to delivered with separate lab cost vs. patient fee.
- **Inventory**: Stock tracking, low-stock monitoring, and procedure material checks.

### Business & System
- **Financial & Payroll**: Itemized invoices, split payments (\`cash\`, \`card\`, \`transfer\`, \`insurance\`, \`check\`), doctor commissions, staff attendance, and monthly payroll.
- **Users & Audit Logs**: 5 roles, 23 server-enforced permissions, immutable timestamped audit trail.

---

## Data Integrity & Security
1. **Local Clinic Server + Cloud DB**: Runs locally on the clinic's main Windows PC (\`dreamdental.local\`) while structured records live in an isolated per-clinic cloud database over TLS; radiographs remain local behind authenticated routes.
2. **Role-Based Access Controls**: 5 built-in roles and 23 server-enforced permissions.
3. **Immutable Audit Logs**: Timestamped, user-attributed records for clinical, billing, and administrative actions.
4. **Encrypted Google Drive Backups**: Optional client-side AES-256-GCM encrypted backups to the clinic's own Google Drive (\`drive.file\` scope) with a tamper-evident deletion ledger.
`;

const ARCHITECTURE_MARKDOWN = `---
title: Hybrid Architecture — Local Clinic Server + Cloud DB | Dream Dental
description: How Dream Dental combines a local Windows clinic host server (dreamdental.local) with an isolated per-clinic cloud database over TLS, local X-ray storage, and encrypted Google Drive backups.
url: https://dreamdental.app/architecture
---

# Hybrid architecture: local clinic server, isolated cloud database.

Dream Dental runs its application server locally on your clinic's main Windows PC for fast chairside access over clinic Wi-Fi, while storing structured clinical and financial data in an isolated per-clinic cloud database over TLS. Patient X-rays remain locally on your clinic's storage.

| Component | Where It Runs / Lives | Clinic Benefit & Technical Detail |
| --- | --- | --- |
| Local Clinic Host Server | Clinic's main Windows PC | Supervised by Windows desktop launcher with Win32 Job Objects; listens on port 4000 with internal port 80 proxy. |
| LAN Client Devices | Clinic Wi-Fi / LAN | Browsers connect via \`dreamdental.local\` (mDNS UDP 5353), LAN IP, or QR code — no separate mobile app required. |
| Structured Clinic Database | Isolated per-clinic cloud database (TLS) | 55 relational tables and 100 REST API endpoints with database-per-clinic isolation (no shared patient tables). |
| Radiographs & X-Ray Files | Local clinic disk (\`DreamDentalData/\`) | \`.jpg\`, \`.jpeg\`, \`.png\`, \`.webp\`, \`.dcm\`, \`.pdf\` up to 50 MB behind authenticated API routes. |
| Encrypted Backups | Clinic's own Google Drive (optional) | OAuth 2.0 + PKCE (\`drive.file\` scope) with client-side AES-256-GCM encryption and tamper-evident deletion ledger. |
| Offline Resilience | Browser queue + host cache | Client mutations queue locally and replay on reconnect; hardware-bound license includes a 7-day signed offline grace cache. |

[Contact for Pricing & Demo](https://dreamdental.app/contact)
`;

const DENTAL_CHART_MARKDOWN = `---
title: Dental Chart (Odontogram) — FDI, Universal & Palmer | Dream Dental
description: Interactive adult and pediatric odontogram supporting FDI (11–48 / 51–85), Universal (1–32 / A–T), and Palmer Quadrant (TR/TL/BL/BR 1–8 / A–E) notations, 5 tooth surfaces, and 12 clinical condition states.
url: https://dreamdental.app/dental-chart
---

# Multi-system odontogram built for chairside speed.

Dream Dental supports all three global tooth numbering systems across permanent and primary dentition, with 5-surface anatomical precision, 12 default condition states, and an immutable audit trail.

## Supported Numbering Systems
- **FDI World Dental (ISO 3950)**: Permanent \`11–48\` · Primary \`51–85\`
- **Universal Numbering (ADA / UNS)**: Permanent \`1–32\` · Primary \`A–T\`
- **Palmer / Quadrant Notation**: Permanent \`TR/TL/BL/BR 1–8\` · Primary \`TR/TL/BL/BR A–E\`

## 5 Surfaces
\`M\` (Mesial), \`D\` (Distal), \`O\` (Occlusal/Incisal), \`B\` (Buccal/Labial), \`L\` (Lingual/Palatal) — supports compound codes such as \`MOD\`, \`MO\`, \`DO\`, \`OB\`.

## 12 Default Condition States
1. Healthy (\`healthy\`) — whole tooth
2. Caries / Cavity (\`caries\`) — supports surfaces
3. Filled / Restoration (\`filled\`) — supports surfaces
4. Crown (\`crown\`) — whole tooth
5. Root Canal (\`root_canal\`) — whole tooth
6. Missing (\`missing\`) — whole tooth
7. Extraction Planned (\`extraction_planned\`) — whole tooth
8. Implant (\`implant\`) — whole tooth
9. Bridge (\`bridge\`) — whole tooth
10. Fracture (\`fracture\`) — supports surfaces
11. Watch / Monitor (\`watch\`) — supports surfaces
12. Deciduous / Primary (\`deciduous\`) — whole tooth

See full conversion tables: [FDI vs. Universal vs. Palmer Guide](https://dreamdental.app/guides/tooth-numbering-systems)
`;

const SECURITY_MARKDOWN = `---
title: Security, RBAC & Encrypted Google Drive Backups | Dream Dental
description: Database-per-clinic isolation, 5 roles and 23 server-enforced permissions, immutable audit logs, local X-ray controls, and client-side AES-256-GCM Google Drive backups.
url: https://dreamdental.app/security
---

# Security, permissions, and encrypted backups.

Dream Dental isolates every clinic into its own cloud database, enforces 5 built-in roles and 23 server-side permissions, records immutable audit logs, keeps radiographs on your clinic's local disk, and supports optional client-side AES-256-GCM backups to your clinic's own Google Drive.

- **Authentication**: Argon2 / Bcrypt password hashing, HttpOnly session cookies, parameterized SQL queries.
- **Google Drive Backups**: Optional OAuth 2.0 + PKCE using least-privilege \`drive.file\` scope, AES-256-GCM client-side encryption, HKDF-SHA256 tamper-evident deletion ledger, and optional Argon2id passphrase key escrow.
- **Local X-Ray Controls**: Sandboxed in \`DreamDentalData/\`, extension whitelist, 50 MB cap, path-traversal checks, authenticated streaming.
- **5 Built-In Roles**: Administrator (all 23 permissions), Dentist, Dental Assistant, Receptionist, Office Manager.

## Honest Deployment Recommendations
Dream Dental bundles Caddy for automatic internal LAN HTTPS (unique per-clinic local Root CA, port 80→443 redirect, and one-time \`/cert\` device onboarding). Dream Dental does not claim HIPAA or SOC 2 certification. We recommend enabling Windows BitLocker on the host PC, running clinic devices on a dedicated WPA3 clinic Wi-Fi/VLAN, and verifying encrypted Google Drive backups regularly.

Full disclosures: [Privacy Policy](https://dreamdental.app/privacy)
`;

const FAQ_MARKDOWN = `---
title: FAQ — Dream Dental Clinic Management Software
description: Answers on hybrid local-server + cloud-DB architecture, pricing, Egypt & MENA focus, Arabic RTL, offline resilience, charting, X-rays, and backups.
url: https://dreamdental.app/faq
---

# Frequently Asked Questions

- **What is Dream Dental?** An all-in-one dental clinic management system and EDR built in Cairo, Egypt for practices across Egypt and MENA.
- **Local server or cloud?** Hybrid: application server runs locally on a clinic Windows PC (\`dreamdental.local\`); structured data lives in an isolated per-clinic cloud database over TLS; X-rays stay locally on the clinic PC.
- **Pricing?** Custom hybrid clinic license — contact [hello@dreamdental.app](mailto:hello@dreamdental.app) or visit [https://dreamdental.app/contact](https://dreamdental.app/contact) for pricing.
- **Arabic / RTL?** Yes — full EN/AR bilingual interface with 1,064 synchronized translation keys and instant RTL mirroring.
- **Brief internet outage?** Browser mutations queue locally and replay on reconnect; hardware-bound license includes a 7-day signed offline grace cache.
- **Tooth numbering?** FDI (11–48 / 51–85), Universal (1–32 / A–T), and Palmer (1–8 / A–E), 5 surfaces, 12 default condition states.
- **X-rays?** Stored locally in \`DreamDentalData/\` (\`.jpg\`, \`.jpeg\`, \`.png\`, \`.webp\`, \`.dcm\`, \`.pdf\`, max 50 MB).
- **Backups?** Optional AES-256-GCM encrypted backups to the clinic's own Google Drive (\`drive.file\` scope).
- **Lab orders, inventory & commissions?** Yes — full lab cost vs. patient fee separation, low-stock tracking, bundle discounts, doctor commission overrides, attendance, and payroll.
- **Data isolation?** Database-per-clinic model — no shared multi-tenant patient tables.
`;

const TOOTH_GUIDE_MARKDOWN = `---
title: FDI vs. Universal vs. Palmer Tooth Numbering Conversion Chart | Dream Dental
description: Complete conversion tables for all 32 permanent and 20 primary teeth across FDI, Universal, and Palmer notations.
url: https://dreamdental.app/guides/tooth-numbering-systems
---

# FDI vs. Universal vs. Palmer Tooth Numbering Conversion Chart

## Permanent Dentition (32 Adult Teeth)
| FDI | Universal | Palmer | Tooth |
| --- | --- | --- | --- |
| 18–11 | #1–#8 | TR 8–1 | Upper Right Third Molar to Central Incisor |
| 21–28 | #9–#16 | TL 1–8 | Upper Left Central Incisor to Third Molar |
| 38–31 | #17–#24 | BL 8–1 | Lower Left Third Molar to Central Incisor |
| 41–48 | #25–#32 | BR 1–8 | Lower Right Central Incisor to Third Molar |

## Primary Dentition (20 Pediatric Teeth)
| FDI | Universal | Palmer | Tooth |
| --- | --- | --- | --- |
| 55–51 | #A–#E | TR E–A | Upper Right Primary Second Molar to Central Incisor |
| 61–65 | #F–#J | TL A–E | Upper Left Primary Central Incisor to Second Molar |
| 75–71 | #K–#O | BL E–A | Lower Left Primary Second Molar to Central Incisor |
| 81–85 | #P–#T | BR A–E | Lower Right Primary Central Incisor to Second Molar |

Full HTML tooth-by-tooth table: [https://dreamdental.app/guides/tooth-numbering-systems](https://dreamdental.app/guides/tooth-numbering-systems)
`;

const CONTACT_MARKDOWN = `---
title: Contact — Dream Dental
description: Request a live demo or custom hybrid clinic pricing for Dream Dental in Egypt and MENA.
url: https://dreamdental.app/contact
---

# Get in touch

Have questions about deploying Dream Dental in your practice or need custom hybrid pricing? Reach out directly.

- **Email**: [hello@dreamdental.app](mailto:hello@dreamdental.app)
- **Instagram**: [@dreamdental.exe](https://instagram.com/dreamdental.exe)
- **Headquarters**: Cairo, Egypt (UTC+2) — Serving Egypt & MENA
`;

const PRIVACY_MARKDOWN = `---
title: Privacy Policy — Dream Dental
description: Privacy Policy for Dream Dental and Dream Dental Backup, including Google Drive OAuth Limited Use disclosures, AES-256-GCM encryption, X-ray locality, and patient erasure.
url: https://dreamdental.app/privacy
---

# Dream Dental — Privacy Policy

Effective Date: December 22, 2026 · Canonical URL: https://dreamdental.app/privacy

Each dental clinic runs Dream Dental locally on its Windows host PC (dreamdental.local) with an isolated per-clinic cloud PostgreSQL database (TLS) and local X-ray storage, acting as data controller for patient, clinical, and financial records. Optional Google Drive backups use the least-privilege \`drive.file\` scope with client-side AES-256-GCM encryption and an independent tamper-evident deletion ledger.

Read the full legal text at [https://dreamdental.app/privacy](https://dreamdental.app/privacy).
`;

const TERMS_MARKDOWN = `---
title: Terms of Service — Dream Dental
description: Terms of Service for Dream Dental and Dream Dental Backup.
url: https://dreamdental.app/terms
---

# Dream Dental — Terms of Service

Effective Date: December 22, 2026 · Canonical URL: https://dreamdental.app/terms

These Terms govern use of Dream Dental and Dream Dental Backup, covering hybrid licensing, acceptable use, administrator responsibilities, Google Drive authorization, encryption keys, X-ray locality, offline license grace, and liability.

Read the full legal text at [https://dreamdental.app/terms](https://dreamdental.app/terms).
`;

const AR_HOME_MARKDOWN = `---
title: دريم دينتال — برنامج إدارة عيادات الأسنان في مصر والشرق الأوسط
description: نظام إدارة عيادات الأسنان ببنية هجينة: سيرفر محلي داخل العيادة مع قاعدة بيانات سحابية معزولة وتخزين محلي للأشعة ومخطط أسنان FDI و Universal و Palmer ودعم كامل للعربية RTL.
url: https://dreamdental.app/ar
---

# دريم دينتال — نظام إدارة عيادات الأسنان في مصر والشرق الأوسط

يعمل **دريم دينتال (Dream Dental)** على سيرفر محلي داخل جهاز Windows الرئيسي بالعيادة لسرعة الوصول عبر شبكة Wi-Fi (\`dreamdental.local\`)، بينما تُحفظ البيانات المنظمة في قاعدة بيانات سحابية معزولة لكل عيادة وتبقى ملفات الأشعة محلياً داخل العيادة، مع دعم كامل للغة العربية (RTL) والنسخ الاحتياطي المشفر على Google Drive.

- **الأسعار**: ترخيص هجين مخصص لكل عيادة — [تواصل معنا لمعرفة الأسعار](https://dreamdental.app/contact)
- [البنية الهجينة](https://dreamdental.app/ar/architecture)
- [مخطط الأسنان](https://dreamdental.app/ar/dental-chart)
- [لماذا دريم دينتال (المقارنة)](https://dreamdental.app/ar/compare)
- [الأمان والصلاحيات](https://dreamdental.app/ar/security)
- [الأسئلة الشائعة](https://dreamdental.app/ar/faq)
`;

const AR_ARCHITECTURE_MARKDOWN = `---
title: البنية الهجينة | دريم دينتال
url: https://dreamdental.app/ar/architecture
---

# البنية الهجينة: سيرفر محلي داخل العيادة وقاعدة بيانات سحابية معزولة

- السيرفر المحلي يعمل على جهاز Windows الرئيسي بالعيادة (المنافذ 80 و 4000 و \`dreamdental.local\`).
- البيانات المنظمة تُحفظ في قاعدة بيانات سحابية معزولة لكل عيادة (55 جدولاً و100 نقطة نهاية برمجية).
- الأشعة وملفات DICOM و PDF (حتى 50 ميجابايت) تبقى محلياً داخل \`DreamDentalData/\`.
- نسخ احتياطي اختياري مشفر بـ AES-256-GCM إلى Google Drive بصلاحية \`drive.file\`.
`;

const AR_DENTAL_CHART_MARKDOWN = `---
title: مخطط الأسنان التفاعلي | دريم دينتال
url: https://dreamdental.app/ar/dental-chart
---

# مخطط الأسنان التفاعلي بأنظمة FDI و Universal و Palmer

يدعم جميع الأنظمة الثلاثة للأسنان الدائمة واللبنية:
- **FDI**: 11–48 (بالغين) / 51–85 (أطفال)
- **Universal**: 1–32 (بالغين) / A–T (أطفال)
- **Palmer**: TR/TL/BL/BR 1–8 (بالغين) / A–E (أطفال)

يشمل 5 أسطح تشريحية (M, D, O, B, L) و12 حالة سريرية افتراضية مع الحفاظ على الاتجاه التشريحي في وضع RTL.
`;

const AR_SECURITY_MARKDOWN = `---
title: الأمان والصلاحيات والنسخ الاحتياطي | دريم دينتال
url: https://dreamdental.app/ar/security
---

# الأمان، الصلاحيات، والنسخ الاحتياطي المشفر على Google Drive

- عزل قاعدة بيانات لكل عيادة.
- 5 أدوار قياسية و23 صلاحية مُطبَّقة على مستوى السيرفر + سجل تدقيق غير قابل للتعديل.
- نسخ احتياطي اختياري مشفر من جهة العميل بخوارزمية AES-256-GCM إلى Google Drive الخاص بالعيادة (\`drive.file\`).
- لا يدّعي البرنامج شهادتي HIPAA أو SOC 2. نوصي بتفعيل Windows BitLocker وشبكة Wi-Fi مخصصة للعيادة.
`;

const AR_FAQ_MARKDOWN = `---
title: الأسئلة الشائعة | دريم دينتال
url: https://dreamdental.app/ar/faq
---

# الأسئلة الشائعة

- **ما هو دريم دينتال؟** نظام إدارة عيادات أسنان تم تطويره في القاهرة لخدمة مصر والشرق الأوسط.
- **نموذج التشغيل؟** هجين: سيرفر محلي داخل العيادة + قاعدة بيانات سحابية معزولة + تخزين محلي للأشعة.
- **الأسعار؟** ترخيص هجين مخصص — تواصل معنا عبر [hello@dreamdental.app](mailto:hello@dreamdental.app).
- **العربية؟** نعم، 1,064 مفتاح ترجمة واتجاه RTL كامل.
- **انقطاع الإنترنت؟** حفظ مؤقت للعمليات في المتصفح وإعادة إرسال عند عودة الاتصال + فترة سماح للترخيص 7 أيام.
`;

const COMPARE_MARKDOWN = `---
title: Why Dream Dental — Hybrid vs. Cloud-Only & Desktop Dental Software
description: Compare Dream Dental against cloud-only multi-tenant dental SaaS and legacy desktop-only clinic software for Egypt & MENA clinics.
url: https://dreamdental.app/compare
---

# What makes Dream Dental different from other dental clinic software.

| Capability | Dream Dental (Hybrid) | Cloud-Only Dental SaaS | Legacy Desktop-Only |
| --- | --- | --- | --- |
| Database isolation | Dedicated isolated cloud DB per clinic | Usually shared multi-tenant tables | Single local machine file |
| X-ray / DICOM speed & locality | Stored locally (up to 50 MB), instant LAN load | Uploads & streams over clinic internet | Local disk, often bound to one PC |
| Multi-device tablet & phone access | Any browser via \`dreamdental.local\` / QR | Browser access (requires constant internet) | Typically Windows PC only / extra licenses |
| FDI + Universal + Palmer + Primary | All 3 systems + pediatric, 1-click switch | Usually 1 notation or paid add-on | Usually fixed to 1 notation |
| Clinic-owned encrypted Drive backups | AES-256-GCM to your own Google Drive | Vendor-controlled backups only | Manual USB / unencrypted copy |
| Native Arabic RTL + English | 1,064 EN/AR keys, instant RTL mirroring | Often English-only or partial RTL | Often dated UI or single language |
| Lab cost vs. patient fee & commissions | Built in with procedure-level overrides | Often requires spreadsheet reconciliation | Basic invoicing only in many tools |
| Brief internet drop resilience | Browser queue + 7-day offline license cache | Stops working immediately offline | Works locally, no cloud continuity |

[Contact for Pricing & Demo](https://dreamdental.app/contact)
`;

const AR_COMPARE_MARKDOWN = `---
title: لماذا دريم دينتال — مقارنة مع البرامج السحابية وبرامج سطح المكتب التقليدية
url: https://dreamdental.app/ar/compare
---

# ما الذي يميّز دريم دينتال عن غيره من برامج عيادات الأسنان

| الميزة | دريم دينتال (هجين) | أنظمة سحابية فقط | برامج تقليدية على جهاز واحد |
| --- | --- | --- | --- |
| عزل قاعدة البيانات | قاعدة بيانات سحابية معزولة لكل عيادة | غالباً جداول مشتركة | ملف محلي على جهاز واحد |
| سرعة ومحلية الأشعة / DICOM | تخزين محلي (حتى 50 ميجابايت) | رفع وتحميل عبر الإنترنت | محلية ومرتبطة بجهاز واحد غالباً |
| الدخول من التابلت والموبايل | أي متصفح عبر \`dreamdental.local\` / QR | عبر المتصفح (بإنترنت مستمر) | Windows فقط غالباً |
| FDI + Universal + Palmer + اللبنية | الأنظمة الثلاثة + الأطفال بنقرة واحدة | نظام واحد غالباً | نظام ثابت واحد غالباً |
| نسخ مشفر تملكه العيادة على Drive | AES-256-GCM على Google Drive الخاص بك | لدى المزود فقط | نسخ يدوي غير مشفر |
| دعم عربي RTL وإنجليزي كامل | 1,064 مفتاح ترجمة وعكس RTL فوري | إنجليزي فقط أو RTL جزئي | لغة واحدة أو واجهة قديمة |
| فصل تكلفة المعمل وعمولات الأطباء | مدمج مع نسب مخصصة لكل إجراء | جداول خارجية غالباً | فوترة أساسية فقط |
| المرونة عند انقطاع الإنترنت | قائمة انتظار + سماح 7 أيام للترخيص | يتوقف فوراً | محلي دون سحابة |
`;

const AR_TOOTH_GUIDE_MARKDOWN = `---
title: جدول تحويل أنظمة ترقيم الأسنان: FDI و Universal و Palmer | دريم دينتال
description: جداول تحويل كاملة لجميع الأسنان الدائمة (32) واللبنية (20) بين أنظمة FDI و Universal و Palmer.
url: https://dreamdental.app/ar/guides/tooth-numbering-systems
---

# جدول تحويل أنظمة ترقيم الأسنان: FDI و Universal و Palmer

## الأسنان الدائمة (32 سناً للبالغين)
| FDI | Universal | Palmer | الأسنان |
| --- | --- | --- | --- |
| 18–11 | #1–#8 | TR 8–1 | الفك العلوي الأيمن (ضرس العقل حتى القاطع المركزي) |
| 21–28 | #9–#16 | TL 1–8 | الفك العلوي الأيسر (القاطع المركزي حتى ضرس العقل) |
| 38–31 | #17–#24 | BL 8–1 | الفك السفلي الأيسر (ضرس العقل حتى القاطع المركزي) |
| 41–48 | #25–#32 | BR 1–8 | الفك السفلي الأيمن (القاطع المركزي حتى ضرس العقل) |

## الأسنان اللبنية (20 سناً للأطفال)
| FDI | Universal | Palmer | الأسنان |
| --- | --- | --- | --- |
| 55–51 | #A–#E | TR E–A | الفك العلوي الأيمن (الرحى الثانية حتى القاطع المركزي) |
| 61–65 | #F–#J | TL A–E | الفك العلوي الأيسر (القاطع المركزي حتى الرحى الثانية) |
| 75–71 | #K–#O | BL E–A | الفك السفلي الأيسر (الرحى الثانية حتى القاطع المركزي) |
| 81–85 | #P–#T | BR A–E | الفك السفلي الأيمن (القاطع المركزي حتى الرحى الثانية) |

الجدول الكامل سنّاً بسن: [https://dreamdental.app/ar/guides/tooth-numbering-systems](https://dreamdental.app/ar/guides/tooth-numbering-systems)
`;

const MARKDOWN_BY_PATH: Record<string, string> = {
  "/": HOME_MARKDOWN,
  "/architecture": ARCHITECTURE_MARKDOWN,
  "/dental-chart": DENTAL_CHART_MARKDOWN,
  "/compare": COMPARE_MARKDOWN,
  "/security": SECURITY_MARKDOWN,
  "/faq": FAQ_MARKDOWN,
  "/guides/tooth-numbering-systems": TOOTH_GUIDE_MARKDOWN,
  "/contact": CONTACT_MARKDOWN,
  "/privacy": PRIVACY_MARKDOWN,
  "/terms": TERMS_MARKDOWN,
  "/ar": AR_HOME_MARKDOWN,
  "/ar/architecture": AR_ARCHITECTURE_MARKDOWN,
  "/ar/dental-chart": AR_DENTAL_CHART_MARKDOWN,
  "/ar/compare": AR_COMPARE_MARKDOWN,
  "/ar/security": AR_SECURITY_MARKDOWN,
  "/ar/faq": AR_FAQ_MARKDOWN,
  "/ar/guides/tooth-numbering-systems": AR_TOOTH_GUIDE_MARKDOWN,
};

export function getMarkdownForPath(pathname: string): string | null {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  if (normalized in MARKDOWN_BY_PATH) {
    return MARKDOWN_BY_PATH[normalized];
  }

  return null;
}

export function estimateMarkdownTokens(markdown: string): number {
  return Math.ceil(markdown.length / 4);
}
