"use client";
import { CircleDollarSign } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui";
import { useLanguage } from "@/utils/useLanguage";

export default function UsersPage() {
  const { t, isRTL } = useLanguage();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [rolePerms, setRolePerms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("users");
  const [showUserForm, setShowUserForm] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [showRoleForm, setShowRoleForm] = useState(false);
  const [editRole, setEditRole] = useState(null);
  const [showPermForm, setShowPermForm] = useState(false);
  const [editPermUser, setEditPermUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [userForm, setUserForm] = useState({
    email: "",
    password: "",
    first_name: "",
    last_name: "",
    role_id: "",
    phone: "",
  });
  const [roleForm, setRoleForm] = useState({
    name: "",
    description: "",
    permissions: [],
  });
  const [permForm, setPermForm] = useState({
    permissions: [],
  });

  // Commissions State
  const [activeDoctor, setActiveDoctor] = useState(null);
  const [procedures, setProcedures] = useState([]);
  const [doctorCommissions, setDoctorCommissions] = useState([]);
  const [commissionForm, setCommissionForm] = useState({ procedure_id: "", commission_rate: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const [uRes, rRes, pRes] = await Promise.all([
        fetch("/api/users", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/roles", { headers: { Authorization: `Bearer ${token}` } }),
        fetch("/api/procedures?active_only=true", { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const ud = await uRes.json();
      const rd = await rRes.json();
      const pd = await pRes.json();
      if (!uRes.ok || !rRes.ok) {
        setError(ud.error || rd.error || t("Failed to load"));
        return;
      }
      setUsers(ud.users || []);
      setRoles(rd.roles || []);
      setPermissions(rd.permissions || []);
      setRolePerms(rd.role_permissions || []);
      setProcedures(pd.templates || []);
    } catch (e) {
      setError(t("Failed to load"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = editUser ? `/api/users/${editUser.id}` : "/api/users";
      const method = editUser ? "PUT" : "POST";
      const body = editUser
        ? { ...userForm, password: userForm.password || undefined }
        : userForm;
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || t("Failed to save"));
        setSaving(false);
        return;
      }
      setShowUserForm(false);
      setEditUser(null);
      setUserForm({
        email: "",
        password: "",
        first_name: "",
        last_name: "",
        role_id: "",
        phone: "",
      });
      load();
    } catch (e) {
      setError(t("Failed to save"));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      let res;
      if (editRole) {
        res = await fetch("/api/roles", {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role_id: editRole.id,
            name: roleForm.name,
            description: roleForm.description,
            permissions: roleForm.permissions,
          }),
        });
      } else {
        res = await fetch("/api/roles", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(roleForm),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t("Failed to save role"));
        return;
      }
      setShowRoleForm(false);
      setEditRole(null);
      setRoleForm({ name: "", description: "", permissions: [] });
      load();
    } catch (e) {
      setError(t("Failed to save role"));
    } finally {
      setSaving(false);
    }
  };

  const openEditRole = (role) => {
    const perms = rolePerms
      .filter((rp) => rp.role_id === role.id)
      .map((rp) => rp.permission_id);
    setEditRole(role);
    setRoleForm({
      name: role.name,
      description: role.description || "",
      permissions: perms,
    });
    setShowRoleForm(true);
  };

  const toggleRolePerm = (permId) =>
    setRoleForm((f) => ({
      ...f,
      permissions: f.permissions.includes(permId)
        ? f.permissions.filter((p) => p !== permId)
        : [...f.permissions, permId],
    }));

  const openUserPermissions = (u) => {
    setEditPermUser(u);
    setPermForm({ permissions: (u.permission_ids || []).map(Number) });
    setShowPermForm(true);
  };

  const toggleUserPerm = (permId) =>
    setPermForm((f) => ({
      ...f,
      permissions: f.permissions.includes(permId)
        ? f.permissions.filter((p) => p !== permId)
        : [...f.permissions, permId],
    }));

  const handleSaveUserPermissions = async (e) => {
    e.preventDefault();
    if (!editPermUser) return;
    setSaving(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/users/${editPermUser.id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ permission_ids: permForm.permissions }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t("Failed to save permissions"));
        return;
      }
      setShowPermForm(false);
      setEditPermUser(null);
      setPermForm({ permissions: [] });
      load();
    } catch (e) {
      setError(t("Failed to save permissions"));
    } finally {
      setSaving(false);
    }
  };

  const permsByCategory = permissions.reduce((acc, p) => {
    if (!acc[p.category]) acc[p.category] = [];
    acc[p.category].push(p);
    return acc;
  }, {});

  const toggleUser = async (u) => {
    const token = sessionStorage.getItem("dental_token");
    await fetch(`/api/users/${u.id}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    load();
  };

  const loadCommissions = useCallback(async (doctorId) => {
    if (!doctorId) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/commissions?doctor_id=${doctorId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const d = await res.json();
        setDoctorCommissions(d.commissions || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    if (activeDoctor) loadCommissions(activeDoctor.id);
  }, [activeDoctor, loadCommissions]);

  const handleSaveCommission = async (e) => {
    e.preventDefault();
    if (!activeDoctor || !commissionForm.procedure_id) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/commissions", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ doctor_id: activeDoctor.id, procedure_id: commissionForm.procedure_id, commission_rate: commissionForm.commission_rate })
      });
      if (res.ok) {
        setCommissionForm({ procedure_id: "", commission_rate: 0 });
        loadCommissions(activeDoctor.id);
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || t("Failed to save commission rate"));
      }
    } catch (err) {
      console.error(err);
      setError(t("Failed to save commission rate"));
    }
  };

  const deleteCommission = async (id) => {
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/commissions/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        loadCommissions(activeDoctor.id);
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || t("Failed to delete commission rate"));
      }
    } catch (err) {
      console.error(err);
      setError(t("Failed to delete commission rate"));
    }
  };

  const updateBaseCommission = async (val) => {
    if (!activeDoctor) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/users/${activeDoctor.id}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ commission_rate: val })
      });
      if (res.ok) {
        setActiveDoctor({ ...activeDoctor, commission_rate: val });
        load();
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d.error || t("Failed to update base commission rate"));
      }
    } catch (err) {
      console.error(err);
      setError(t("Failed to update base commission rate"));
    }
  };

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen" style={{ fontFamily: "Inter, sans-serif" }}>
        <div
          className="mobile-flex-wrap mobile-gap-3"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: 20,
          }}
        >
          <div>
            <h1
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: "var(--text-main)",
                margin: 0,
              }}
            >
              {t("User Management")}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
              {t("Manage staff accounts and permissions")}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {tab === "roles" && (
              <Button
                variant="outline"
                onClick={() => {
                  setEditRole(null);
                  setRoleForm({ name: "", description: "", permissions: [] });
                  setShowRoleForm(true);
                }}
              >
                {t("+ New Role")}
              </Button>
            )}
            {tab === "users" && (
              <Button
                variant="primary"
                onClick={() => {
                  setEditUser(null);
                  setUserForm({
                    email: "",
                    password: "",
                    first_name: "",
                    last_name: "",
                    role_id: "",
                    phone: "",
                  });
                  setShowUserForm(true);
                }}
              >
                {t("+ New User")}
              </Button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div
          style={{
            borderBottom: "1px solid var(--border-color)",
            marginBottom: 20,
            display: "flex",
          }}
        >
          {[
            ["users", t("Users")],
            ["roles", t("Roles & Permissions")],
            ["commissions", t("Commissions")],
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => setTab(v)}
              style={{
                padding: "12px 20px",
                border: "none",
                borderBottom:
                  tab === v ? "2px solid var(--primary)" : "2px solid transparent",
                backgroundColor: "transparent",
                color: tab === v ? "var(--text-main)" : "var(--text-secondary)",
                fontSize: 14,
                fontWeight: tab === v ? 600 : 400,
                cursor: "pointer",
                marginBottom: -1,
                fontFamily: "Inter, sans-serif",
              }}
            >
              {l}
            </button>
          ))}
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "var(--danger-bg)",
              border: "1px solid var(--danger-border)",
              borderRadius: 8,
              padding: "10px 14px",
              color: "var(--danger)",
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        {/* Users Table */}
        {tab === "users" && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <table className="responsive-table w-full border-collapse text-sm">
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderBottom: "1px solid var(--border-color)",
                  }}
                >
                  {[
                    { key: "Name", label: t("Name"), align: "start" },
                    { key: "Email", label: t("Email"), align: "start" },
                    { key: "Role", label: t("Role"), align: "start" },
                    { key: "Phone", label: t("Phone"), align: "start" },
                    { key: "Last Login", label: t("Last Login"), align: "start" },
                    { key: "Status", label: t("Status"), align: "start" },
                    { key: "Actions", label: t("Actions"), align: "end" },
                  ].map((h) => (
                    <th
                      key={h.key}
                      style={{
                        padding: "11px 16px",
                        textAlign: h.align,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      {t("Loading...")}
                    </td>
                  </tr>
                ) : (
                  users.map((u, i) => (
                    <tr
                      key={u.id}
                      style={{
                        borderBottom:
                          i < users.length - 1 ? "1px solid var(--bg-subtle)" : "none",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.backgroundColor = "transparent")
                      }
                    >
                      <td data-label="Name" style={{ padding: "12px 16px" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: "50%",
                              backgroundColor: "var(--primary-bg)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 13,
                              fontWeight: 700,
                              color: "var(--primary)",
                            }}
                          >
                            {u.first_name[0]}
                            {u.last_name[0]}
                          </div>
                          <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                            {u.first_name} {u.last_name}
                          </span>
                        </div>
                      </td>
                      <td data-label="Email"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                          textAlign: "start",
                        }}
                      >
                        <bdi dir="ltr">{u.email}</bdi>
                      </td>
                      <td data-label="Role" style={{ padding: "12px 16px", textAlign: "start" }}>
                        <span
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            color: "var(--text-main)",
                            fontSize: 12,
                            fontWeight: 500,
                            padding: "3px 8px",
                            borderRadius: 999,
                            border: "1px solid var(--border-color)",
                          }}
                        >
                          {u.role_name}
                        </span>
                      </td>
                      <td data-label="Phone"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                          textAlign: "start",
                        }}
                      >
                        {u.phone ? <bdi dir="ltr">{u.phone}</bdi> : "—"}
                      </td>
                      <td data-label="Last Login"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                          textAlign: "start",
                        }}
                      >
                        <bdi dir="ltr">{u.last_login
                          ? new Date(u.last_login).toLocaleDateString("en")
                          : t("Never")}</bdi>
                      </td>
                      <td data-label="Status" style={{ padding: "12px 16px", textAlign: "start" }}>
                        <span
                          style={{
                            backgroundColor: u.is_active
                              ? "#F0FDF4"
                              : "var(--bg-app)",
                            color: u.is_active ? "#059669" : "var(--text-secondary)",
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 999,
                          }}
                        >
                          {u.is_active ? t("ACTIVE") : t("INACTIVE")}
                        </span>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "end" }}>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <button
                            onClick={() => {
                              setEditUser(u);
                              setUserForm({
                                email: u.email,
                                password: "",
                                first_name: u.first_name,
                                last_name: u.last_name,
                                role_id: u.role_id,
                                phone: u.phone || "",
                              });
                              setShowUserForm(true);
                            }}
                            style={{
                              color: "var(--primary)",
                              border: "1px solid var(--primary-border)",
                              backgroundColor: "var(--primary-bg)",
                              borderRadius: 6,
                              padding: "4px 10px",
                              fontSize: 12,
                              cursor: "pointer",
                              fontWeight: 500,
                            }}
                          >
                            {t("Edit")}
                          </button>
                          <button
                            onClick={() => openUserPermissions(u)}
                            style={{
                              color: "#7C3AED",
                              border: "1px solid #DDD6FE",
                              backgroundColor: "#F5F3FF",
                              borderRadius: 6,
                              padding: "4px 10px",
                              fontSize: 12,
                              cursor: "pointer",
                              fontWeight: 500,
                            }}
                          >
                            {t("Permissions")}
                          </button>
                          <button
                            onClick={() => toggleUser(u)}
                            style={{
                              color: u.is_active ? "var(--danger)" : "var(--success)",
                              border: `1px solid ${u.is_active ? "var(--danger-border)" : "#BBF7D0"}`,
                              backgroundColor: u.is_active
                                ? "var(--danger-bg)"
                                : "#F0FDF4",
                              borderRadius: 6,
                              padding: "4px 10px",
                              fontSize: 12,
                              cursor: "pointer",
                              fontWeight: 500,
                            }}
                          >
                            {u.is_active ? t("Disable") : t("Enable")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Roles Table */}
        {tab === "roles" && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <table className="responsive-table w-full border-collapse text-sm">
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderBottom: "1px solid var(--border-color)",
                  }}
                >
                  {[
                    { key: "Role", label: t("Role"), align: "start" },
                    { key: "Description", label: t("Description"), align: "start" },
                    { key: "Type", label: t("Type"), align: "start" },
                    { key: "Permissions Count", label: t("Permissions Count"), align: "start" },
                    { key: "Actions", label: t("Actions"), align: "end" },
                  ].map((h) => (
                    <th
                      key={h.key}
                      style={{
                        padding: "11px 16px",
                        textAlign: h.align,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {h.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {roles.map((r, i) => {
                  const count = rolePerms.filter(
                    (rp) => rp.role_id === r.id,
                  ).length;
                  return (
                    <tr
                      key={r.id}
                      style={{
                        borderBottom:
                          i < roles.length - 1 ? "1px solid var(--bg-subtle)" : "none",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.backgroundColor = "transparent")
                      }
                    >
                      <td data-label="Role"
                        style={{
                          padding: "12px 16px",
                          fontWeight: 600,
                          color: "var(--text-main)",
                        }}
                      >
                        {r.name}
                      </td>
                      <td data-label="Description"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                        }}
                      >
                        {r.description || "—"}
                      </td>
                      <td data-label="Type" style={{ padding: "12px 16px" }}>
                        <span
                          style={{
                            backgroundColor: r.is_custom
                              ? "var(--warning-bg)"
                              : "var(--primary-bg)",
                            color: r.is_custom ? "#D97706" : "var(--primary)",
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 999,
                            border: `1px solid ${r.is_custom ? "var(--warning-border)" : "var(--primary-border)"}`,
                          }}
                        >
                          {r.is_custom ? t("CUSTOM") : t("SYSTEM")}
                        </span>
                      </td>
                      <td data-label="Permissions Count"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                        }}
                      >
                        {count === permissions.length
                          ? t("All permissions")
                          : t("{count} permissions", { count })}
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "end" }}>
                        <button
                          onClick={() => openEditRole(r)}
                          style={{
                            color: "var(--primary)",
                            border: "1px solid var(--primary-border)",
                            backgroundColor: "var(--primary-bg)",
                            borderRadius: 6,
                            padding: "4px 10px",
                            fontSize: 12,
                            cursor: "pointer",
                            fontWeight: 500,
                          }}
                        >
                          {t("Edit Permissions")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Commissions Tab */}
        {tab === "commissions" && (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            <div className="w-full lg:w-72 shrink-0 bg-[var(--bg-surface)] border border-[var(--border-color)] rounded-xl p-4">
              <h3 style={{ margin: "0 0 16px 0", fontSize: 16 }}>{t("Doctors")}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {users.map(u => (
                  <div
                    key={u.id}
                    onClick={() => setActiveDoctor(u)}
                    style={{
                      padding: "10px 12px", borderRadius: 8, cursor: "pointer",
                      backgroundColor: activeDoctor?.id === u.id ? "var(--primary-bg)" : "transparent",
                      color: activeDoctor?.id === u.id ? "var(--primary)" : "var(--text-main)",
                      border: `1px solid ${activeDoctor?.id === u.id ? "var(--primary)" : "transparent"}`,
                      transition: "all 0.2s",
                      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{u.first_name} {u.last_name}</span>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>{u.role_name}</div>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="mobile-scroll-x" style={{ flex: 1, overflowX: "auto" }}>
              {activeDoctor ? (
                <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 24 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                    <h2 style={{ margin: 0, fontSize: 20 }}>
                      {t("Commission Splits for")} {activeDoctor.first_name} {activeDoctor.last_name}
                    </h2>
                  </div>

                  <div style={{ marginBottom: 24, display: "flex", alignItems: "center", gap: 12, padding: 16, backgroundColor: "var(--bg-app)", borderRadius: 8, border: "1px solid var(--border-color)", flexWrap: "wrap" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{t("Commission Mode:")}</span>
                      <select
                        value={activeDoctor.commission_mode || "none"}
                        onChange={async (e) => {
                          const val = e.target.value;
                          const token = sessionStorage.getItem("dental_token");
                          const res = await fetch(`/api/users/${activeDoctor.id}`, {
                            method: "PUT",
                            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                            body: JSON.stringify({ commission_mode: val })
                          });
                          if (res.ok) {
                            setActiveDoctor({ ...activeDoctor, commission_mode: val });
                            load();
                          }
                        }}
                        style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)" }}
                      >
                        <option value="none">{t("None (No Commission)")}</option>
                        <option value="flat_rate">{t("Flat Percentage on Total")}</option>
                      </select>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, opacity: activeDoctor.commission_mode === "none" ? 0.5 : 1 }}>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{t("Default Commission Rate (%):")}</span>
                      <input 
                        type="number" 
                        value={activeDoctor.commission_rate || 0}
                        onChange={(e) => setActiveDoctor({ ...activeDoctor, commission_rate: parseFloat(e.target.value) || 0 })}
                        onBlur={() => updateBaseCommission(activeDoctor.commission_rate)}
                        style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", width: 100 }}
                        disabled={activeDoctor.commission_mode === "none"}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ padding: 60, textAlign: "center", border: "1px dashed var(--border-color)", borderRadius: 12, color: "var(--text-muted)" }}>
                  <div style={{ fontSize: 32, marginBottom: 16 }}><CircleDollarSign className="h-5 w-5 inline-block" /></div>
                  {t("Select a doctor from the sidebar to manage their commission splits.")}
                </div>
              )}
            </div>
          </div>
        )}

        {/* User Modal */}
        {showUserForm && (
          <div className="mobile-bottom-sheet"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 100,
              padding: 20,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderRadius: 12,
                width: "100%",
                maxWidth: 480,
                maxHeight: "90vh",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  padding: "20px 24px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <h2
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    margin: 0,
                  }}
                >
                  {editUser ? t("Edit User") : t("New User")}
                </h2>
                <button
                  onClick={() => {
                    setShowUserForm(false);
                    setEditUser(null);
                  }}
                  style={{
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    fontSize: 20,
                    color: "var(--text-muted)",
                  }}
                >
                  ×
                </button>
              </div>
              <form onSubmit={handleSaveUser} style={{ padding: 24 }}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label style={lbl}>{t("First Name")} *</label>
                    <input
                      value={userForm.first_name}
                      onChange={(e) =>
                        setUserForm((f) => ({
                          ...f,
                          first_name: e.target.value,
                        }))
                      }
                      required
                      style={inp}
                    />
                  </div>
                  <div>
                    <label style={lbl}>{t("Last Name")} *</label>
                    <input
                      value={userForm.last_name}
                      onChange={(e) =>
                        setUserForm((f) => ({
                          ...f,
                          last_name: e.target.value,
                        }))
                      }
                      required
                      style={inp}
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={lbl}>{t("Email")} *</label>
                    <input
                      type="email"
                      value={userForm.email}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, email: e.target.value }))
                      }
                      required
                      style={inp}
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={lbl}>
                      {editUser
                        ? t("New Password (leave blank to keep)")
                        : t("Password *")}
                    </label>
                    <input
                      type="password"
                      value={userForm.password}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, password: e.target.value }))
                      }
                      required={!editUser}
                      minLength={8}
                      style={inp}
                      placeholder={
                        editUser
                          ? t("Leave blank to keep current")
                          : t("Min. 8 characters")
                      }
                    />
                  </div>
                  <div>
                    <label style={lbl}>{t("Role")} *</label>
                    <select
                      value={userForm.role_id}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, role_id: e.target.value }))
                      }
                      required
                      style={inp}
                    >
                      <option value="">{t("Select role")}</option>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={lbl}>{t("Phone")}</label>
                    <input
                      value={userForm.phone}
                      onChange={(e) =>
                        setUserForm((f) => ({ ...f, phone: e.target.value }))
                      }
                      style={inp}
                      placeholder="+966 50 000 0000"
                    />
                  </div>
                </div>
                {error && (
                  <div
                    style={{
                      backgroundColor: "var(--danger-bg)",
                      border: "1px solid var(--danger-border)",
                      borderRadius: 8,
                      padding: "8px 12px",
                      color: "var(--danger)",
                      fontSize: 13,
                      marginTop: 12,
                    }}
                  >
                    {error}
                  </div>
                )}
                <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUserForm(false);
                      setEditUser(null);
                    }}
                    style={{
                      flex: 1,
                      padding: "10px",
                      border: "1px solid var(--border-color)",
                      borderRadius: 8,
                      fontSize: 14,
                      cursor: "pointer",
                      color: "var(--text-main)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      flex: 2,
                      padding: "10px",
                      backgroundColor: "var(--primary)",
                      color: "var(--bg-surface)",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {saving
                      ? t("Saving...")
                      : editUser
                        ? t("Update User")
                        : t("Create User")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Role Permissions Modal */}
        {showRoleForm && (
          <div className="mobile-bottom-sheet"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 100,
              padding: 20,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderRadius: 12,
                width: "100%",
                maxWidth: 600,
                maxHeight: "90vh",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  padding: "20px 24px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  position: "sticky",
                  top: 0,
                  backgroundColor: "var(--bg-surface)",
                  zIndex: 10,
                }}
              >
                <h2
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    margin: 0,
                  }}
                >
                  {editRole ? `${t("Edit")}: ${editRole.name}` : t("New Custom Role")}
                </h2>
                <button
                  onClick={() => {
                    setShowRoleForm(false);
                    setEditRole(null);
                  }}
                  style={{
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    fontSize: 20,
                    color: "var(--text-muted)",
                  }}
                >
                  ×
                </button>
              </div>
              <form onSubmit={handleSaveRole} style={{ padding: 24 }}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                  <div>
                    <label style={lbl}>{t("Role Name")} *</label>
                    <input
                      value={roleForm.name}
                      onChange={(e) =>
                        setRoleForm((f) => ({ ...f, name: e.target.value }))
                      }
                      required
                      style={inp}
                      placeholder={t("e.g. Dental Assistant")}
                    />
                  </div>
                  <div>
                    <label style={lbl}>{t("Description")}</label>
                    <input
                      value={roleForm.description}
                      onChange={(e) =>
                        setRoleForm((f) => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                      style={inp}
                      placeholder={t("Role description")}
                    />
                  </div>
                </div>

                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    marginBottom: 12,
                  }}
                >
                  {t("Permissions")}
                </div>
                {Object.entries(permsByCategory).map(([cat, perms]) => (
                  <div key={cat} style={{ marginBottom: 20 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        marginBottom: 8,
                        paddingBottom: 6,
                        borderBottom: "1px solid var(--bg-subtle)",
                      }}
                    >
                      {cat}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {perms.map((p) => (
                        <label
                          key={p.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            cursor: "pointer",
                            padding: "6px 10px",
                            borderRadius: 8,
                            border: "1px solid",
                            borderColor: roleForm.permissions.includes(p.id)
                              ? "var(--primary-border)"
                              : "var(--border-color)",
                            backgroundColor: roleForm.permissions.includes(p.id)
                              ? "var(--primary-bg)"
                              : "var(--bg-surface)",
                            transition: "all 100ms",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={roleForm.permissions.includes(p.id)}
                            onChange={() => toggleRolePerm(p.id)}
                            style={{ accentColor: "var(--primary)" }}
                          />
                          <div>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: roleForm.permissions.includes(p.id)
                                  ? "var(--primary)"
                                  : "var(--text-main)",
                              }}
                            >
                              {p.name}
                            </div>
                            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                              {p.description || p.key}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRoleForm(false);
                      setEditRole(null);
                    }}
                    style={{
                      flex: 1,
                      padding: "10px",
                      border: "1px solid var(--border-color)",
                      borderRadius: 8,
                      fontSize: 14,
                      cursor: "pointer",
                      color: "var(--text-main)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      flex: 2,
                      padding: "10px",
                      backgroundColor: "var(--primary)",
                      color: "var(--bg-surface)",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {saving ? t("Saving...") : t("Save Permissions")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* User Permissions Modal */}
        {showPermForm && editPermUser && (
          <div className="mobile-bottom-sheet"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 100,
              padding: 20,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderRadius: 12,
                width: "100%",
                maxWidth: 680,
                maxHeight: "90vh",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  padding: "20px 24px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  position: "sticky",
                  top: 0,
                  backgroundColor: "var(--bg-surface)",
                  zIndex: 10,
                }}
              >
                <div>
                  <h2
                    style={{
                      fontSize: 18,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      margin: 0,
                    }}
                  >
                    {t("Permissions")}: {editPermUser.first_name}{" "}
                    {editPermUser.last_name}
                  </h2>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                    {t("Saving creates a custom role for this user.")}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowPermForm(false);
                    setEditPermUser(null);
                    setPermForm({ permissions: [] });
                  }}
                  style={{
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    fontSize: 20,
                    color: "var(--text-muted)",
                  }}
                >
                  x
                </button>
              </div>
              <form onSubmit={handleSaveUserPermissions} style={{ padding: 24 }}>
                {Object.entries(permsByCategory).map(([cat, perms]) => (
                  <div key={cat} style={{ marginBottom: 20 }}>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        marginBottom: 8,
                        paddingBottom: 6,
                        borderBottom: "1px solid var(--bg-subtle)",
                      }}
                    >
                      {cat}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {perms.map((p) => (
                        <label
                          key={p.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            cursor: "pointer",
                            padding: "6px 10px",
                            borderRadius: 8,
                            border: "1px solid",
                            borderColor: permForm.permissions.includes(p.id)
                              ? "#7C3AED"
                              : "var(--border-color)",
                            backgroundColor: permForm.permissions.includes(p.id)
                              ? "#7C3AED"
                              : "var(--bg-surface)",
                            transition: "all 100ms",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={permForm.permissions.includes(p.id)}
                            onChange={() => toggleUserPerm(p.id)}
                            style={{ accentColor: "#7C3AED" }}
                          />
                          <div>
                            <div
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: permForm.permissions.includes(p.id)
                                  ? "#fff"
                                  : "var(--text-main)",
                              }}
                            >
                              {p.name}
                            </div>
                            <div style={{ fontSize: 10, color: permForm.permissions.includes(p.id) ? "rgba(255,255,255,0.75)" : "var(--text-muted)" }}>
                              {p.description || p.key}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPermForm(false);
                      setEditPermUser(null);
                      setPermForm({ permissions: [] });
                    }}
                    style={{
                      flex: 1,
                      padding: "10px",
                      border: "1px solid var(--border-color)",
                      borderRadius: 8,
                      fontSize: 14,
                      cursor: "pointer",
                      color: "var(--text-main)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      flex: 2,
                      padding: "10px",
                      backgroundColor: "#7C3AED",
                      color: "var(--bg-surface)",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {saving ? t("Saving...") : t("Save User Permissions")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
const lbl = {
  display: "block",
  fontSize: 13,
  fontWeight: 500,
  color: "var(--text-main)",
  marginBottom: 6,
};
const inp = {
  width: "100%",
  padding: "9px 12px",
  border: "1px solid var(--border-color)",
  borderRadius: 8,
  fontSize: 14,
  color: "var(--text-main)",
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "Inter, sans-serif",
  backgroundColor: "var(--bg-surface)",
};
