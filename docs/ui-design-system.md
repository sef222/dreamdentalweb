# Frontend Visual Design System

This document specifies the complete visual design system of Dream Dental as implemented in `apps/web/src/app/global.css`, `apps/web/tailwind.config.js`, and the core component library.

---

## 1. Design Philosophy & Aesthetic Foundation

Dream Dental utilizes a clinical, high-contrast, modern interface designed for fast data entry in dental operatories and reception desks. It supports both **Light Mode** (default for daytime clinical clarity) and **Dark Mode** (for darkened X-ray viewing and surgical suites).

---

## 2. Color Palette & Token System

### Light Theme Tokens (`:root`)
| Token Name | Hex Value | Semantic Role |
|---|---|---|
| `--bg-app` | `#F8FAFC` | Light slate blue-gray application background |
| `--bg-sidebar` | `#122023` | Deep teal brand dark sidebar |
| `--bg-card` | `#FFFFFF` | Pure white content cards and modal surfaces |
| `--bg-surface` | `#F1F5F9` | Light gray table headers and secondary surfaces |
| `--text-main` | `#0F172A` | Primary high-contrast slate 900 text |
| `--text-secondary`| `#334155` | Secondary slate 700 text |
| `--text-muted` | `#64748B` | Subtitle and helper slate 500 text |
| `--text-light` | `#94A3B8` | Placeholder and icon slate 400 text |
| `--border-color`| `#E2E8F0` | Default card and table border color |
| `--input-border` | `#CBD5E1` | Form input border |
| `--input-border-focus`| `#3B82F6`| Active input focus ring border |
| `--primary` | `#122023` | Brand Dark primary button and active element fill |
| `--primary-hover`| `#1B2E32`| Brand Dark hover state |
| `--primary-bg` | `#E7ECEE` | Primary light badge background |
| `--success` | `#059669` | Emerald 600 success text / active badges |
| `--success-bg` | `#ECFDF5` | Emerald 50 success badge background |
| `--danger` | `#DC2626` | Red 600 error messages / destructive actions |
| `--danger-bg` | `#FEF2F2` | Red 50 danger badge background |
| `--warning` | `#D97706` | Amber 600 pending alerts |
| `--warning-bg` | `#FFFBEB` | Amber 50 warning badge background |

### Dark Theme Tokens (`[data-theme="dark"]`)
| Token Name | Hex Value | Semantic Role |
|---|---|---|
| `--bg-app` | `#0A1315` | Deep dark teal application canvas |
| `--bg-sidebar` | `#122023` | Brand Dark navigation drawer |
| `--bg-card` | `#122023` | Brand Dark card containers |
| `--bg-surface` | `#1B2E32` | Elevated surface / table headers |
| `--text-main` | `#F8FAFC` | High-contrast light text |
| `--text-secondary`| `#CBD5E1`| Muted light gray text |
| `--border-color`| `#334155` | Dark slate border |
| `--primary` | `#F43F5E` | Coral Rose accent primary |
| `--primary-hover`| `#FB7185`| Coral Rose hover accent |
| `--primary-bg` | `#4C1D29` | Dark coral badge fill |
| `--success` | `#10B981` | Emerald 500 green |
| `--danger` | `#EF4444` | Red 500 error |
| `--warning` | `#F59E0B` | Amber 500 warning |

---

## 3. Typography Standards

```mermaid
graph TD
    subgraph Font_Families ["Font Families"]
        Outfit["Outfit (Google Fonts) — Headings & Brand Logo"]
        Inter["Inter (Google Fonts) — English Body Text & Tables"]
        Arabic["IBM Plex Sans Arabic (Google Fonts) — Arabic & RTL Text"]
    end
```

### Typographic Hierarchy
| Element | Font Family | Size | Weight | Line Height | Tracking |
|---|---|---|---|---|---|
| **App Logo** | `'Outfit'` | `26px` | 700 (Bold) | `1.0` | `-0.04em` |
| **Page Header `h1`** | `'Outfit', 'Inter'` | `24px` | 700 (Bold) | `1.2` | `-0.02em` |
| **Section Title `h2`**| `'Outfit', 'Inter'` | `18px` | 600 (SemiBold) | `1.3` | `-0.01em` |
| **Card Title `h3`** | `'Outfit', 'Inter'` | `15px` | 600 (SemiBold) | `1.4` | `normal` |
| **Body Regular** | `'Inter'` | `14px` | 400 (Regular) | `1.5` | `normal` |
| **Body Medium** | `'Inter'` | `14px` | 500 (Medium) | `1.5` | `normal` |
| **Table Headers** | `'Inter'` | `13px` | 600 (SemiBold) | `1.2` | `0.05em` (Uppercase) |
| **Captions / Badges**| `'Inter'` | `12px` | 600 (SemiBold) | `1.2` | `normal` |
| **Nav Section Labels**| `'Inter'` | `10px` | 700 (Bold) | `1.2` | `0.1em` (Uppercase) |

---

## 4. Spacing Scale, Border Radius & Elevation

### Spacing Scale
- `4px` (xs) — Inline icon gaps, badge padding.
- `8px` (sm) — Button content gaps, input label margins.
- `12px` (md) — Card inner spacing, table cell padding.
- `16px` (lg) — Mobile page margins, standard card padding.
- `24px` (xl) — Desktop card padding, section gap.
- `32px` (2xl) — Page header margin, modal container padding.

### Border Radius Tokens
- `--radius-sm`: `6px` (Small buttons, input tags)
- `--radius-md`: `8px` (Standard form inputs, select dropdowns, buttons)
- `--radius-lg`: `12px` (Cards, table containers, search dropdowns)
- `--radius-xl`: `16px` (Primary modal dialogs, floating quick action cards)

### Shadow Tokens
- `--shadow-sm`: `0 1px 2px 0 rgba(0, 0, 0, 0.05)`
- `--shadow-md`: `0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.025)`
- `--shadow-lg`: `0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -4px rgba(0, 0, 0, 0.025)`
- `--shadow-xl`: `0 20px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.025)`

---

## 5. Icons & Branding Conventions

- **Icon Library**: [Lucide React](https://lucide.dev/) (v0.358.0).
- **Icon Style**: Outlined stroke (stroke width `1.75px` to `2.0px`), size `16px` (inline buttons/navigation) and `20px` (headers/actions).
- **Brand Logo**: Custom rendered text logo with coral tooth highlight:
  ```jsx
  <div style={{ fontFamily: 'Outfit', fontWeight: 700, fontSize: 26, letterSpacing: '-0.04em' }}>
    dream<span style={{ color: '#F43F5E' }}>dental</span>
  </div>
  ```
- **Tooth Icon**: `CustomToothIcon.jsx` SVG rendering an anatomical molar tooth crown and roots with clean bezier curves.
