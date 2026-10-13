# Brand & UI Audit: Comparison, Issues & Inconsistencies

**Audit Date**: October 2026  
**Target Codebase**: Dream Dental Management System  
**Output Location**: `_brand-kit/issues.md`  

---

## 1. Ad Palette vs. App Palette Comparison

The table below contrasts the proposed Ad Palette with Dream Dental's production token system, identifying the closest matching code tokens and recommending the ideal values for ad creative.

| Ad Color Name | Ad Hex | Closest Code Token | Code Hex / Value | Perceptual Alignment & Delta | Recommendation for Ad Creative |
|---|---|---|---|---|---|
| **Ivory** | `#F6F1E7` | `--bg-app` (Light)<br>`--text-main` (Dark) | `#F6F4EF`<br>`#F6F4EF` | $\Delta E \approx 1.5$. Extremely close warm ivory tint. App's `#F6F4EF` is slightly cooler/cleaner. | **Use `#F6F4EF`** (or `#F6F1E7`). Both represent the core Dream Dental warm canvas identity. |
| **Ink** | `#1E2A2B` | `--text-main` (Light)<br>`--bg-card` (Dark)<br>`--bg-sidebar` | `#18252B`<br>`#18252B`<br>`#141F23` | $\Delta E \approx 2.0$. Very close deep charcoal ink with subtle pine-blue undertones. | **Use `#18252B`** for primary text and dark UI cards. Use `#141F23` for deep background frames. |
| **Teal** | `#1F7A7A` | `--primary` (Light)<br>`--primary` (Dark) | `#2F6F6A`<br>`#3D8C86` | $\Delta E \approx 5.2$. The ad teal `#1F7A7A` is more saturated cyan-teal; the app's `#2F6F6A` is calibrated "Pine Teal" with an earthy, calming clinical tone. | **Use `#2F6F6A`** (Dream Dental Pine Teal) for all hero buttons and primary brand accents so ads match the live product. |
| **Deep Teal** | `#145757` | `--primary-hover` (Light)<br>`--bg-sidebar` | `#214F4B`<br>`#141F23` | $\Delta E \approx 4.1$. Both are rich forest/pine dark tones providing depth. | **Use `#214F4B`** for button active/hover states; use `#141F23` for container backgrounds. |
| **Terracotta** | `#C8643C` | `--accent`<br>Wordmark Accent | `#D9795B`<br>`#DA6C70` | $\Delta E \approx 4.8$. Ad terracotta is slightly darker/browner; the app's `#D9795B` is a vibrant warm terracotta coral. | **Use `#D9795B`** for high-impact CTA buttons, attention badges, and highlight elements. |
| **Warm Shadow** | `#D9D1C1` | `--bg-surface`<br>`--border-color` | `#ECE9E2`<br>`rgba(24, 37, 43, 0.10)` | `#D9D1C1` is deeper than `#ECE9E2` (warm stone sand vs muted ivory surface). | **Use `#D9D1C1`** as a warm container border or soft shadow tint over `#F6F4EF` backgrounds. |

---

## 2. Confirmed Design System Inconsistencies

### 2.1 Duplicate & Conflicting Tokens

1. **Tailwind Config vs. CSS Variables**:
   - [apps/web/tailwind.config.js:11](file:///c:/Users/seifs/Downloads/anything/apps/web/tailwind.config.js#L11) defines `brand.dark: '#122023'`, whereas [apps/web/src/app/global.css:9](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L9) defines `--bg-sidebar: #141F23`.
   - [apps/web/tailwind.config.js:13](file:///c:/Users/seifs/Downloads/anything/apps/web/tailwind.config.js#L13) defines `brand.accent: '#F43F5E'` (hot rose pink), whereas [apps/web/src/app/global.css:27](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L27) defines `--accent: #D9795B` (warm terracotta) and the vector logo wordmark ([apps/web/public/dreamdental-wordmark-dark.svg:2](file:///c:/Users/seifs/Downloads/anything/apps/web/public/dreamdental-wordmark-dark.svg#L2)) uses `#DA6C70`.
2. **Outdated Documentation Tokens**:
   - [docs/ui-design-system.md:18-37](file:///c:/Users/seifs/Downloads/anything/docs/ui-design-system.md#L18-L37) documents obsolete tokens from an earlier iteration (`--bg-app: #F8FAFC`, `--text-main: #0F172A`, `--primary: #122023`, `--primary: #F43F5E` in dark mode). None of these match the current active palette in `global.css`.

### 2.2 Hard-Coded Colors Outside Tokens

An automated scan of all source files in `apps/web/src` revealed **218 distinct hard-coded hex colors** across **692 locations**:
1. **Hard-coded Primary Teal (`#2F6F6A`)**: Used 44 times in inline styles across `appointments`, `patients`, `procedures`, `treatment-plans`, `ui.jsx`, and `ToothGraphic.jsx` instead of `var(--primary)`.
2. **Hard-coded Destructive Red (`#DC2626` & `#EF4444`)**: Used 57 times (26 times `#DC2626`, 31 times `#EF4444`) in button styling and tooth condition maps instead of `var(--danger)`.
3. **Hard-coded White (`#FFFFFF`)**: Used 134 times in inline styles for button text, icons, and card backgrounds instead of `var(--bg-card)` or `var(--primary-foreground)`.
4. **Hard-coded Deep Ink (`#18252B`)**: Used in [apps/web/src/app/login/page.jsx:285](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/login/page.jsx#L285) (`backgroundColor: '#18252B'`) instead of `var(--bg-card)` or a semantic token.

### 2.3 Near-Duplicate Colors

- **Clinical Reds**: `#DC2626` (Red 600 in `global.css`), `#EF4444` (Red 500 in `ToothGraphic.jsx`), and `#F87171` / `#FCA5A5` (Red 400/300) are used concurrently to represent caries and errors.
- **Clinical Greens**: `#059669` (Emerald 600 in `global.css`) vs `#10B981` (Emerald 500 in `ToothStateEditorModal.jsx`) for healthy teeth and completed procedures.
- **Alert Ambers**: `#D97706` (Amber 600 in `global.css`) vs `#F59E0B` (Amber 500 in `ToothStateEditorModal.jsx`) vs `#EAB308` (Yellow 500 in `ToothGraphic.jsx` for watch status).
- **Dark Surfacing**: `#122023` (Tailwind brand.dark), `#141F23` (Sidebar), `#18252B` (Dark card / Login canvas), and `#0F171A` (Dark app canvas) create 4 micro-variations of dark ink.

### 2.4 Missing Dark-Theme Adaptations

1. **Light Pastel Appointment Badges**:
   In [apps/web/src/app/appointments/page.jsx:59, 62](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/appointments/page.jsx#L59), `STATUS_BG.confirmed: "#F5F3FF"` and `STATUS_BG.completed: "#F0FDF4"` are hardcoded light tints that remain bright in dark mode (`data-theme="dark"`).
2. **Lab Order Badges**:
   In [apps/web/src/app/treatment-plans/[id]/page.jsx:38-40](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/treatment-plans/%5Bid%5D/page.jsx#L38), `LAB_STATUS_BADGES` uses hardcoded light backgrounds (`#EFF6FF`, `#ECFDF5`, `#F0FDF4`) that do not adapt to dark mode.
3. **ToothGraphic Incomplete Dark Tokenization**:
   In [apps/web/src/components/ToothGraphic.jsx:154, 163](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ToothGraphic.jsx#L154), surface stroke fallbacks default to `rgba(24, 37, 43, 0.16)` (light mode ink), causing borders to disappear against dark mode cards.

### 2.5 Emoji Icons Used as UI Elements

Rather than using consistent Lucide vector icons, several key views render native Unicode emojis as interface icons:
1. **Dashboard Feed**: [apps/web/src/app/dashboard/page.jsx:391-393](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/dashboard/page.jsx#L391-L393) checks `act.icon === "📝"`, `"💰"`, `"📅"`.
2. **Dental Chart Edit Button**: [apps/web/src/app/dental-chart/page.jsx:826](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/dental-chart/page.jsx#L826) contains `{t("✏️ Edit Tooth States (Full Editor)")}`.
3. **Procedure & Bundle Catalog**: [apps/web/src/app/procedures/page.jsx:64, 85, 315, 456](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/procedures/page.jsx#L64) defaults procedure templates to `"🦷"` and bundles to `"📦"`.
4. **Procedure Card**: [apps/web/src/app/procedures/ProcedureCard.jsx:56](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/procedures/ProcedureCard.jsx#L56) renders `{tmpl.emoji || "🦷"}` directly in the card header.
5. **Treatment Plan Item Dropdown**: [apps/web/src/app/treatment-plans/page.jsx:199, 203](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/treatment-plans/page.jsx#L199) embeds `"📦"` and `"🦷"` into `<Select>` option labels.
6. **Modal Warning Header**: [apps/web/src/components/InsufficientMaterialsModal.jsx:101](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/InsufficientMaterialsModal.jsx#L101) renders `<span>⚠️</span>` instead of `<AlertTriangle />`.

### 2.6 Outdated & Inconsistent Logo Usage

1. **Missing Light-Background Wordmark**:
   [apps/web/public/dreamdental-wordmark-dark.svg](file:///c:/Users/seifs/Downloads/anything/apps/web/public/dreamdental-wordmark-dark.svg) has hardcoded `fill="white"` lettering. No companion `dreamdental-wordmark-light.svg` (or dark-text variant) exists in the repository.
2. **Outdated Design System Documentation**:
   [docs/ui-design-system.md:113-117](file:///c:/Users/seifs/Downloads/anything/docs/ui-design-system.md#L113-L117) documents an old text logo (`dream<span style={{ color: '#F43F5E' }}>dental</span>`) rather than the active SVG wordmark asset.
3. **Binary Duplicate Desktop Icons**:
   `apps/icon.ico` and `apps/web/public/favicon.ico` are 100% binary identical duplicates (identical MD5: `57e6295c17cf4f2c7ce5e2e8c4fba4f2`) maintained in two separate locations.
4. **Text-Only Printable Documents**:
   [apps/web/src/components/MedicalDeclarationPrint.jsx:80](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/MedicalDeclarationPrint.jsx#L80) uses a plain Arial text header (`<h1>${clinicName.toUpperCase()}</h1>`) without rendering the official brand logo.

### 2.7 Untranslated Strings & Grammatical Issues

1. **Hardcoded English UI Nodes (14 locations)**:
   - [apps/web/src/app/activate/page.jsx:244, 267](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/activate/page.jsx#L244): Hardcoded clinic name placeholder `"Dr. Smith Dental Clinic"` and license placeholder `"DREAM-XXXX-XXXX-XXXX"`.
   - [apps/web/src/app/login/page.jsx:195, 204, 215, 254](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/login/page.jsx#L195): Hardcoded placeholders `"Ahmed"`, `"Hassan"`, `"admin@dreamdental.com"`, `"you@dreamdental.com"`.
   - [apps/web/src/app/settings/page.jsx:436, 707](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/settings/page.jsx#L436): Hardcoded database connection string and button text `"DELETE EVERYTHING"`.
   - [apps/web/src/components/LicenseActivationModal.jsx:98, 116](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/LicenseActivationModal.jsx#L98): Hardcoded placeholder attributes.
   - [apps/web/src/components/MedicalDeclarationPrint.jsx:22, 36, 146, 160](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/MedicalDeclarationPrint.jsx#L22): Hardcoded text `>Medical Information:<` and `>English<`.
2. **Arabic Grammatical Inconsistencies**:
   - **Root Verbs vs. Verbal Nouns**: The core actions in [apps/web/src/locales/ar.json](file:///c:/Users/seifs/Downloads/anything/apps/web/src/locales/ar.json) are translated as imperfect verbs rather than standard Arabic UI verbal nouns (Masdar):
     - "Save": `"يحفظ"` (he saves) vs "Save Changes": `"حفظ التغييرات"` (saving changes).
     - "Cancel": `"يلغي"` (he cancels) instead of standard UI `"إلغاء"`.
     - "Delete": Egyptian colloquial `"يمسح"` (he wipes) vs "Delete Patient": standard `"حذف المريض"`.
     - "Search": `"يبحث"` (he searches) vs header input: `"البحث عن المرضى..."`.
