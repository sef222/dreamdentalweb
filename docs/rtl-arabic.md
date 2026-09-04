# Arabic Localization & Right-to-Left (RTL) Design

This document details the internationalization architecture, Right-to-Left (RTL) rendering engine, Arabic typography, and translation dictionary in Dream Dental.

---

## 1. Localization Architecture Overview

Dream Dental provides native, production-grade **Arabic (ar)** and **English (en)** localization. Language switching updates document direction (`dir="rtl"` or `dir="ltr"`), switches font families, and mirrors the entire application navigation and component layout without requiring a page reload.

```mermaid
flowchart TD
    UserToggle["Language Selector (Header / Login)"]
    LangContext["LanguageProvider (useLanguage.js)"]
    DocElement["document.documentElement (dir='rtl', lang='ar')"]
    CSSRule["CSS [dir='rtl'] & font-family 'IBM Plex Sans Arabic'"]
    Components["All UI Components re-render via t('key')"]

    UserToggle -->|setLanguage('ar')| LangContext
    LangContext --> DocElement
    DocElement --> CSSRule
    LangContext --> Components
```

---

## 2. Arabic Typography & Font Hierarchy

When `dir="rtl"` is active, CSS rules in `apps/web/src/app/global.css` override default typography with **IBM Plex Sans Arabic** (loaded via Google Fonts):

```css
[dir="rtl"], [dir="rtl"] body, [dir="rtl"] input, [dir="rtl"] select, [dir="rtl"] button, [dir="rtl"] textarea {
  font-family: 'IBM Plex Sans Arabic', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  letter-spacing: 0 !important; /* Arabic script requires natural cursive kerning */
}
```

### Typographic Adjustments for Arabic
- **Tracking / Letter Spacing**: Stripped (`letter-spacing: 0`) to preserve continuous Arabic cursive ligatures.
- **Line Heights**: Increased slightly (`line-height: 1.6`) to accommodate tall Arabic ascenders and descenders (e.g. letters like *Alef*, *Lam*, *Jeem*, *Yaa*).

---

## 3. RTL Bidirectional Layout Conventions

### 1. Navigation & Layout Mirroring
- **Sidebar**: Renders on the **Right** side of the screen in RTL mode and the **Left** in LTR mode.
- **Back / Forward Buttons**: Icons flip automatically (`<ChevronRight>` becomes Back and `<ChevronLeft>` becomes Forward in RTL).
- **Form Inputs**: Text alignment switches to `right`, with label tags and validation error indicators pinned to the right edge.
- **Table Columns**: Sequence begins on the right; numeric and currency columns are aligned appropriately for RTL reading.

### 2. Clinical Charting in RTL
- **Dental Chart (`ToothMap.jsx`)**: The anatomical FDI tooth map preserves anatomical quadrant orientation (Quadrant 1 is Patient Right, Quadrant 2 is Patient Left) to maintain medical charting standards regardless of display language.

---

## 4. Translation Dictionary (`src/locales/translations.js`)

Translations are stored in a centralized key-value dictionary with 300+ clinical and administrative phrases:

```javascript
export const translations = {
  en: {
    dashboard: "Dashboard",
    patients: "Patients",
    appointments: "Appointments",
    dentalChart: "Dental Chart",
    treatmentPlans: "Treatment Plans",
    invoices: "Invoices",
    payroll: "Payroll",
    // ...
  },
  ar: {
    dashboard: "لوحة التحكم",
    patients: "المرضى",
    appointments: "المواعيد",
    dentalChart: "مخطط الأسنان",
    treatmentPlans: "خطط العلاج",
    invoices: "الفواتير",
    payroll: "الرواتب والعمولات",
    // ...
  }
};
```

### Usage Pattern in Components
```jsx
import { useLanguage } from "../utils/useLanguage";

export function PatientHeader() {
  const { t, isRTL } = useLanguage();
  return (
    <div className={`flex items-center ${isRTL ? 'space-x-reverse' : ''}`}>
      <h1>{t("patients")}</h1>
    </div>
  );
}
```
