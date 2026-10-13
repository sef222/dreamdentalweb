"use client";
import { TestTube, Building2, CircleUser, UserCog, Calendar, Lock, Pencil, Trash2, X, CheckCircle2 } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/AppLayout";
import { Button, Input, Select, Badge, Card } from "@/components/ui";
import { useLanguage } from "@/utils/useLanguage";
import { cachedFetch, cacheDelete } from "@/utils/cache";
import { useCurrency } from "@/utils/currency";
import { toast } from "sonner";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent to Lab" },
  { value: "received", label: "Received at Clinic (Ready)" },
  { value: "delivered", label: "Delivered & Completed" },
];

const STATUS_BADGE_MAP = {
  draft: "default",
  sent: "pending",
  received: "active",
  delivered: "completed",
};

export default function LabsPage() {
  const { t, isRTL } = useLanguage();
  const { format, currency } = useCurrency();
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [filterStatus, setFilterStatus] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [saving, setSaving] = useState(false);

  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    doctor_id: "",
    lab_name: "",
    item_name: "",
    status: "sent",
    patient_fee: "",
    cost: "",
    notes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      let url = "/api/labs?";
      if (filterStatus !== "all") url += `status=${filterStatus}&`;

      const d = await cachedFetch(url, 15 * 1000);
      setOrders(d.orders || []);
      setStats(d.stats || null);
    } catch (e) {
      console.error(e);
      setError("Failed to load lab orders");
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    // Load doctors list
    cachedFetch("/api/users")
      .then((d) => setDoctors(d.users || []))
      .catch(() => {});
  }, []);

  const searchPatients = async (query) => {
    if (!query || query.length < 2) {
      setPatients([]);
      return;
    }
    try {
      const d = await cachedFetch(
        `/api/patients?search=${encodeURIComponent(query)}&limit=5`,
        30 * 1000,
      );
      setPatients(d.patients || []);
    } catch {
      setPatients([]);
    }
  };

  const handleOpenNew = () => {
    setEditingOrder(null);
    setForm({
      patient_id: "",
      doctor_id: "",
      lab_name: "",
      item_name: "",
      status: "sent",
      patient_fee: "",
      cost: "",
      notes: "",
    });
    setPatientSearch("");
    setShowModal(true);
  };

  const handleOpenEdit = (ord) => {
    setEditingOrder(ord);
    setForm({
      patient_id: ord.patient_id,
      doctor_id: ord.doctor_id || "",
      lab_name: ord.lab_name || "",
      item_name: ord.item_name || "",
      status: ord.status || "sent",
      patient_fee: ord.patient_fee ?? "",
      cost: ord.cost ?? "",
      notes: ord.notes || "",
    });
    setPatientSearch(`${ord.patient_name || ""} (${ord.file_number || ""})`);
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.patient_id || !form.lab_name || !form.item_name) {
      setError("Please fill in patient, lab name, and item name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = editingOrder ? `/api/labs/${editingOrder.id}` : "/api/labs";
      const method = editingOrder ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save lab order");

      setShowModal(false);
      cacheDelete("/api/labs");
      cacheDelete("/api/treatment-plans");
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (orderId, newStatus) => {
    const previousOrders = [...orders];

    // Optimistically update UI state
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );

    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/labs/${orderId}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update status");
      }
      cacheDelete("/api/labs");
      cacheDelete("/api/treatment-plans");
      loadData();
    } catch (e) {
      console.error(e);
      setOrders(previousOrders);
      toast.error(`Failed to update status: ${e.message}`);
    }
  };

  const handleDelete = async (orderId) => {
    if (!window.confirm("Are you sure you want to delete this lab order?")) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/labs/${orderId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        cacheDelete("/api/labs");
      cacheDelete("/api/treatment-plans");
        loadData();
      } else {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || t("Failed to delete lab order"));
      }
    } catch (e) {
      console.error(e);
      toast.error(t("Failed to delete lab order"));
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      o.item_name?.toLowerCase().includes(q) ||
      o.lab_name?.toLowerCase().includes(q) ||
      o.patient_name?.toLowerCase().includes(q) ||
      o.file_number?.toLowerCase().includes(q)
    );
  });

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen">
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 24,
            flexWrap: "wrap",
            gap: 16,
          }}
        >
          <div>
            <h1
              style={{
                fontSize: 26,
                fontWeight: 700,
                color: "var(--text-main)",
                margin: 0,
                letterSpacing: "-0.03em",
              }}
            >
              <TestTube className="h-5 w-5 inline-block" /> {t("Lab Orders & Tracking")}
            </h1>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-secondary)",
                margin: "4px 0 0",
              }}
            >
              {t("Track external lab work, link received items to fitting appointments, and automate invoicing.")}
            </p>
          </div>
          <Button variant="primary" onClick={handleOpenNew}>
            + {t("New Lab Order")}
          </Button>
        </div>

        {/* Metric Cards */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 16,
            marginBottom: 24,
          }}
        >
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>
              {t("TOTAL LAB ORDERS")}
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-main)", marginTop: 4 }}>
              {stats?.total_count || 0}
            </div>
          </Card>

          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>
              {t("SENT TO LAB")}
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "var(--warning)", marginTop: 4 }}>
              {stats?.sent_count != null ? stats.sent_count : (stats?.pending_count || 0)}
            </div>
          </Card>

          <Card style={{ padding: 16, borderInlineStart: "4px solid #10B981" }}>
            <div style={{ fontSize: 12, color: "#10B981", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>
              <CheckCircle2 className="h-4 w-4" /> {t("IN CLINIC READY")}
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-main)", marginTop: 4 }}>
              {stats?.received_count || 0}
              {stats?.ready_unassigned_count > 0 && (
                <span style={{ fontSize: 12, color: "#10B981", marginInlineStart: 8, fontWeight: 600 }}>
                  ({stats.ready_unassigned_count} {t("unassigned")})
                </span>
              )}
            </div>
          </Card>

          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 600 }}>
              {t("DELIVERED & BILLED")}
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "var(--success)", marginTop: 4 }}>
              {stats?.delivered_count || 0}
            </div>
          </Card>
        </div>

        {/* Filter Bar */}
        <Card style={{ padding: 16, marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            {/* Status Tabs */}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[
                { id: "all", label: "All Orders" },
                { id: "sent", label: "Sent / In Progress" },
                { id: "received", label: "Received at Clinic" },
                { id: "delivered", label: "Delivered & Billed" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilterStatus(tab.id)}
                  style={{
                    padding: "6px 14px",
                    borderRadius: 8,
                    border: "none",
                    backgroundColor: filterStatus === tab.id ? "var(--primary)" : "var(--bg-app)",
                    color: filterStatus === tab.id ? "#fff" : "var(--text-main)",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t(tab.label)}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <input
              type="text"
              placeholder={t("Search by patient, lab, or item...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-main)",
                fontSize: 13,
                outline: "none",
                width: 240,
              }}
            />
          </div>
        </Card>

        {/* Orders Table */}
        <Card style={{ padding: 0, overflow: "hidden" }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>
              {t("Loading lab orders...")}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>
              {t("No lab orders found.")}
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-color)", textTransform: "uppercase", fontSize: 11, color: "var(--text-secondary)" }}>
                    <th style={{ padding: "12px 16px", textAlign: "start" }}>{t("Order # & Item")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "start" }}>{t("Lab Name")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "start" }}>{t("Patient")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "start" }}>{t("Doctor")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "start" }}>{t("Status")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "end" }}>{t("Patient Fee")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "end" }}>{t("Lab Cost")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "center" }}>{t("Appointment")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "center" }}>{t("Invoice")}</th>
                    <th style={{ padding: "12px 16px", textAlign: "end" }}>{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((ord) => {
                    const margin = (parseFloat(ord.patient_fee) || 0) - (parseFloat(ord.cost) || 0);
                    return (
                      <tr key={ord.id} style={{ borderBottom: "1px solid var(--bg-subtle)" }}>
                        <td style={{ padding: "14px 16px", fontWeight: 600, color: "var(--text-main)" }}>
                          <TestTube className="h-5 w-5 inline-block" /> {ord.item_name}
                          <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 400 }}>
                            <bdi dir="ltr">#{ord.id}</bdi> • Created {new Date(ord.created_at).toLocaleDateString()}
                          </div>
                        </td>

                        <td style={{ padding: "14px 16px", color: "var(--text-main)" }}>
                          <Building2 className="h-5 w-5 inline-block" /> {ord.lab_name}
                        </td>

                        <td style={{ padding: "14px 16px" }}>
                          <a href={`/patients/${ord.patient_id}`} style={{ fontWeight: 600, color: "var(--primary)", textDecoration: "none" }}>
                            <CircleUser className="h-5 w-5 inline-block" /> {ord.patient_name}
                          </a>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {t("File")}: <bdi dir="ltr">{ord.file_number}</bdi>
                          </div>
                        </td>

                        <td style={{ padding: "14px 16px", color: "var(--text-secondary)" }}>
                          <UserCog className="h-5 w-5 inline-block" /> {ord.doctor_name || t("Unassigned")}
                        </td>

                        <td style={{ padding: "14px 16px" }}>
                          <select
                            value={ord.status}
                            onChange={(e) => handleUpdateStatus(ord.id, e.target.value)}
                            style={{
                              fontSize: 12,
                              fontWeight: 600,
                              padding: "4px 8px",
                              borderRadius: 6,
                              border: "1px solid var(--border-color)",
                              backgroundColor: ord.status === 'received' ? "#D1FAE5" : "var(--bg-surface)",
                              color: ord.status === 'received' ? "#047857" : "var(--text-main)",
                              cursor: "pointer",
                            }}
                          >
                            {STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {t(opt.label)}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td style={{ padding: "14px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-main)" }}>
                          {format(ord.patient_fee || 0)}
                        </td>

                        <td style={{ padding: "14px 16px", textAlign: "end", color: "var(--danger)" }}>
                          {format(ord.cost || 0)}
                        </td>

                        <td style={{ padding: "14px 16px", textAlign: "center" }}>
                          {ord.appointment_id ? (
                            <span style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, backgroundColor: "var(--primary-bg)", color: "var(--primary)", fontWeight: 600 }}>
                              <Calendar className="h-5 w-5 inline-block" /> {t("Appt")} #{ord.appointment_id} ({new Date(ord.appointment_scheduled_at).toLocaleDateString()})
                            </span>
                          ) : ord.status === 'received' ? (
                            <span style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, backgroundColor: "#D1FAE5", color: "#047857", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> {t("Ready to Attach")}
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              {t("Not attached")}
                            </span>
                          )}
                        </td>

                        <td style={{ padding: "14px 16px", textAlign: "center" }}>
                          {ord.invoice_id ? (
                            <span style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, backgroundColor: "var(--success-bg)", color: "var(--success)", fontWeight: 600 }}>
                              <Lock className="h-5 w-5 inline-block" /> {ord.invoice_number || `INV-${ord.invoice_id}`}
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, backgroundColor: "var(--warning-bg)", color: "var(--warning)", fontWeight: 600 }}>
                              {t("Unbilled")}
                            </span>
                          )}
                        </td>

                        <td style={{ padding: "14px 16px", textAlign: "end" }}>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                            <button
                              onClick={() => handleOpenEdit(ord)}
                              style={{ border: "none", background: "none", cursor: "pointer", fontSize: 16 }}
                              title={t("Edit Lab Order")}
                            >
                              <Pencil className="h-5 w-5 inline-block" />
                            </button>
                            <button
                              onClick={() => handleDelete(ord.id)}
                              style={{ border: "none", background: "none", cursor: "pointer", fontSize: 16 }}
                              title={t("Delete Lab Order")}
                            >
                              <Trash2 className="h-5 w-5 inline-block" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Create / Edit Modal */}
        {showModal && (
          <div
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
                borderRadius: 14,
                width: "100%",
                maxWidth: 520,
                maxHeight: "90vh",
                overflowY: "auto",
                boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
              }}
            >
              <div
                style={{
                  padding: "18px 24px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <h2 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {editingOrder ? t("Edit Lab Order") : t("New Lab Order")}
                </h2>
                <button
                  onClick={() => setShowModal(false)}
                  style={{ border: "none", background: "none", cursor: "pointer", fontSize: 20, color: "var(--text-muted)" }}
                >
                  <X className="h-5 w-5 inline-block" />
                </button>
              </div>

              <form onSubmit={handleSave} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
                {/* Patient Search */}
                <div>
                  <label style={lStyle}>{t("Patient")} *</label>
                  <input
                    type="text"
                    placeholder={t("Search patient by name or file #...")}
                    value={patientSearch}
                    onChange={(e) => {
                      setPatientSearch(e.target.value);
                      searchPatients(e.target.value);
                    }}
                    style={iStyle}
                    required
                  />
                  {patients.length > 0 && (
                    <div
                      style={{
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        marginTop: 4,
                        backgroundColor: "var(--bg-surface)",
                        maxHeight: 140,
                        overflowY: "auto",
                      }}
                    >
                      {patients.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => {
                            setForm((f) => ({ ...f, patient_id: p.id }));
                            setPatientSearch(`${p.first_name} ${p.last_name} (${p.file_number})`);
                            setPatients([]);
                          }}
                          style={{
                            padding: "8px 12px",
                            cursor: "pointer",
                            fontSize: 13,
                            color: "var(--text-main)",
                            borderBottom: "1px solid var(--bg-subtle)",
                          }}
                        >
                          <CircleUser className="h-5 w-5 inline-block" /> {p.first_name} {p.last_name} — {p.file_number}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Doctor Select */}
                <div>
                  <label style={lStyle}>{t("Assigned Dentist")}</label>
                  <select
                    value={form.doctor_id}
                    onChange={(e) => setForm((f) => ({ ...f, doctor_id: e.target.value }))}
                    style={iStyle}
                  >
                    <option value="">{t("-- Select Dentist --")}</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        <UserCog className="h-5 w-5 inline-block" /> {d.first_name} {d.last_name} ({d.role_name})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Lab Name & Item Name */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={lStyle}>{t("External Lab Name")} *</label>
                    <input
                      type="text"
                      placeholder={t("e.g. Royal Dental Lab")}
                      value={form.lab_name}
                      onChange={(e) => setForm((f) => ({ ...f, lab_name: e.target.value }))}
                      style={iStyle}
                      required
                    />
                  </div>
                  <div>
                    <label style={lStyle}>{t("Item / Restoration Name")} *</label>
                    <input
                      type="text"
                      placeholder={t("e.g. Zirconia Crown #14")}
                      value={form.item_name}
                      onChange={(e) => setForm((f) => ({ ...f, item_name: e.target.value }))}
                      style={iStyle}
                      required
                    />
                  </div>
                </div>

                {/* Status */}
                <div>
                  <label style={lStyle}>{t("Status")}</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                    style={iStyle}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {t(opt.label)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Pricing: Patient Fee & Lab Cost */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={lStyle}>{t("Patient Fee")} ({currency})</label>
                    <input
                      type="number"
                      placeholder="0.00"
                      step="0.01"
                      value={form.patient_fee}
                      onChange={(e) => setForm((f) => ({ ...f, patient_fee: e.target.value }))}
                      style={iStyle}
                    />
                  </div>
                  <div>
                    <label style={lStyle}>{t("Lab Cost")} ({currency})</label>
                    <input
                      type="number"
                      placeholder="0.00"
                      step="0.01"
                      value={form.cost}
                      onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                      style={iStyle}
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label style={lStyle}>{t("Notes & Instructions")}</label>
                  <textarea
                    rows={3}
                    placeholder={t("Shade guide, material specifications, special instructions...")}
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    style={{ ...iStyle, height: "auto" }}
                  />
                </div>

                {error && (
                  <div style={{ color: "var(--danger)", fontSize: 13, backgroundColor: "var(--danger-bg)", padding: "8px 12px", borderRadius: 8 }}>
                    {error}
                  </div>
                )}

                <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                  <Button variant="secondary" onClick={() => setShowModal(false)} style={{ flex: 1 }}>
                    {t("Cancel")}
                  </Button>
                  <Button type="submit" disabled={saving} style={{ flex: 2 }}>
                    {saving ? t("Saving...") : t("Save Lab Order")}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

const lStyle = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: "var(--text-main)",
  marginBottom: 6,
};
const iStyle = {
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
