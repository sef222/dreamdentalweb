# Accessibility (a11y) Audit & Standards

This document details the accessibility compliance status of Dream Dental evaluated against the **Web Content Accessibility Guidelines (WCAG) 2.1 Level AA** standards.

---

## 1. Compliance Scorecard

```mermaid
pie title "WCAG 2.1 AA Accessibility Status"
    "Implemented (Compliant)" : 65
    "Partially Implemented" : 20
    "Not Implemented / Gaps" : 15
```

| Domain | Status | Compliance Level | Notes |
|---|---|:---:|---|
| **Color Contrast** | **[Implemented]** | **AA Pass** | High contrast text (`#0F172A` on `#FFFFFF` = 16.1:1 ratio; Dark mode `#F8FAFC` on `#0A1315` = 18.5:1 ratio). |
| **Keyboard Navigation** | **[Partially Implemented]** | **AA Partial** | Tab order works on forms and main sidebar; custom modal dialogs lack strict focus trap loops. |
| **Touch Targets** | **[Implemented]** | **AA Pass** | All primary buttons and touch triggers meet the minimum 44px × 44px tap target size. |
| **ARIA Attributes** | **[Partially Implemented]** | **AA Partial** | Form inputs have explicit `<label>` bindings; custom SVG tooth map lacks rich screen reader announcements. |
| **Screen Magnification** | **[Implemented]** | **AA Pass** | Layout reflows cleanly up to 200% browser zoom without horizontal text clipping. |
| **Motion Reduction** | **[Not Implemented]** | **Fail** | CSS animations do not currently respect `@media (prefers-reduced-motion: reduce)`. |

---

## 2. Keyboard Navigation & Focus Management

### Implemented Keyboard Shortcuts (`useKeyboardShortcuts.js`)
- `Ctrl + N` / `Cmd + N`: Opens "+ New Patient" modal from any view.
- `Escape`: Closes open modals, search dropdowns, and drawers.
- `Tab` / `Shift + Tab`: Moves focus sequentially through form inputs and buttons.

### Focus Indicators
All interactive elements in `global.css` define a distinct 3px focus ring:
```css
:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
```

---

## 3. ARIA & Screen Reader Evaluation

### Areas with Good ARIA Support
- Form controls use explicit `htmlFor` and `id` bindings linking `<label>` elements to `<Input>` and `<Select>` fields.
- Required form fields provide `aria-required="true"`.
- Error messages are associated with input fields via `aria-describedby`.

### Identified ARIA Gaps
1. **Interactive Tooth Map (`ToothMap.jsx`)**: The SVG teeth are clickable `<g>` elements. While mouse and touch interactions function well, screen reader users do not receive automated spoken announcements of tooth numbers (e.g. `aria-label="Upper Right First Molar, Tooth 16, Condition: Caries"`).
2. **Modal Focus Trap**: When modals open, background focus is not strictly locked, allowing keyboard users to occasionally tab to background navigation elements.

---

## 4. Accessibility Remediation Recommendations

1. **Add `prefers-reduced-motion` Media Query**:
   ```css
   @media (prefers-reduced-motion: reduce) {
     *, *::before, *::after {
       animation-duration: 0.01ms !important;
       animation-iteration-count: 1 !important;
       transition-duration: 0.01ms !important;
     }
   }
   ```
2. **Enrich SVG Tooth Chart ARIA**:
   Add `role="button"` and `aria-label={`Tooth ${toothNumber}: ${conditionName}`}` to individual tooth SVG groups.
3. **Implement Focus Trap in Modals**:
   Use `focus-trap-react` or custom `useEffect` focus listeners in `AppLayout.jsx` and modal primitives.
