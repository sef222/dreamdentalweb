# Frontend Component Inventory

This document provides a comprehensive catalog of the reusable React components in Dream Dental (`apps/web/src/components/`).

---

## 1. Universal UI Primitives (`apps/web/src/components/ui.jsx`)

### 1. `Card`
- **Purpose**: Base container for grouping content with hover-lift elevation.
- **Props**: `children`, `className`, `style`, `onClick`.
- **Styling**: `border: 1px solid var(--border-color)`, `borderRadius: var(--radius-xl)`, `backgroundColor: var(--bg-card)`.
- **Interaction**: Adds `.hover-lift` class (`translateY(-4px)` on hover).

---

### 2. `Button`
- **Purpose**: Interactive button with variant themes, loading spinner, and icon support.
- **Props**:
  - `variant`: `'primary'` | `'secondary'` | `'danger'` | `'ghost'` (default `'primary'`)
  - `loading`: Boolean (shows animated SVG spinner and disables interaction)
  - `disabled`: Boolean
  - `fullWidth`: Boolean
  - `onClick`, `type`, `children`, `style`, `className`
- **Active State**: Micro-animation scaling to `0.97` on click.

---

### 3. `Badge`
- **Purpose**: Status pill displaying color-coded state indicators.
- **Props**: `status` (`'active'`, `'completed'`, `'pending'`, `'overdue'`, `'cancelled'`, `'default'`), `children`, `style`.
- **Appearance**: Pill shape (`borderRadius: 9999px`) with a solid 6px circular dot indicator.

---

### 4. `Input`
- **Purpose**: Controlled text input with floating label, validation error feedback, and RTL alignment.
- **Props**: `label`, `error`, `hint`, `required`, `isRTL`, `style`, standard HTML input props.
- **Focus Ring**: `boxShadow: 0 0 0 3px rgba(59,130,246,0.15)` with `var(--primary)` outline.

---

### 5. `Select`
- **Purpose**: Native stylized select element with custom arrow indicators and RTL support.
- **Props**: `label`, `error`, `hint`, `required`, `options: Array<{ value, label }>`, `isRTL`, standard select props.

---

### 6. `SearchableSelect`
- **Purpose**: Searchable, portal-free dropdown with fuzzy filtering and multi-select checkbox support.
- **Props**:
  - `options: Array<{ value, label }>`
  - `value`: String or Array of strings
  - `onChange`: Callback returning selected value(s)
  - `isMulti`: Boolean
  - `placeholder`, `label`, `error`, `required`, `hint`
- **Adaptive Positioning**: Measures screen space above and below trigger to open upward or downward automatically.

---

### 7. `Skeleton` & `EmptyState`
- **`Skeleton`**: Shimmer gradient placeholder (`width`, `height`, `borderRadius`) during asynchronous queries.
- **`EmptyState`**: Dashed-border card showing an empty folder icon, title, description, and action button.

---

## 2. Clinical & Domain Components

### 8. `ToothMap.jsx`
- **Purpose**: Interactive SVG dental arch for adult and pediatric dental charting.
- **Props**:
  - `entries: Array<ChartEntry>`
  - `onSelectTooth: (toothNumber) => void`
  - `isPediatric: Boolean`
  - `selectedTooth: String`
- **Notation**: Renders FDI teeth 11–48 (adult) and 51–85 (pediatric).

---

### 9. `AttendanceToggle.jsx`
- **Purpose**: Quick-action header button allowing staff to clock in and out with a single click.
- **Behavior**: Fetches `/api/attendance/status` on mount and dispatches `POST /api/attendance/clock-in` or `clock-out`.

---

### 10. `MedicalDeclarationPrint.jsx`
- **Purpose**: Printable dual-language (Arabic/English) patient medical declaration and consent form.
- **Features**: Patient signatures, allergy checkboxes, emergency contacts, and formal clinical header.

---

### 11. `OfflineSyncIndicator.jsx`
- **Purpose**: Floating badge appearing when mutations are queued offline, showing pending count and manual sync button.

---

### 12. `ConnectDevicesModal.jsx`
- **Purpose**: Displays QR code and direct URLs (`http://<LAN-IP>:4000` and `http://dreamdental.local`) for mobile device pairing.

---

### 13. `LicenseActivationModal.jsx` & `LicenseLockModal.jsx`
- **`LicenseActivationModal`**: Mandatory modal blocking UI until a valid license code is activated.
- **`LicenseLockModal`**: Security overlay displayed when the server has been offline for > 7 days without license re-verification.
