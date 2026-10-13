# Dream Dental — Design System & Visual Brand Kit

**Audit Date**: October 2026  
**Scope**: Codebase audit (`apps/`, `docs/`, `scripts/`, `shared/`, `tools/`)  
**Product**: Dream Dental Management System  
**Framework**: React 18 (`^18.2.0`), React Router v7 (`^7.6.0`), Vite 6 (`^6.3.3`), Hono Server (`^4.12.26`)  
**Styling Framework**: Tailwind CSS v3 (`tailwindcss: 3`), CSS Custom Properties (`:root` & `[data-theme="dark"]` in [apps/web/src/app/global.css](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L6-L116))  
**Icon Library**: Lucide React (`0.358.0`) in [apps/web/package.json](file:///c:/Users/seifs/Downloads/anything/apps/web/package.json#L28)  

---

## 1. Executive Visual Identity Summary

Dream Dental employs a clinical yet warm palette rooted in **Warm Ivory (`#F6F4EF`)**, **Deep Pine Teal (`#2F6F6A`)**, and **Deep Ink Dark (`#141F23` / `#18252B`)**, accented by **Warm Terracotta (`#D9795B`)**. This deliberate contrast balances clinical cleanliness for dental operatory displays with warm calming aesthetics for patient-facing views and reception workflows. High-density data tables and interactive SVG dental charting utilize strict functional semantic colors for diagnostic accuracy.

---

## 2. Color Palette & Token System

All color tokens are implemented as CSS custom properties in [apps/web/src/app/global.css](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L6-L116), toggled via the `data-theme` attribute on the root `<html>` element.

### 2.1 Light Theme (`:root`)

| Token | Value | Role | Clinical / Semantic Description |
|---|---|---|---|
| `--bg-app` | `#F6F4EF` | Background | Signature Warm Ivory application canvas ([apps/web/src/app/global.css:8](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L8)) |
| `--bg-sidebar` | `#141F23` | Background | Deep Ink Dark sidebar navigation background ([apps/web/src/app/global.css:9](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L9)) |
| `--bg-card` | `#FFFFFF` | Surface | Pure white card and modal surfaces ([apps/web/src/app/global.css:10](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L10)) |
| `--bg-surface` | `#ECE9E2` | Surface | Warm Ivory Muted secondary surface, table headers ([apps/web/src/app/global.css:11](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L11)) |
| `--text-main` | `#18252B` | Text | Primary high-contrast Deep Ink body text ([apps/web/src/app/global.css:13](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L13)) |
| `--text-secondary` | `#5F696B` | Text | Secondary Ink text for descriptions ([apps/web/src/app/global.css:14](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L14)) |
| `--text-muted` | `#899193` | Text | Muted Ink text for subtitles and hints ([apps/web/src/app/global.css:15](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L15)) |
| `--text-light` | `#AAB1B3` | Text | Subtle Slate for input placeholders ([apps/web/src/app/global.css:16](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L16)) |
| `--border-color` | `rgba(24, 37, 43, 0.10)` | Border | Subtle card & table dividers ([apps/web/src/app/global.css:18](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L18)) |
| `--input-border` | `rgba(24, 37, 43, 0.16)` | Border | Form input default border ([apps/web/src/app/global.css:19](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L19)) |
| `--input-border-focus`| `#2F6F6A` | Border | Focus outline ring ([apps/web/src/app/global.css:20](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L20)) |
| `--primary` | `#2F6F6A` | Primary | Dream Dental Pine Teal primary buttons & active fills ([apps/web/src/app/global.css:22](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L22)) |
| `--primary-hover` | `#214F4B` | Primary | Dark Pine button hover fill ([apps/web/src/app/global.css:23](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L23)) |
| `--primary-bg` | `#DCEBE7` | Primary | Soft Pine Mint badge background ([apps/web/src/app/global.css:24](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L24)) |
| `--primary-border` | `rgba(47, 111, 106, 0.25)` | Border | Pine badge stroke border ([apps/web/src/app/global.css:46](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L46)) |
| `--primary-foreground`| `#FFFFFF` | Text | Text color over primary fills ([apps/web/src/app/global.css:25](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L25)) |
| `--accent` | `#D9795B` | Accent | Warm Terracotta brand highlight ([apps/web/src/app/global.css:27](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L27)) |
| `--accent-light` | `#F3DDD5` | Accent | Soft Terracotta tint fill ([apps/web/src/app/global.css:28](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L28)) |
| `--accent-foreground` | `#FFFFFF` | Text | Text color over accent fills ([apps/web/src/app/global.css:29](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L29)) |
| `--clinical-blue` | `#54799A` | Accent | Clinical secondary blue for charts ([apps/web/src/app/global.css:31](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L31)) |
| `--clinical-blue-light`| `#DDE8F0` | Accent | Clinical secondary blue tint ([apps/web/src/app/global.css:32](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L32)) |
| `--success` | `#059669` | Success | Emerald 600 positive status ([apps/web/src/app/global.css:34](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L34)) |
| `--success-bg` | `#ECFDF5` | Success | Emerald 50 success badge background ([apps/web/src/app/global.css:35](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L35)) |
| `--success-border` | `rgba(5, 150, 105, 0.25)` | Border | Emerald success stroke border ([apps/web/src/app/global.css:47](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L47)) |
| `--danger` | `#DC2626` | Danger | Red 600 destructive actions and active caries ([apps/web/src/app/global.css:37](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L37)) |
| `--danger-bg` | `#FEF2F2` | Danger | Red 50 danger badge background ([apps/web/src/app/global.css:38](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L38)) |
| `--danger-border` | `rgba(220, 38, 38, 0.25)` | Border | Red danger stroke border ([apps/web/src/app/global.css:48](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L48)) |
| `--warning` | `#D97706` | Warning | Amber 600 pending alerts & root canals ([apps/web/src/app/global.css:40](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L40)) |
| `--warning-bg` | `#FFFBEB` | Warning | Amber 50 warning badge background ([apps/web/src/app/global.css:41](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L41)) |
| `--warning-border` | `rgba(217, 119, 6, 0.25)` | Border | Amber warning stroke border ([apps/web/src/app/global.css:49](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L49)) |

---

### 2.2 Dark Theme (`[data-theme="dark"]`)

| Token | Value | Role | Clinical / Semantic Description |
|---|---|---|---|
| `--bg-app` | `#0F171A` | Background | Clean Deep Charcoal Ink canvas ([apps/web/src/app/global.css:65](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L65)) |
| `--bg-sidebar` | `#141F23` | Background | Deep Ink Dark sidebar ([apps/web/src/app/global.css:66](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L66)) |
| `--bg-card` | `#18252B` | Surface | Deep Ink Surface cards & modals ([apps/web/src/app/global.css:67](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L67)) |
| `--bg-surface` | `#223239` | Surface | Elevated Ink Surface for table headers ([apps/web/src/app/global.css:68](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L68)) |
| `--text-main` | `#F6F4EF` | Text | Warm Ivory typography for high readability ([apps/web/src/app/global.css:72](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L72)) |
| `--text-secondary` | `#C2CBCD` | Text | Secondary muted ink text ([apps/web/src/app/global.css:73](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L73)) |
| `--text-muted` | `#899193` | Text | Muted text ([apps/web/src/app/global.css:74](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L74)) |
| `--text-light` | `#5F696B` | Text | Dark placeholder text ([apps/web/src/app/global.css:75](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L75)) |
| `--border-color` | `rgba(255, 255, 255, 0.10)` | Border | Subtle white borders ([apps/web/src/app/global.css:77](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L77)) |
| `--input-border` | `rgba(255, 255, 255, 0.16)` | Border | Dark form input border ([apps/web/src/app/global.css:78](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L78)) |
| `--input-border-focus`| `#3D8C86` | Border | Focus outline ring ([apps/web/src/app/global.css:79](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L79)) |
| `--primary` | `#3D8C86` | Primary | Calibrated Pine Teal for dark contrast ([apps/web/src/app/global.css:81](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L81)) |
| `--primary-hover` | `#4EA49E` | Primary | Bright Pine Teal hover ([apps/web/src/app/global.css:82](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L82)) |
| `--primary-bg` | `rgba(47, 111, 106, 0.28)` | Primary | Translucent Pine badge fill ([apps/web/src/app/global.css:83](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L83)) |
| `--primary-border` | `rgba(61, 140, 134, 0.35)` | Border | Pine badge stroke border ([apps/web/src/app/global.css:85](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L85)) |
| `--accent` | `#D9795B` | Accent | Warm Terracotta Accent ([apps/web/src/app/global.css:87](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L87)) |
| `--accent-light` | `rgba(217, 121, 91, 0.22)` | Accent | Translucent Terracotta fill ([apps/web/src/app/global.css:88](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L88)) |
| `--clinical-blue` | `#7097BA` | Accent | Calibrated dark clinical blue ([apps/web/src/app/global.css:91](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L91)) |
| `--clinical-blue-light`| `rgba(84, 121, 154, 0.25)` | Accent | Translucent clinical blue fill ([apps/web/src/app/global.css:92](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L92)) |
| `--success` | `#10B981` | Success | Emerald 500 ([apps/web/src/app/global.css:94](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L94)) |
| `--success-bg` | `#064E3B` | Success | Emerald 900 ([apps/web/src/app/global.css:95](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L95)) |
| `--success-border` | `rgba(16, 185, 129, 0.35)` | Border | Emerald border ([apps/web/src/app/global.css:96](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L96)) |
| `--danger` | `#EF4444` | Danger | Red 500 ([apps/web/src/app/global.css:98](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L98)) |
| `--danger-bg` | `#7F1D1D` | Danger | Red 900 ([apps/web/src/app/global.css:99](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L99)) |
| `--danger-border` | `rgba(239, 68, 68, 0.35)` | Border | Red border ([apps/web/src/app/global.css:100](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L100)) |
| `--warning` | `#F59E0B` | Warning | Amber 500 ([apps/web/src/app/global.css:102](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L102)) |
| `--warning-bg` | `#78350F` | Warning | Amber 900 ([apps/web/src/app/global.css:103](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L103)) |
| `--warning-border` | `rgba(245, 158, 11, 0.35)` | Border | Amber border ([apps/web/src/app/global.css:104](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L104)) |

---

### 2.3 Tailwind Extended Colors ([apps/web/tailwind.config.js:9-15](file:///c:/Users/seifs/Downloads/anything/apps/web/tailwind.config.js#L9-L15))

```javascript
colors: {
  brand: {
    dark: '#122023',   // Conflict: differs from global.css #141F23
    text: '#FFFFFF',
    accent: '#F43F5E'  // Conflict: legacy coral rose; differs from global.css #D9795B
  }
}
```

---

## 3. Typography Standards

All fonts are dynamically imported from Google Fonts via [apps/web/src/app/global.css:1](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L1):
```css
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@300;400;500;600;700&family=Outfit:wght@400;500;600;700&display=swap');
```
*Local font files*: **not found** in repository (all font assets stream over HTTPS).

### 3.1 Font Family Stacks

1. **Latin Body & UI Primitives**: `'Inter', -apple-system, sans-serif`  
   Configured on `body` ([apps/web/src/app/global.css:127](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L127)) and all inputs, selects, buttons ([apps/web/src/app/global.css:141](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L141)).
2. **Headings & Brand Title**: `'Outfit', 'Inter', sans-serif`  
   Configured on `h1, h2, h3, h4, h5, h6` ([apps/web/src/app/global.css:133](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L133)) and modal headers ([apps/web/src/components/ui.jsx:669](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L669)).
3. **Arabic & RTL Interface**: `'IBM Plex Sans Arabic', 'Inter', -apple-system, sans-serif`  
   Applied to `body.rtl` ([apps/web/src/app/global.css:152](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L152)) and dynamically rendered via `AppLayout.jsx:191`.

### 3.2 Typographic Hierarchy Scale

| Role | Font Family | Size | Weight | Line Height | Tracking |
|---|---|---|---|---|---|
| **App Logo** | `'Outfit'` | `26px` | 700 (Bold) | `1.0` | `-0.04em` |
| **Page Header `h1`** | `'Outfit', 'Inter'` | `24px` | 700 (Bold) | `1.2` | `-0.02em` |
| **Section Title `h2`** | `'Outfit', 'Inter'` | `18px` | 600 (SemiBold) | `1.3` | `-0.01em` |
| **Card Title `h3`** | `'Outfit', 'Inter'` | `15px` | 600 (SemiBold) | `1.4` | `normal` |
| **Body Regular** | `'Inter'` | `14px` | 400 (Regular) | `1.5` | `normal` |
| **Body Medium** | `'Inter'` | `14px` | 500 (Medium) | `1.5` | `normal` |
| **Body SemiBold** | `'Inter'` | `14px` | 600 (SemiBold) | `1.5` | `normal` |
| **Table Headers** | `'Inter'` | `13px` | 600 (SemiBold) | `1.2` | `0.05em` (Uppercase) |
| **Captions / Badges** | `'Inter'` | `12px` | 600 (SemiBold) | `1.4` | `normal` |
| **Micro Compact** | `'Inter'` | `11px` | 600 (SemiBold) | `1.2` | `normal` |
| **Nav Section Labels**| `'Inter'` | `10px` | 700 (Bold) | `1.2` | `0.1em` (Uppercase) |

---

## 4. Spacing Scale, Radii, Shadows & Geometry

### 4.1 Spacing Scale
- `4px` (`xs`): Inline icon gaps, badge vertical padding.
- `8px` (`sm`): Button content gaps, input label bottom margin.
- `12px` (`md`): Table cell horizontal padding, card inner spacing.
- `16px` (`lg`): Standard card padding, mobile page horizontal margins.
- `24px` (`xl`): Desktop card padding, section gap, header bottom margin.
- `32px` (`2xl`): Modal container padding, login card inner padding.
- `64px` (`4xl`): Empty state container padding.

### 4.2 Border Radii Tokens ([apps/web/src/app/global.css:56-60](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L56-L60))
- `--radius-sm`: `6px` (Small action buttons, dropdown items, tags)
- `--radius-md`: `8px` (Standard form inputs, textareas, selects, primary buttons)
- `--radius-lg`: `12px` (Cards, table containers, search dropdown popovers)
- `--radius-xl`: `16px` (Modal dialog windows, primary container cards)
- `--radius-full`: `9999px` (Pills, badges, circular avatar badges)

### 4.3 Shadow Tokens ([apps/web/src/app/global.css:51-54, 106-109](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L51-L54))

| Token | Light Theme Elevation | Dark Theme Elevation |
|---|---|---|
| `--shadow-sm` | `0 1px 2px 0 rgba(24, 37, 43, 0.05)` | `0 1px 2px 0 rgba(0, 0, 0, 0.5)` |
| `--shadow-md` | `0 4px 6px -1px rgba(24, 37, 43, 0.05), 0 2px 4px -2px rgba(24, 37, 43, 0.025)` | `0 4px 6px -1px rgba(0, 0, 0, 0.4), 0 2px 4px -2px rgba(0, 0, 0, 0.2)` |
| `--shadow-lg` | `0 10px 15px -3px rgba(24, 37, 43, 0.06), 0 4px 6px -4px rgba(24, 37, 43, 0.025)` | `0 10px 15px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -4px rgba(0, 0, 0, 0.3)` |
| `--shadow-xl` | `0 20px 25px -5px rgba(24, 37, 43, 0.08), 0 8px 10px -6px rgba(24, 37, 43, 0.03)` | `0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.3)` |

### 4.4 Z-Index Scale
- `z-40`: Sticky desktop header ([apps/web/src/components/AppLayout.jsx:254](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/AppLayout.jsx#L254)), sticky mobile header ([apps/web/src/components/TopAppBar.jsx:46](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/TopAppBar.jsx#L46)).
- `z-50`: Sidebar mobile overlay navigation drawer.
- `z-100`: Global autocomplete search results card ([apps/web/src/components/AppLayout.jsx:282](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/AppLayout.jsx#L282)).
- `z-[1000]`: Mobile floating attendance pill ([apps/web/src/components/AttendanceToggle.jsx:157](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/AttendanceToggle.jsx#L157)).
- `z-[9999]`: Modal dialog overlays ([apps/web/src/components/ui.jsx:620](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L620)) & SearchableSelect dropdown menu ([apps/web/src/components/ui.jsx:450](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L450)).

---

## 5. Clinical Color Standards & Medical Legends

### 5.1 Dental Chart Conditions ([ToothGraphic.jsx](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ToothGraphic.jsx#L47-L320), [ToothStateEditorModal.jsx](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ToothStateEditorModal.jsx#L11-L24))

The interactive SVG FDI tooth map renders conditions on specific anatomical surfaces (`B` Buccal, `L` Lingual, `M` Mesial, `D` Distal, `O` Occlusal):

| Condition | Internal Key | Color Hex / Token | Graphic Representation | Clinical Interpretation |
|---|---|---|---|---|
| **Healthy / Sound** | `healthy` | `#10B981` | Clean white fill (`var(--bg-card)`) | Natural sound enamel without pathology |
| **Caries / Decay** | `caries` | `#EF4444` / `var(--danger)` | Solid Red fill on affected surface | Active cavitated caries lesion |
| **Filled / Restored** | `filled` | `#2F6F6A` / `var(--primary)` | Solid Pine Teal fill on affected surface | Existing composite or amalgam restoration |
| **Crown** | `crown` | `#8B5CF6` | 5px Violet perimeter ring + crown peaks | Full prosthetic coverage / artificial crown |
| **Root Canal** | `root_canal` | `#F59E0B` / `#D97706` | 6px Amber vertical canal line + nerve core | Endodontically treated pulp space |
| **Missing** | `missing` | `#6B7280` / `var(--text-secondary)` | 7px Bold gray cross (`X`) with 45% opacity | Extracted or congenitally absent tooth |
| **Extraction Planned** | `extraction_planned` | `#F97316` | 7px Bold diagonal slash line | Tooth scheduled for surgical extraction |
| **Implant** | `implant` | `#14B8A6` / `#0F766E` | Titanium screw post with hex head polygon | Osseointegrated endosseous implant |
| **Bridge** | `bridge` | `#EC4899` | Pink pontic bar connector across units | Fixed partial denture pontic replacement |
| **Fracture** | `fracture` | `#DC2626` | 4px Red jagged crack line path | Traumatic enamel or root fracture |
| **Watch / Monitor** | `watch` | `#EAB308` | Amber corner dot with dark center | Incipient lesion monitored without drilling |
| **Deciduous** | `deciduous` | `#06B6D4` | Cyan primary numbering mode (51–85) | Primary / pediatric deciduous dentition |

### 5.2 Appointment Statuses ([apps/web/src/app/appointments/page.jsx:48-65](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/appointments/page.jsx#L48-L65))

| Status | Color | Background | Clinical Meaning |
|---|---|---|---|
| `scheduled` | `var(--primary)` (`#2F6F6A`) | `var(--primary-bg)` (`#DCEBE7`) | Booked appointment awaiting patient arrival |
| `confirmed` | `#8B5CF6` (Violet) | `#F5F3FF` (Soft Lavender) | Confirmed attendance via phone call or SMS |
| `arrived` | `var(--warning)` (`#D97706`) | `var(--warning-bg)` (`#FFFBEB`) | Patient arrived at clinic; in waiting room |
| `in_treatment` | `var(--danger)` (`#DC2626`) | `var(--danger-bg)` (`#FEF2F2`) | Patient actively seated in operatory chair |
| `completed` | `var(--success)` (`#059669`) | `#F0FDF4` (Soft Mint) | Clinical encounter finished; ready for billing |
| `cancelled` | `var(--text-secondary)` (`#5F696B`) | `var(--bg-app)` (`#F6F4EF`) | Encounter called off |
| `no-show` | `var(--danger)` (`#DC2626` / `#EF4444`) | `var(--danger-bg)` (`#FEF2F2`) | Patient missed scheduled slot without notice |

### 5.3 Treatment Plan Lifecycle Statuses ([apps/web/src/app/treatment-plans/page.jsx:40-58](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/treatment-plans/page.jsx#L40-L58))

| Status | Color | Background | Administrative Meaning |
|---|---|---|---|
| `draft` | `var(--text-secondary)` (`#5F696B`) | `var(--bg-app)` (`#F6F4EF`) | Preliminary estimate created by dentist/staff |
| `proposed` | `#8B5CF6` (Violet) | `#F5F3FF` (Soft Lavender) | Presented to patient for financial review |
| `approved` | `var(--primary)` (`#2F6F6A`) | `var(--primary-bg)` (`#DCEBE7`) | Signed/approved by patient; ready to schedule |
| `active` | `var(--primary)` (`#2F6F6A`) | `var(--primary-bg)` (`#DCEBE7`) | Clinical phase active and in progress |
| `in_progress` | `var(--primary)` (`#2F6F6A`) | `var(--primary-bg)` (`#DCEBE7`) | Procedures being executed across visits |
| `completed` | `var(--success)` (`#059669`) | `var(--success-bg)` (`#ECFDF5`) | All procedure items delivered and invoiced |
| `cancelled` | `var(--danger)` (`#DC2626`) | `var(--danger-bg)` (`#FEF2F2`) | Treatment plan declined or abandoned |

---

## 6. Hard-Coded Colors Audit

Outside of formal CSS tokens in `global.css`, **218 distinct hard-coded hex colors** appear across source files (totaling **692 occurrences**).

### Top 20 Hard-Coded Hex Colors Outside Tokens:

| Hex | Occurrences | Primary Usages | Inconsistency Note |
|---|---|---|---|
| `#FFFFFF` | 134 | Inline style fills, card icons, button labels | Should leverage `var(--bg-card)` or `var(--primary-foreground)` |
| `#2F6F6A` | 44 | Pine Teal button borders, active filters, tooth fills | Hardcoded value of `var(--primary)` |
| `#8B5CF6` | 33 | Violet color for crowns and confirmed appointments | Untokenized violet; exists without formal CSS token |
| `#EF4444` | 31 | Red 500 for caries lesions and destructive alerts | Near duplicate of `var(--danger)` (`#DC2626`) |
| `#10B981` | 27 | Emerald 500 for healthy tooth status | Near duplicate of `var(--success)` (`#059669`) |
| `#DC2626` | 26 | Destructive buttons, tooth fractures | Hardcoded value of `var(--danger)` |
| `#6B7280` | 22 | Gray 500 for missing tooth indicator | Untokenized gray; near duplicate of `var(--text-secondary)` |
| `#F3F4F6` | 20 | Light gray hover surfaces | Conflicts with `var(--bg-surface)` (`#ECE9E2`) |
| `#14B8A6` | 15 | Teal 500 for implant screw posts | Untokenized clinical teal |
| `#EAB308` | 14 | Yellow 500 for tooth watch alert status | Untokenized alert yellow |
| `#EC4899` | 12 | Pink 500 for dental bridges | Untokenized clinical pink |
| `#D97706` | 11 | Amber 600 for root canal vertical lines | Hardcoded value of `var(--warning)` |
| `#1E293B` | 11 | Slate 800 dark containers | Conflicts with Deep Ink `var(--bg-card)` (`#18252B`) |
| `#B45309` | 9 | Amber 700 text in treatment plan items | Hardcoded dark amber |
| `#A7F3D0` | 8 | Emerald 200 border for lab received badges | Hardcoded emerald badge border |
| `#F59E0B` | 7 | Amber 500 in ToothStateEditorModal | Duplicate of dark warning token |
| `#9CA3AF` | 7 | Gray 400 icons | Near duplicate of `var(--text-light)` |
| `#BBF7D0` | 6 | Emerald 200 border for lab delivered badges | Hardcoded light emerald border |
| `#FEF2F2` | 5 | Red 50 background for lab cancelled badge | Hardcoded value of `var(--danger-bg)` |
| `#F97316` | 5 | Orange 500 for planned extraction slash | Untokenized clinical orange |
