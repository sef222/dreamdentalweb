# Responsive Design & Mobile Specifications

This document outlines the responsive breakpoints, multi-device layout adaptations, and mobile touch interactions across Dream Dental.

---

## 1. Breakpoint System

Dream Dental utilizes standard Tailwind CSS responsive breakpoints tailored for clinic hardware:

| Breakpoint | Minimum Width | Target Devices | Layout Behavior |
|---|---|---|---|
| **`xs` / Mobile** | `< 640px` | iPhone, Android phones | Sidebar hidden; `TopAppBar` active; card-stack tables; single-column forms |
| **`sm` / Large Mobile** | `640px` | Large smartphones, small phablets | 2-column metric cards; condensed modal dialogs |
| **`md` / Tablet Portrait** | `768px` | iPad, Galaxy Tab (Portrait) | Sidebar transitions to off-canvas slide-out drawer; tables retain horizontal scroll or card stacks |
| **`lg` / Tablet Landscape**| `1024px` | iPad Pro, Surface Pro, Small Laptops | Persistent left sidebar (240px width); multi-column grids |
| **`xl` / Desktop** | `1280px` | Standard operatory PC monitors | Full split views (e.g. Procedure templates + Bundles side-by-side) |
| **`2xl` / High-Res** | `1536px` | Large clinic reception displays | Maximum content container width with centered margins |

---

## 2. Multi-Device Layout Adaptations

```mermaid
graph TD
    subgraph Viewport_Desktop [">= 1024px Desktop & Laptop"]
        SidebarDesktop["Persistent Fixed Sidebar (240px)"]
        MainDesktop["Expanded Main Canvas with Multi-Column Grids"]
        HeaderDesktop["Full Header with Search, Shortcuts & Attendance Toggle"]
    end

    subgraph Viewport_Mobile ["< 768px Tablet & Mobile"]
        TopAppBarMobile["Sticky TopAppBar (48px) with Hamburger Menu & Quick QR"]
        DrawerMobile["Off-Canvas Slide-out Drawer (Backdrop Overlay)"]
        StackedCards["Data Tables Transform into Card Stacks (.responsive-table)"]
    end
```

---

## 3. Responsive Data Tables (`.responsive-table`)

To maintain high usability on small screens without horizontal clipping or awkward scrolling, data tables implement the `.responsive-table` CSS transformation in `global.css`:

```css
@media (max-width: 768px) {
  .responsive-table thead {
    display: none; /* Hide header row on mobile */
  }
  
  .responsive-table tr {
    display: block;
    margin-bottom: 12px;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: var(--radius-lg);
    padding: 12px;
  }
  
  .responsive-table td {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 0;
    border-bottom: 1px dashed var(--border-color);
  }
  
  .responsive-table td:last-child {
    border-bottom: none;
  }
  
  .responsive-table td::before {
    content: attr(data-label);
    font-weight: 600;
    color: var(--text-muted);
    font-size: 12px;
  }
}
```

---

## 4. Mobile & Touch Interactions

1. **Touch Targets**: All interactive buttons, icon triggers, and dropdown items maintain a minimum tap target size of **`44px × 44px`** for reliable touch operation on dental operatory tablets.
2. **Interactive Dental Chart on Touch**: The `ToothMap` component supports pinch-to-zoom and touch tap selection with instant visual feedback and enlarged selection rings.
3. **Floating Quick Actions**: On mobile viewports, high-frequency actions (e.g. "+ Add Patient", "+ Schedule") float at the bottom right corner with safe area inset margins.
4. **QR Code LAN Pairing**: Users can pair mobile devices instantly without typing IP addresses by scanning the QR code generated in `ConnectDevicesModal.jsx`.
