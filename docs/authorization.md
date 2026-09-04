# Authorization & Role-Based Access Control (RBAC)

This document provides the complete specification of the Role-Based Access Control (RBAC) system in Dream Dental, detailing default roles, granular permissions, the authorization matrix, and enforcement mechanisms.

---

## 1. RBAC Architecture & Design

Dream Dental enforces authorization at two independent layers:
1. **Server-Side Enforcement (Authoritative)**: Evaluated in API route handlers via `requirePermission(user, permission)` in `apps/web/src/app/api/utils/auth-helper.js`. All unauthorized API access is rejected with HTTP 403 Forbidden.
2. **Frontend UI Gating (Cosmetic & Navigation)**: Evaluated in navigation components (`Sidebar.jsx`, `AppLayout.jsx`) via `hasPermission(user, permission)` to conditionally hide navigation links, buttons, and views.

> [!IMPORTANT]
> **Administrator Superuser Bypass**:  
> If a user has `role_name === 'Administrator'`, all permission checks (`requirePermission` and `hasPermission`) immediately grant access unconditionally without inspecting the `dental_role_permissions` table.

---

## 2. Default Roles

Dream Dental seeds 5 standard clinic roles:

| Role Name | Description | Custom Role? | Key Responsibilities |
|---|---|---|---|
| **Administrator** | Full access to all clinic features, user management, and system configs | `false` | System settings, staff accounts, database management, full audit access |
| **Dentist** | Clinical access for dentists | `false` | Patient charting, treatment planning, procedures, X-rays, lab orders |
| **Dental Assistant** | Clinical support access for assistants | `false` | Assisting, charting, uploading X-rays, viewing appointments and inventory |
| **Receptionist** | Front desk and scheduling access | `false` | Patient registration, scheduling, invoicing, payment collection |
| **Office Manager** | Operational access without clinical chart editing | `false` | Billing, inventory management, reports, lab orders, clinic settings |

---

## 3. Permission Matrix (23 Granular Permissions)

The following table reflects the exact seed permissions and assignments in `apps/web/db/schema.sql`:

| Permission Key | Permission Name | Category | Administrator | Dentist | Dental Assistant | Receptionist | Office Manager |
|---|---|---|:---:|:---:|:---:|:---:|:---:|
| `view_patients` | View patients | Patients | ✅ | ✅ | ✅ | ✅ | ✅ |
| `edit_patients` | Edit patients | Patients | ✅ | ✅ | ✅ | ✅ | ✅ |
| `delete_patients` | Delete patients | Patients | ✅ | ❌ | ❌ | ❌ | ❌ |
| `view_appointments` | View appointments | Appointments | ✅ | ✅ | ✅ | ✅ | ✅ |
| `edit_appointments` | Edit appointments | Appointments | ✅ | ✅ | ✅ | ✅ | ✅ |
| `delete_appointments` | Delete appointments | Appointments | ✅ | ❌ | ❌ | ❌ | ❌ |
| `dental_charting` | Dental charting | Clinical | ✅ | ✅ | ✅ | ❌ | ❌ |
| `view_treatment_plans`| View treatment plans | Clinical | ✅ | ✅ | ✅ | ❌ | ❌ |
| `edit_treatment_plans`| Edit treatment plans | Clinical | ✅ | ✅ | ❌ | ❌ | ❌ |
| `view_procedures` | View procedures | Clinical | ✅ | ✅ | ✅ | ❌ | ❌ |
| `edit_procedures` | Edit procedures | Clinical | ✅ | ✅ | ❌ | ❌ | ❌ |
| `xray_viewer` | View X-rays | Imaging & X-Rays | ✅ | ✅ | ✅ | ❌ | ✅ |
| `edit_xrays` | Upload & Manage X-rays | Imaging & X-Rays | ✅ | ✅ | ✅ | ❌ | ❌ |
| `view_labs` | View Lab Orders | Lab Orders | ✅ | ✅ | ✅ | ✅ | ✅ |
| `edit_labs` | Manage Lab Orders | Lab Orders | ✅ | ✅ | ✅ | ❌ | ✅ |
| `view_inventory` | View inventory | Inventory | ✅ | ✅ | ✅ | ✅ | ✅ |
| `edit_inventory` | Edit inventory | Inventory | ✅ | ❌ | ❌ | ❌ | ✅ |
| `view_financial` | View financial | Financial | ✅ | ❌ | ❌ | ✅ | ✅ |
| `edit_financial` | Edit financial | Financial | ✅ | ❌ | ❌ | ✅ | ✅ |
| `view_reports` | View reports | Reports | ✅ | ✅ | ❌ | ❌ | ✅ |
| `view_audit_logs` | View audit logs | Administration | ✅ | ❌ | ❌ | ❌ | ❌ |
| `settings_access` | Clinic settings | Administration | ✅ | ❌ | ❌ | ❌ | ✅ |
| `user_management` | User management | Administration | ✅ | ❌ | ❌ | ❌ | ❌ |

---

## 4. Enforcement Implementation

### Server-Side Check (`requirePermission`)
```javascript
export function requirePermission(user, permission) {
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (user.role_name === "Administrator") return null; // Bypass

  const allowedList = Array.isArray(permission) ? permission : [permission];
  const userPerms = user.permissions || [];
  const hasAccess = allowedList.some((p) => userPerms.includes(p));

  if (!hasAccess) {
    return Response.json(
      { error: "Forbidden: insufficient permissions" },
      { status: 403 }
    );
  }
  return null;
}
```

### Route Protection Pattern
In route handlers (`apps/web/src/app/api/**/route.js`):
```javascript
export async function POST(request) {
  const user = await getAuthUser(request);
  const denied = requirePermission(user, "edit_financial");
  if (denied) return denied; // Returns HTTP 401 or 403 immediately

  // Proceed with business logic...
}
```

### Multi-Permission Checks (OR Semantics)
Endpoints supporting multiple clinical roles (e.g. X-ray viewing) pass an array of permission keys:
```javascript
const denied = requirePermission(user, ["xray_viewer", "view_patients"]);
if (denied) return denied;
```
Access is granted if the user possesses **at least one** of the specified permissions.
