# Dream Dental — UI Component Library Specification

**Audit Date**: October 2026  
**Scope**: Component directory (`apps/web/src/components/`) and page components (`apps/web/src/app/`)  
**Base Primitives File**: [apps/web/src/components/ui.jsx](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx)  

---

## 1. Component Catalog

### 1.1 Buttons (`Button`)

- **File Path**: [apps/web/src/components/ui.jsx:38-164](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L38-L164)
- **Props**: `children`, `variant = "primary"`, `size = "md"`, `onClick`, `className`, `style`, `disabled = false`, `loading = false`, `type = "button"`, `fullWidth = false`, `icon = null`

#### Variants & Colors:
1. `primary`:
   - Background: `var(--primary)` (`#2F6F6A` light / `#3D8C86` dark)
   - Color: `#FFFFFF`
   - Shadow: `0 2px 8px rgba(47, 111, 106, 0.25)`
   - Border: `1px solid transparent`
   - Hover Background: `var(--primary-hover)` (`#214F4B` light / `#4EA49E` dark)
2. `secondary`:
   - Background: `var(--bg-surface)` (`#ECE9E2` light / `#223239` dark)
   - Color: `var(--text-main)` (`#18252B` light / `#F6F4EF` dark)
   - Border: `1px solid var(--border-color)`
   - Hover Background: `var(--border-color)`
3. `outline`:
   - Background: `transparent`
   - Color: `var(--primary)`
   - Border: `1px solid var(--primary-border)`
   - Hover Background: `var(--primary-bg)` (`#DCEBE7`)
4. `danger`:
   - Background: `var(--danger)` (`#DC2626` light / `#EF4444` dark)
   - Color: `#FFFFFF`
   - Shadow: `0 2px 8px rgba(220, 38, 38, 0.2)`
   - Border: `1px solid transparent`
5. `ghost`:
   - Background: `transparent`
   - Color: `var(--text-secondary)`
   - Border: `1px solid transparent`
   - Hover Background: `var(--bg-surface)`, Hover Color: `var(--text-main)`

#### Sizes:
- `sm`: Padding `6px 12px`, Font size `13px`, Border radius `var(--radius-md)` (8px), Gap `6px`.
- `md`: Padding `9px 18px`, Font size `14px`, Border radius `var(--radius-md)` (8px), Gap `8px`.
- `lg`: Padding `12px 24px`, Font size `15px`, Border radius `var(--radius-lg)` (12px), Gap `10px`.

#### States:
- **Hover**: 200ms background transition (`all 0.2s cubic-bezier(0.4, 0, 0.2, 1)`).
- **Active**: Scale down `transform: scale(0.97)` via global css `button:not(:disabled):active` ([apps/web/src/app/global.css:201](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L201)).
- **Disabled**: `cursor: not-allowed; opacity: 0.5` (native) / `0.6` (prop).
- **Loading**: Replaces/prefixes content with a 16x16px animated circular SVG spinner (`animate-spin`), sets `cursor: not-allowed; opacity: 0.6`.
- **Focus Visible**: `outline: 2px solid var(--primary); outline-offset: 2px;` ([apps/web/src/app/global.css:211](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L211)).

---

### 1.2 Form Inputs (`Input`)

- **File Path**: [apps/web/src/components/ui.jsx:294-332](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L294-L332)
- **Props**: `label`, `error`, `isRTL`, `style`, `required`, `hint`, `type`, HTML input props.
- **Key Styles**:
  - Padding: `10px 14px`
  - Border Radius: `var(--radius-md)` (8px)
  - Typography: `14px`, font-family `'Inter', sans-serif`
  - Background: `var(--bg-card)`
  - Text Color: `var(--text-main)`
- **States**:
  - **Default**: Border `1px solid var(--input-border)` (`rgba(24, 37, 43, 0.16)` light / `rgba(255, 255, 255, 0.16)` dark).
  - **Focus**: Border `1px solid var(--input-border-focus)` (`#2F6F6A`), Box Shadow `0 0 0 3px rgba(47, 111, 106, 0.20)`.
  - **Error**: Border `1px solid var(--danger)` (`#DC2626`), Box Shadow `0 0 0 3px rgba(220, 38, 38, 0.15)`. Displays 12px red error text with SVG warning icon.
  - **Required Indicator**: `<span style={{ color: "var(--danger)" }}>*</span>`.
  - **Bidirectional Isolation**: When `type` is `"email"`, `"tel"`, `"password"`, or `"url"`, forced to `direction: ltr; text-align: left` regardless of interface language.

---

### 1.3 Select Dropdowns (`Select` & `SearchableSelect`)

#### Native Select (`Select`):
- **File Path**: [apps/web/src/components/ui.jsx:334-378](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L334-L378)
- **Key Styles**: Padding `10px 14px`, `paddingInlineEnd: 36px`, Border Radius `var(--radius-md)` (8px), `appearance: none`. Custom caret `▼` rendered at `insetInlineEnd: 14px`, color `var(--text-muted)`.

#### Searchable Select (`SearchableSelect`):
- **File Path**: [apps/web/src/components/ui.jsx:422-583](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L422-L583)
- **Features**: Fuzzy search input, multi-select checkboxes (`accentColor: var(--primary)`), adaptive top/bottom placement calculation based on viewport bounds.
- **Menu Container**: Fixed position, `zIndex: 9999`, Border Radius `var(--radius-lg)` (12px), Box Shadow `var(--shadow-xl)`, Border `1px solid var(--border-color)`.
- **Item Hover**: Background transitions to `var(--bg-surface)`. Selected items receive `var(--primary-bg)` with checkmark (`✓`).

---

### 1.4 Cards (`Card`)

- **File Path**: [apps/web/src/components/ui.jsx:5-36](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L5-L36)
- **Props**: `children`, `className`, `style`, `onClick`, `hover = false`, `variant = "default"`, `padding = "24px"`
- **Variants**:
  - `default`: Background `var(--bg-card)` (`#FFFFFF` light / `#18252B` dark)
  - `surface`: Background `var(--bg-surface)` (`#ECE9E2` light / `#223239` dark)
- **Geometry**:
  - Border: `1px solid var(--border-color)`
  - Border Radius: `var(--radius-xl)` (16px)
  - Box Shadow: `var(--shadow-sm)`
  - Padding: Default `24px` (configurable)
- **Interactions**:
  - Clickable: Sets `cursor: pointer`.
  - Hover Lift: Appends `.hover-lift` class: `transform: translateY(-4px); box-shadow: var(--shadow-lg);` with transition `0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)` ([apps/web/src/app/global.css:216](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L216)).

---

### 1.5 Data Tables

- **File Path**: [apps/web/src/app/global.css:156-192](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L156-L192) & [apps/web/src/app/global.css:334-378](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L334-L378)
- **Container**: `width: 100%; border-collapse: separate; border-spacing: 0; border-radius: var(--radius-lg); overflow: hidden; border: 1px solid var(--border-color);`
- **Table Headers (`th`)**:
  - Background: `var(--bg-surface)`
  - Text Color: `var(--text-secondary)`
  - Typography: `13px`, font-weight `600`, text-transform `uppercase`, tracking `0.05em`
  - Padding: `14px 20px`
  - Border: `border-bottom: 1px solid var(--border-color)`
- **Table Cells (`td`)**:
  - Padding: `16px 20px`
  - Typography: `14px`, text color `var(--text-main)`
  - Border: `border-bottom: 1px solid var(--border-color)`
  - Last Row: `border-bottom: none`
- **Row Hover**: `tbody tr:hover` background `var(--bg-surface)` (200ms ease).
- **Mobile Responsive Transform (<768px)**:
  - Table transforms via `.responsive-table` into stacked card items.
  - `thead` hidden (`display: none`).
  - Rows become cards: background `var(--bg-card)`, radius `var(--radius-lg)`, border `1px solid var(--border-color)`, shadow `var(--shadow-sm)`, margin-bottom `1rem`.
  - Cells display as key-value flex rows with pseudo-element label: `td::before { content: attr(data-label); font-weight: 600; font-size: 11px; text-transform: uppercase; color: var(--text-secondary); margin-inline-end: 12px; }`.

---

### 1.6 Dialogs & Modals (`Modal`)

- **File Path**: [apps/web/src/components/ui.jsx:585-717](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L585-L717)
- **Props**: `isOpen`, `onClose`, `title`, `description`, `children`, `maxWidth = "560px"`, `style`, `showClose = true`
- **Backdrop Overlay**: `position: fixed; inset: 0; z-index: 9999; background-color: rgba(0, 0, 0, 0.5); backdrop-filter: blur(4px); padding: 16px;`
- **Window Container**:
  - Width: `min(95vw, maxWidth)` (default `560px`)
  - Max Height: `90vh`
  - Background: `var(--bg-card)`
  - Border: `1px solid var(--border-color)`
  - Border Radius: `var(--radius-xl)` (16px)
  - Shadow: `var(--shadow-xl)`
  - Animation: `.fade-in` + `.slide-up` (0.5s cubic-bezier(0.16, 1, 0.3, 1))
- **Header Section**: Padding `20px 24px`, border-bottom `1px solid var(--border-color)`, title font `'Outfit', 'Inter', sans-serif`, 18px bold, close button `&times;` (22px).
- **Body Section**: Padding `24px`, `overflow-y: auto`.
- **Keyboard & Accessibility**: Listens for `Escape` key to close; locks `document.body.style.overflow = "hidden"` while mounted.
- **Mobile Bottom Sheet (<768px)**:
  - Modals with `.mobile-bottom-sheet` align to screen bottom (`align-items: flex-end`).
  - Border radius adjusts to top-only: `var(--radius-xl) var(--radius-xl) 0 0`.
  - Padded with `env(safe-area-inset-bottom, 20px)`.

---

### 1.7 Sidebar & Navigation

- **File Path**: [apps/web/src/components/Sidebar.jsx:1-383](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/Sidebar.jsx#L1-L383)
- **Geometry**:
  - Desktop Expanded: Width `212px`
  - Desktop / Tablet Collapsed: Width `56px`
  - Mobile Drawer: Width `280px` or full drawer overlay (`z-50`)
- **Background**: Deep Ink Dark (`#141F23`)
- **Branding Header**:
  - Expanded: `<img src="/dreamdental-wordmark-dark.svg" />` (height `25px`, maxWidth `144px`).
  - Collapsed: `<img src="/dreamdental-symbol-sparkle.png" />` (width `28px`, height `28px`).
- **Section Headers**: Font size `10px`, weight `700`, uppercase, tracking `0.1em`, color `rgba(248, 250, 252, 0.3)`.
- **Nav Link Item**:
  - Padding: Expanded `9px 12px`, Collapsed `9px 0`
  - Border Radius: `var(--radius-md)` (8px)
  - Font Size: `14px`, weight `500` (active `600`)
  - Text Color: Default `rgba(246, 244, 239, 0.70)`, Hover `rgba(248, 250, 252, 0.90)`, Active `#FFFFFF`
  - Active Background: `rgba(47, 111, 106, 0.28)`
  - Active Indicator Bar: `width: 3px; position: absolute; insetInlineStart: 0; top: 5px; bottom: 5px; background-color: var(--primary);`
  - Icon: Lucide icon `16px x 16px` (`h-4 w-4`).

---

### 1.8 Tabs

#### Pill Tabs ([financial/page.jsx:650](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/financial/page.jsx#L650), [treatment-plans/page.jsx:570](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/treatment-plans/page.jsx#L570)):
- Padding: `7px 14px`
- Border Radius: `var(--radius-md)` (8px)
- Active: Background `var(--primary)`, Text `#FFFFFF`, font-weight `600`.
- Inactive: Background `var(--bg-surface)`, Text `var(--text-secondary)`, Border `1px solid var(--border-color)`.

#### Profile Underline Tabs ([patients/[id]/page.jsx:31](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/patients/%5Bid%5D/page.jsx#L31)):
- Active: Border-bottom `2px solid var(--primary)`, text `var(--primary)`, font-weight `600`.
- Inactive: Border-bottom `2px solid transparent`, text `var(--text-muted)`.

---

### 1.9 Tooltips

- Handled via native browser `title` attributes on icon actions, buttons, and navigation nodes.
- Collapsed sidebar item icon hover displays `title={t(item.label)}` ([apps/web/src/components/Sidebar.jsx:232](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/Sidebar.jsx#L232)).
- Theme toggle displays `title={t("Toggle theme")}` ([apps/web/src/components/AppLayout.jsx:312](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/AppLayout.jsx#L312)).

---

### 1.10 Notifications & Toasts

- **Toast Library**: `sonner` (`v2.0.3` in [apps/web/package.json:40](file:///c:/Users/seifs/Downloads/anything/apps/web/package.json#L40))
- **Usage**: Dispatched as `toast.success("...")`, `toast.error("...")`, or `toast.info("...")`.
- **Global Toast Viewport**: Mounted in `root.tsx` or `AppLayout.jsx`.
- **Global Update Banner**: Custom floating banner [GlobalUpdateNotification.jsx](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/GlobalUpdateNotification.jsx) positioned fixed at bottom with border radius `var(--radius-lg)` (12px) and shadow `var(--shadow-xl)`.

---

### 1.11 Calendar & Appointment Cards

- **File Path**: [apps/web/src/app/appointments/page.jsx:1050-1200](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/appointments/page.jsx#L1050-L1200)
- **Container**: Card element with `var(--bg-card)` background, `1px solid var(--border-color)` border, `var(--radius-md)` radius.
- **Clinical Border Accent**: `borderInlineStart: 4px solid ${STATUS_COLORS[appt.status]}`.
- **Elevation**: `boxShadow: var(--shadow-sm)`, transitions to `var(--shadow-md)` on hover.
- **Lab Order Badge**: Small pill attached to card (`bg: #EEF2FF`, `border: 1px solid #C7D2FE`, `color: #4338CA` when ready).

---

### 1.12 Empty States (`EmptyState`)

- **File Path**: [apps/web/src/components/ui.jsx:396-420](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L396-L420)
- **Props**: `icon`, `title`, `description`, `action`
- **Container**:
  - Border: `1px dashed var(--input-border)`
  - Border Radius: `var(--radius-xl)` (16px)
  - Background: `var(--bg-card)`
  - Padding: `64px 24px`
  - Text Align: `center`
  - Box Shadow: `var(--shadow-sm)`
- **Icon Slot**: Defaults to Lucide `<FolderOpen size={48} strokeWidth={1.5} />`, color `var(--text-muted)`.
- **Title**: Font size `18px`, weight `600`, color `var(--text-main)`, font-family `'Outfit', 'Inter', sans-serif`.
- **Description**: Font size `14px`, color `var(--text-muted)`, maxWidth `420px`, line-height `1.5`.

---

### 1.13 Loading States

#### Skeleton Shimmer (`Skeleton`):
- **File Path**: [apps/web/src/components/ui.jsx:380-394](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/ui.jsx#L380-L394)
- **CSS Definition**: [apps/web/src/app/global.css:237-248](file:///c:/Users/seifs/Downloads/anything/apps/web/src/app/global.css#L237-L248)
- **Style**:
  - Background: `linear-gradient(90deg, var(--bg-surface), var(--border-color), var(--bg-surface))`
  - Background Size: `200% 100%` (or `220% 100%`)
  - Animation: `shimmer 1.5s cubic-bezier(0.4, 0, 0.2, 1) infinite`
  - Border Radius: `var(--radius-md)` (8px)

#### Application Boot Screen:
- **File Path**: [apps/web/src/components/AppLayout.jsx:196-209](file:///c:/Users/seifs/Downloads/anything/apps/web/src/components/AppLayout.jsx#L196-L209)
- **Style**: Centered full viewport (`100vh`), background `var(--bg-app)`.
- **Spinner**: Rotating sparkle molar logo:
  ```jsx
  <div className="animate-spin">
    <img src="/dreamdental-symbol-sparkle.png" alt="Dream Dental" style={{ width: 44, height: 44, objectFit: "contain" }} />
  </div>
  ```
- **Text**: Font `14px`, weight `500`, color `var(--text-muted)`: `"Loading Dream Dental..."` / `"جار تحميل Dream Dental..."`.
