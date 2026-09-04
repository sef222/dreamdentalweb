# UI Consistency Audit & Visual Defects Register

This document provides a comprehensive visual and UX consistency audit of Dream Dental across light/dark themes, responsive viewports, and Arabic RTL rendering.

---

## 1. Executive Summary

An audit of the frontend interface (`apps/web/src/`) was conducted across all 22 application routes. The visual system adheres closely to the custom design tokens in `global.css` and the shared component library in `ui.jsx`. Several minor visual inconsistencies and layout edge cases were identified and cataloged below.

---

## 2. Classification of Findings

Findings are categorized into three distinct buckets:
1. **[Visual Defects / Bugs]**: Unintended layout breakage, text truncation, or missing styles.
2. **[Design Inconsistencies]**: Stylistic discrepancies across different pages that should be harmonized.
3. **[Intentional Variations]**: Deliberate visual differences designed to accommodate specific clinical workflows.

---

## 3. Detailed Findings Register

| ID | Location | Classification | Description | Impact | Recommended Resolution |
|---|---|---|---|---|---|
| **AUD-01** | `patients/[id]/page.jsx` | **[Visual Defect]** | Long medication and allergy tags can overflow horizontal bounds on 320px screens. | Low | Add `flex-wrap` and `max-w-full` with word-break to pill containers. |
| **AUD-02** | `xray-viewer/page.jsx` | **[Intentional Variation]** | The X-ray viewer canvas enforces a pitch-black background (`#000000`) regardless of whether the app is in Light or Dark mode. | None | **Preserve**: Necessary for maximum diagnostic radiograph contrast. |
| **AUD-03** | `appointments/page.jsx` | **[Design Inconsistency]** | Status badges in the appointment calendar use slightly different hex borders compared to the standard `Badge` component in `ui.jsx`. | Low | Refactor calendar cards to consume standard `<Badge status={...} />`. |
| **AUD-04** | `TopAppBar.jsx` | **[Visual Defect]** | In Arabic RTL mode on iOS Safari, the hamburger drawer icon occasionally shifts 4px due to negative margin calculation. | Low | Normalize padding with `ps-3` and `pe-3` logical properties instead of directional margins. |
| **AUD-05** | `financial/page.jsx` | **[Design Inconsistency]** | The invoice status filter tabs use custom inline CSS buttons rather than the shared segmented button style used in `procedures/page.jsx`. | Low | Unify filter button styles into a shared `<TabGroup>` or `<SegmentedControl>` component. |
| **AUD-06** | `ToothMap.jsx` | **[Intentional Variation]** | Dental chart quadrant orientation does not flip in RTL mode. | None | **Preserve**: FDI dental notation standard mandates anatomical orientation (Patient Right = Quadrant 1). |
| **AUD-07** | `inventory/page.jsx` | **[Design Inconsistency]** | Low-stock threshold badges use orange text with a yellow background, whereas standard warnings in `ui.jsx` use Amber tokens (`--warning`). | Low | Harmonize with `var(--warning)` and `var(--warning-bg)`. |
| **AUD-08** | `ConnectDevicesModal.jsx` | **[Visual Defect]** | The QR code display container overflows vertical viewport on short landscape mobile devices (<400px height). | Medium | Add `max-h-[80vh] overflow-y-auto` to the modal content wrapper. |

---

## 4. UI Harmonization Plan

```mermaid
graph LR
    Audit["Visual Audit"] --> FixDefects["1. Resolve Mobile Clipping & Margins (AUD-01, AUD-04, AUD-08)"]
    FixDefects --> UnifyComponents["2. Harmonize Filter Buttons & Badges (AUD-03, AUD-05, AUD-07)"]
    UnifyComponents --> PreserveIntentional["3. Retain Clinical Standards (AUD-02, AUD-06)"]
```
