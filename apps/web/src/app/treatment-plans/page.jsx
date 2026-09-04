"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { ClipboardList, Search, X, CircleUser, UserCog, Calendar, Trash2, TestTube, Package, CheckCircle2, AlertTriangle } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { SearchableSelect, EmptyState, Card, Badge, Button, Input } from "@/components/ui";
import { cachedFetch, cacheDelete } from "@/utils/cache";
import {
  normalizeProcedureCatalog,
  expandProcedureSelections,
  optionValueForProcedure,
  optionValueForBundle,
  calculateProcedurePricing
} from "@/utils/pricing-engine";
import InsufficientMaterialsModal from "@/components/InsufficientMaterialsModal";

const STATUS_COLORS = {
  draft: "var(--text-secondary)",
  active: "var(--primary)",
  approved: "var(--success)",
  completed: "#059669",
  cancelled: "var(--danger)",
};
const STATUS_BG = {
  draft: "var(--bg-app)",
  active: "var(--primary-bg)",
  approved: "#F0FDF4",
  completed: "var(--success-bg)",
  cancelled: "var(--danger-bg)",
};

const lStyle = { display: "block", marginBottom: 6, fontSize: 13, fontWeight: 500, color: "var(--text-secondary)" };
const iStyle = {
  width: "100%", padding: "8px 12px", border: "1px solid var(--border-color)",
  borderRadius: 6, fontSize: 14, outline: "none", backgroundColor: "var(--bg-app)"
};
const lb = { ...lStyle };
const ip = { ...iStyle };

export default function TreatmentPlansPage() {
  const money = useCurrency();
  const { language, t, isRTL } = useLanguage();
  const isArabic = language === "ar";
  const [plans, setPlans] = useState([]);
  const [planSearch, setPlanSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filteredPlans = useMemo(() => {
    return plans.filter((plan) => {
      if (statusFilter !== "all" && plan.status !== statusFilter) return false;
      if (!planSearch.trim()) return true;
      const q = planSearch.toLowerCase().trim();
      const title = (plan.title || "").toLowerCase();
      const patient = (plan.patient_name || "").toLowerCase();
      const desc = (plan.description || "").toLowerCase();
      return title.includes(q) || patient.includes(q) || desc.includes(q);
    });
  }, [plans, statusFilter, planSearch]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [patientSearch, setPatientSearch] = useState("");
  const [patients, setPatients] = useState([]);
  const [saving, setSaving] = useState(false);
  const [appointmentPlan, setAppointmentPlan] = useState(null);
  const [appointmentForm, setAppointmentForm] = useState({
    scheduled_at: "",
    duration_minutes: 60,
    notes: "",
  });
  const [appointmentSaving, setAppointmentSaving] = useState(false);
  const [materialShortages, setMaterialShortages] = useState([]);
  const [showMaterialWarning, setShowMaterialWarning] = useState(false);
  const [pendingSaveAction, setPendingSaveAction] = useState(null);
  const [form, setForm] = useState({
    patient_id: "",
    title: "",
    description: "",
    scheduled_at: "",
    duration_minutes: 60,
    notes: "",
    items: [],
    template_ids: []
  });
  const [templates, setTemplates] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [dentists, setDentists] = useState([]);
  const [chairs, setChairs] = useState([]);
  const [unassignedLabOrders, setUnassignedLabOrders] = useState([]);
  const [newPlanLabOrders, setNewPlanLabOrders] = useState([]);

  useEffect(() => {
    if (!form.patient_id) {
      setNewPlanLabOrders([]);
      return;
    }
    const token = sessionStorage.getItem("dental_token");
    fetch(`/api/labs?patient_id=${form.patient_id}&unassigned_received=true`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        setNewPlanLabOrders(data.orders || data.lab_orders || []);
      })
      .catch(() => setNewPlanLabOrders([]));
  }, [form.patient_id]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, catalogData, usersData, settingsData] = await Promise.all([
        cachedFetch("/api/treatment-plans", 20_000),
        cachedFetch("/api/procedures/catalog?active_only=true", 60_000),
        cachedFetch("/api/users", 5 * 60_000).catch(() => ({ users: [] })),
        cachedFetch("/api/settings", 5 * 60_000).catch(() => ({ chairs: [] })),
      ]);
      setPlans(d.plans || []);
      setTemplates(catalogData.templates || []);
      setBundles(catalogData.bundles || []);
      setCatalog(normalizeProcedureCatalog(catalogData.templates || [], catalogData.bundles || [], catalogData.pricing || []));
      setDentists((usersData.users || []).filter(u => u.role === "dentist" || u.role === "admin" || u.role === "doctor"));
      setChairs(settingsData.chairs || []);
    } catch (e) {
      setError("Failed to load treatment plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const searchPatients = async (q) => {
    if (!q) {
      setPatients([]);
      return;
    }
    const token = sessionStorage.getItem("dental_token");
    const res = await fetch(
      `/api/patients?search=${encodeURIComponent(q)}&limit=8`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const d = await res.json();
    setPatients(d.patients || []);
  };

  const handleSave = async (e, skipMaterialCheck = false) => {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);
    setError("");

    // If an appointment is scheduled on treatment plan creation, check materials
    if (!skipMaterialCheck && form.scheduled_at) {
      const hasProcedures = form.items && form.items.length > 0;
      if (hasProcedures) {
        try {
          const token = sessionStorage.getItem("dental_token");
          const checkRes = await fetch("/api/appointments/check-materials", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            cache: "no-store",
            body: JSON.stringify({
              items: form.items,
              template_ids: form.template_ids,
            }),
          });
          if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData.has_shortages && checkData.shortages?.length > 0) {
              setMaterialShortages(checkData.shortages);
              setPendingSaveAction("new_plan");
              setShowMaterialWarning(true);
              setSaving(false);
              return;
            }
          }
        } catch (err) {
          console.error("Material check failed:", err);
        }
      }
    }

    try {
      const token = sessionStorage.getItem("dental_token");
      const estimated_cost = catalog
        ? calculateProcedurePricing({ items: form.items, catalog, bundles, taxRate: 0 }).totals.total
        : form.items.reduce((sum, item) => sum + Number(item.quantity || 1) * Number(item.unit_price ?? item.cost ?? 0), 0);
      const res = await fetch("/api/treatment-plans", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...form, estimated_cost }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error);
        setSaving(false);
        return;
      }
      setShowForm(false);
      setShowMaterialWarning(false);
      setMaterialShortages([]);
      setPendingSaveAction(null);
      setForm({
        patient_id: "",
        title: "",
        description: "",
        scheduled_at: "",
        duration_minutes: 60,
        notes: "",
        items: [{ procedure_name: "", cost: 0, notes: "" }],
      });
      setPatientSearch("");
      cacheDelete("/api/treatment-plans");
      load();
    } catch (e) {
      setError("Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id, status) => {
    const token = sessionStorage.getItem("dental_token");
    await fetch("/api/treatment-plans", {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    cacheDelete("/api/treatment-plans");
    load();
  };

  const deletePlan = async (id) => {
    const message = t("Are you sure you want to delete this treatment plan?");
    if (!window.confirm(message)) return;
    const token = sessionStorage.getItem("dental_token");
    await fetch(`/api/treatment-plans?id=${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    cacheDelete("/api/treatment-plans");
    load();
  };

  const openAppointmentForm = async (plan) => {
    setAppointmentPlan(plan);
    const next = new Date();
    next.setDate(next.getDate() + 7);
    next.setHours(9, 0, 0, 0);

    let initialProcedures = [];
    let initialExpandedItems = [];
    if (plan.items && plan.items.length > 0) {
      initialProcedures = plan.items
        .filter((item) => item.template_id)
        .map((item) => optionValueForProcedure(item.template_id));
      if (catalog) {
        const expanded = expandProcedureSelections(initialProcedures, catalog);
        const { items: evaluatedItems } = calculateProcedurePricing({
          items: expanded,
          catalog,
          bundles,
          taxRate: 0,
        });
        initialExpandedItems = evaluatedItems;
      } else {
        initialExpandedItems = plan.items
          .filter((item) => item.template_id)
          .map((item) => ({
            template_id: item.template_id,
            procedure_name: item.procedure_name || item.template_name,
            cost: item.cost,
            quantity: 1,
          }));
      }
    }

    setAppointmentForm({
      scheduled_at: next.toISOString().slice(0, 16),
      duration_minutes: 60,
      dentist_id: plan.dentist_id || "",
      chair_id: "",
      lab_order_id: "",
      notes: "",
      procedures: initialProcedures,
      expandedItems: initialExpandedItems,
    });
    if (plan.patient_id) {
      try {
        const token = sessionStorage.getItem("dental_token");
        const res = await fetch(`/api/labs?patient_id=${plan.patient_id}&unassigned_received=true`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        setUnassignedLabOrders(data.orders || data.lab_orders || []);
      } catch (err) {
        console.error("Failed to fetch lab orders:", err);
        setUnassignedLabOrders([]);
      }
    } else {
      setUnassignedLabOrders([]);
    }
  };

  const addAppointment = async (e, skipMaterialCheck = false) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!appointmentPlan) return;
    setAppointmentSaving(true);
    setError("");

    // Material availability check (real-time, non-blocking warning)
    if (!skipMaterialCheck) {
      const itemsToCheck =
        appointmentForm.expandedItems?.length > 0
          ? appointmentForm.expandedItems
          : (appointmentPlan.items || []).filter((it) => it.template_id);

      const hasProcedures =
        itemsToCheck.length > 0 ||
        (appointmentForm.procedures && appointmentForm.procedures.length > 0);

      if (hasProcedures) {
        try {
          const token = sessionStorage.getItem("dental_token");
          const checkRes = await fetch("/api/appointments/check-materials", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            cache: "no-store",
            body: JSON.stringify({
              items: itemsToCheck,
              template_ids: appointmentForm.procedures,
              treatment_plan_id: appointmentPlan.id,
            }),
          });
          if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData.has_shortages && checkData.shortages?.length > 0) {
              setMaterialShortages(checkData.shortages);
              setPendingSaveAction("add_appointment");
              setShowMaterialWarning(true);
              setAppointmentSaving(false);
              return;
            }
          }
        } catch (err) {
          console.error("Material check failed:", err);
        }
      }
    }

    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          patient_id: appointmentPlan.patient_id,
          treatment_plan_id: appointmentPlan.id,
          treatment_type: appointmentPlan.title,
          scheduled_at: appointmentForm.scheduled_at,
          duration_minutes: appointmentForm.duration_minutes,
          dentist_id: appointmentForm.dentist_id || appointmentPlan.dentist_id || undefined,
          chair_id: appointmentForm.chair_id || undefined,
          lab_order_id: appointmentForm.lab_order_id || undefined,
          items: appointmentForm.expandedItems,
          template_ids: appointmentForm.procedures,
          notes: appointmentForm.notes,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to add appointment");
      setAppointmentPlan(null);
      setShowMaterialWarning(false);
      setMaterialShortages([]);
      setPendingSaveAction(null);
      cacheDelete("/api/appointments");
      cacheDelete("/api/treatment-plans");
      load();
    } catch (e) {
      setError(e.message || "Failed to add appointment");
    } finally {
      setAppointmentSaving(false);
    }
  };



  return (
    <AppLayout>
      <div
        className="p-4 md:p-8 min-h-screen"
        style={{
          fontFamily: "Inter, sans-serif",
        }}
      >
        {/* Top Header */}
        <div
          className="mobile-stack mobile-gap-3"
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
              <ClipboardList className="h-5 w-5 inline-block" /> {t("Treatment Plans")}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
              {filteredPlans.length} {t("plans")}
            </p>
          </div>
          <button
            onClick={() => setShowForm(true)}
            style={{
              padding: "9px 18px",
              backgroundColor: "var(--primary)",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              boxShadow: "var(--shadow-sm)",
            }}
          >
            {t("+ New Plan")}
          </button>
        </div>

        {/* Search & Status Filter Controls Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          {/* Status Filter Tabs */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[
              { id: "all", label: "All Plans" },
              { id: "draft", label: "Draft" },
              { id: "proposed", label: "Proposed" },
              { id: "approved", label: "Approved" },
              { id: "completed", label: "Completed" },
              { id: "cancelled", label: "Cancelled" },
            ].map((sTab) => (
              <button
                key={sTab.id}
                onClick={() => setStatusFilter(sTab.id)}
                style={{
                  padding: "6px 14px",
                  borderRadius: 8,
                  border: "none",
                  backgroundColor:
                    statusFilter === sTab.id
                      ? "var(--primary)"
                      : "var(--bg-surface)",
                  color:
                    statusFilter === sTab.id
                      ? "#fff"
                      : "var(--text-main)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                {t(sTab.label)}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div style={{ position: "relative", minWidth: 260 }}>
            <input
              type="text"
              placeholder={t("Search plan title, patient name...")}
              value={planSearch}
              onChange={(e) => setPlanSearch(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 14px 8px 34px",
                borderRadius: 8,
                border: "1px solid var(--border-color)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-main)",
                fontSize: 13,
                outline: "none",
                boxSizing: "border-box",
              }}
            />
            <span
              style={{
                position: "absolute",
                left: 10,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 14,
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            >
              <Search className="h-5 w-5 inline-block" />
            </span>
            {planSearch && (
              <button
                onClick={() => setPlanSearch("")}
                style={{
                  position: "absolute",
                  right: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--text-muted)",
                  fontSize: 14,
                }}
              >
                <X className="h-5 w-5 inline-block" />
              </button>
            )}
          </div>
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

        {/* Treatment Plan Grid Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {loading ? (
            <div
              style={{
                textAlign: "center",
                padding: 40,
                color: "var(--text-muted)",
                gridColumn: "1 / -1",
              }}
            >
              {t("Loading treatment plans...")}
            </div>
          ) : filteredPlans.length === 0 ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" />}
                title={t("No Treatment Plans Found")}
                description={
                  planSearch || statusFilter !== "all"
                    ? t("No treatment plans match your search or filter.")
                    : t("No treatment plans logged yet.")
                }
              />
            </div>
          ) : (
            filteredPlans.map((plan) => (
              <Card
                key={plan.id}
                className="hover-lift slide-up"
                style={{
                  borderInlineStart: `4px solid ${STATUS_COLORS[plan.status] || "var(--border-color)"}`,
                  padding: 18,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  {/* Title & Status Header */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: 10,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h3
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                          color: "var(--text-main)",
                          margin: 0,
                          marginBottom: 3,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {plan.title}
                      </h3>
                      <div style={{ fontSize: 12, fontWeight: 500, color: "var(--text-secondary)" }}>
                        <CircleUser className="h-5 w-5 inline-block" /> {plan.patient_name}
                      </div>
                      {plan.dentist_name && (
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                          <UserCog className="h-5 w-5 inline-block" /> {plan.dentist_name}
                        </div>
                      )}
                    </div>
                    <Badge
                      status={
                        plan.status === "completed"
                          ? "completed"
                          : plan.status === "approved"
                          ? "active"
                          : plan.status === "cancelled"
                          ? "overdue"
                          : "default"
                      }
                    >
                      {t(plan.status)}
                    </Badge>
                  </div>

                  {plan.description && (
                    <p
                      style={{
                        fontSize: 13,
                        color: "var(--text-secondary)",
                        margin: "0 0 12px",
                        lineHeight: 1.4,
                      }}
                    >
                      {plan.description}
                    </p>
                  )}

                  {/* Linked Appointments */}
                  {(plan.appointments?.length > 0 || plan.appointment_scheduled_at) && (
                    <div
                      style={{
                        backgroundColor: "var(--primary-bg)",
                        border: "1px solid var(--primary-border)",
                        borderRadius: 8,
                        padding: "8px 10px",
                        color: "var(--primary)",
                        fontSize: 12,
                        fontWeight: 600,
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ marginBottom: 4, display: "flex", alignItems: "center", gap: 4 }}>
                        <Calendar className="h-5 w-5 inline-block" /> {t("Linked Appointments")} ({plan.appointments?.length || 1})
                      </div>
                      {(plan.appointments?.length
                        ? plan.appointments
                        : [
                            {
                              id: plan.appointment_id,
                              scheduled_at: plan.appointment_scheduled_at,
                              status: plan.appointment_status,
                              duration_minutes: plan.appointment_duration_minutes,
                            },
                          ]
                      ).map((appt) => (
                        <div key={appt.id} style={{ color: "var(--text-main)", fontWeight: 500, marginTop: 2, fontSize: 11 }}>
                          {new Date(appt.scheduled_at).toLocaleString("en", {
                            dateStyle: "short",
                            timeStyle: "short",
                          })}{" "}
                          · {appt.duration_minutes || 60}m · <span style={{ textTransform: "capitalize" }}>{appt.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer Cost & Actions */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    paddingTop: 12,
                    borderTop: "1px solid var(--bg-subtle)",
                    marginTop: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {t("Estimated Cost")}
                    </div>
                    <div
                      style={{
                        fontSize: 15,
                        fontWeight: 700,
                        color: "var(--text-main)",
                      }}
                    >
                      {money.format(plan.estimated_cost)}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button
                      onClick={() => openAppointmentForm(plan)}
                      style={{
                        padding: "5px 10px",
                        backgroundColor: "var(--primary-bg)",
                        color: "var(--primary)",
                        border: "1px solid var(--primary-border)",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      {t("+ Appointment")}
                    </button>
                    <select
                      value={plan.status}
                      onChange={(e) => updateStatus(plan.id, e.target.value)}
                      style={{
                        fontSize: 11,
                        padding: "4px 6px",
                        borderRadius: 6,
                        border: "1px solid var(--border-color)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-main)",
                        cursor: "pointer",
                      }}
                    >
                      <option value="draft">{t("Draft")}</option>
                      <option value="proposed">{t("Proposed")}</option>
                      <option value="approved">{t("Approved")}</option>
                      <option value="completed">{t("Completed")}</option>
                      <option value="cancelled">{t("Cancelled")}</option>
                    </select>

                    <button
                      onClick={() => deletePlan(plan.id)}
                      style={{
                        padding: "5px 10px",
                        backgroundColor: "var(--danger-bg)",
                        color: "var(--danger)",
                        border: "1px solid var(--danger-border)",
                        borderRadius: 6,
                        fontSize: 12,
                        cursor: "pointer",
                        fontWeight: 500,
                      }}
                      title={t("Delete Plan")}
                    >
                      <Trash2 className="h-5 w-5 inline-block" />
                    </button>
                  </div>
                </div>
                {plan.dentist_name && (
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 8 }}>
                    Dr. {plan.dentist_name} ·{" "}
                    {new Date(plan.created_at).toLocaleDateString("en")}
                  </div>
                )}
              </Card>
            ))
          )}
        </div>

        {/* New Plan Modal */}
        {showForm && (
          <div
            className="mobile-bottom-sheet"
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
                overflowX: "visible",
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
                  {t("New Treatment Plan")}
                </h2>
                <button
                  onClick={() => setShowForm(false)}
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
              <form onSubmit={handleSave} style={{ padding: 24 }}>
                <div style={{ marginBlockEnd: 14 }}>
                  <label style={lb}>{t("Patient *")}</label>
                  <input
                    style={ip}
                    placeholder={t("Search patient...")}
                    value={patientSearch}
                    onChange={(e) => {
                      setPatientSearch(e.target.value);
                      searchPatients(e.target.value);
                    }}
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
                            setPatientSearch(`${p.first_name} ${p.last_name}`);
                            setPatients([]);
                          }}
                          style={{
                            padding: "8px 12px",
                            cursor: "pointer",
                            fontSize: 13,
                            borderBottom: "1px solid var(--bg-subtle)",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.backgroundColor =
                              "transparent")
                          }
                        >
                          {p.first_name} {p.last_name} — {p.file_number}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Attach Ready Lab Item Dropdown for New Treatment Plan */}
                {newPlanLabOrders.length > 0 && (
                  <div
                    style={{
                      backgroundColor: "rgba(16, 185, 129, 0.08)",
                      border: "1px solid rgba(16, 185, 129, 0.3)",
                      borderRadius: 10,
                      padding: "12px 14px",
                      marginBlockEnd: 14,
                    }}
                  >
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#10B981", marginBottom: 6 }}>
                      <CheckCircle2 className="h-4 w-4 inline-block me-1" /> Attach Ready Lab Item (Received at Clinic)
                    </label>
                    <select
                      value={form.lab_order_id || ""}
                      onChange={(e) => setForm(f => ({ ...f, lab_order_id: e.target.value }))}
                      style={ip}
                    >
                      <option value="">-- Select received lab order to attach --</option>
                      {newPlanLabOrders.map(lo => (
                        <option key={lo.id} value={lo.id}>
                          <TestTube className="h-5 w-5 inline-block" /> {lo.item_name} ({lo.lab_name}) — Patient Fee: {money.format(lo.patient_fee || 0)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div style={{ marginBlockEnd: 14 }}>
                  <label style={lb}>{t("Plan Title *")}</label>
                  <input
                    value={form.title}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, title: e.target.value }))
                    }
                    required
                    style={ip}
                    placeholder={t("e.g. Full Mouth Rehabilitation")}
                  />
                </div>
                <div style={{ marginBlockEnd: 14 }}>
                  <label style={lb}>{t("Description")}</label>
                  <textarea
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                    rows={2}
                    style={{ ...ip, resize: "vertical" }}
                    placeholder={t("Brief description of the treatment plan...")}
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr] gap-3 mb-4">
                  <div>
                    <label style={lb}>{t("First Appointment *")}</label>
                    <input
                      type="datetime-local"
                      value={form.scheduled_at}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, scheduled_at: e.target.value }))
                      }
                      required
                      style={ip}
                    />
                  </div>
                  <div>
                    <label style={lb}>{t("Duration (min)")}</label>
                    <select
                      value={form.duration_minutes}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          duration_minutes: parseInt(e.target.value),
                        }))
                      }
                      style={ip}
                    >
                      {[30, 45, 60, 90, 120].map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes} minutes
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Procedures */}
                <div style={{ marginBlockEnd: 14 }}>
                  <label style={{ ...lb, marginBlockEnd: 8 }}>{t("Procedures")}</label>
                  {/* Multi-select to add procedures */}
                  <SearchableSelect
                    isMulti={true}
                    options={[
                      ...bundles.map(b => ({ value: optionValueForBundle(b.id), label: `${b.name}` })),
                      ...templates.map(tmpl => ({ value: optionValueForProcedure(tmpl.id), label: `${tmpl.name} (${tmpl.estimated_duration_minutes}m)` }))
                    ]}
                    value={form.template_ids || []}
                    onChange={(vals) => {
                      if (!catalog) return;
                      const expanded = expandProcedureSelections(vals, catalog);
                      const { items: evaluatedItems } = calculateProcedurePricing({ items: expanded, catalog, bundles, taxRate: 0 });

                      setForm(f => ({
                        ...f,
                        template_ids: vals,
                        items: evaluatedItems
                      }));
                    }}
                    placeholder="Search and select procedures or bundles..."
                  />
                  {/* Editable cost rows for selected procedures */}
                  {form.items.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div className="mobile-grid-1" style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8, marginBottom: 4, padding: "0 4px" }}>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Procedure</div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Cost ({money.currency})</div>
                      </div>
                      
                      {(() => {
                        const groups = new Map();
                        form.items.forEach((item, index) => {
                          const key = item.bundle_instance_id || "standalone";
                          if (!groups.has(key)) groups.set(key, []);
                          groups.get(key).push({ ...item, index });
                        });

                        return Array.from(groups.entries()).map(([key, groupItems]) => {
                          if (key === "standalone") {
                            return groupItems.map(item => (
                              <div
                                key={`item-${item.index}`}
                                className="mobile-grid-1"
                                style={{
                                  display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8, marginBottom: 6,
                                  padding: "6px 8px", backgroundColor: "var(--bg-app)", borderRadius: 8,
                                  border: "1px solid var(--border-color)", alignItems: "center"
                                }}
                              >
                                <div style={{ fontSize: 13, color: "var(--text-main)", fontWeight: 500 }}>{item.procedure_name}</div>
                                <input
                                  type="number"
                                  value={item.unit_price ?? item.cost}
                                  onChange={(e) => {
                                    const newItems = [...form.items];
                                    newItems[item.index].unit_price = Number(e.target.value);
                                    newItems[item.index].cost = Number(e.target.value);
                                    const { items: nextItems } = calculateProcedurePricing({ items: newItems, catalog, bundles, taxRate: 0 });
                                    setForm(f => ({ ...f, items: nextItems }));
                                  }}
                                  style={{ ...ip, margin: 0, padding: "5px 8px", fontSize: 13 }}
                                  min={0}
                                />
                              </div>
                            ));
                          }

                          // Bundle Header
                          const first = groupItems[0];
                          const { bundleStatuses } = calculateProcedurePricing({ items: form.items, catalog, bundles, taxRate: 0 });
                          const status = bundleStatuses.find(s => s.bundle_instance_id === key);
                          // Sum the after-discount prices for the bundle header total
                          const bundleTotal = groupItems.reduce((sum, item) => sum + Number(item.discounted_unit_price ?? item.unit_price ?? item.cost), 0);
                          
                          return (
                            <div key={`bundle-${key}`} style={{ marginBottom: 6, border: `1px solid ${status?.intact ? "#BBF7D0" : "var(--bg-subtle)"}`, borderRadius: 8, overflow: "hidden" }}>
                              <div style={{ background: status?.intact ? "#F0FDF4" : "var(--bg-surface)", padding: "8px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                <div style={{ fontWeight: 600, fontSize: 13 }}><Package className="h-5 w-5 inline-block" /> {first.source_bundle_name}</div>
                                <div style={{ fontSize: 12, color: status?.intact ? "var(--success)" : "var(--warning)", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
                                  {status?.intact ? <><CheckCircle2 className="h-3.5 w-3.5" /> Bundle Discount Applied</> : <><AlertTriangle className="h-3.5 w-3.5" /> Modified</>} · {money.format(bundleTotal)}
                                </div>
                              </div>
                              <div style={{ padding: "6px 8px", backgroundColor: "var(--bg-app)" }}>
                                {groupItems.map(item => {
                                  const displayPrice = item.discounted_unit_price ?? item.unit_price ?? item.cost;
                                  const originalPrice = item.unit_price ?? item.cost;
                                  const hasDiscount = item.discounted_unit_price != null && Number(item.discounted_unit_price) < Number(originalPrice);
                                  return (
                                    <div
                                      key={`item-${item.index}`}
                                      className="mobile-grid-1"
                                      style={{
                                        display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8, marginBottom: 4, alignItems: "center"
                                      }}
                                    >
                                      <div style={{ fontSize: 13, color: "var(--text-main)", fontWeight: 500 }}>
                                        {item.procedure_name}
                                        {hasDiscount && (
                                          <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: 6, textDecoration: "line-through" }}>
                                            {money.format(Number(originalPrice))}
                                          </span>
                                        )}
                                      </div>
                                      <input
                                        type="number"
                                        value={Number(displayPrice).toFixed(2)}
                                        onChange={(e) => {
                                          const newItems = [...form.items];
                                          newItems[item.index].unit_price = Number(e.target.value);
                                          newItems[item.index].cost = Number(e.target.value);
                                          newItems[item.index].discounted_unit_price = Number(e.target.value);
                                          newItems[item.index].manual_price_override = true;
                                          const { items: nextItems } = calculateProcedurePricing({ items: newItems, catalog, bundles, taxRate: 0 });
                                          setForm(f => ({ ...f, items: nextItems }));
                                        }}
                                        style={{ ...ip, margin: 0, padding: "5px 8px", fontSize: 13 }}
                                        min={0}
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        });
                      })()}
                      
                      <div
                        style={{
                          textAlign: "end",
                          fontSize: 14,
                          fontWeight: 700,
                          color: "var(--text-main)",
                          marginTop: 8,
                          paddingInlineEnd: 4,
                        }}
                      >
                        Total: {money.format(calculateProcedurePricing({ items: form.items, catalog, bundles, taxRate: 0 }).totals.total)}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ marginBottom: 16 }}>
                  <label style={lb}>Notes</label>
                  <textarea
                    value={form.notes}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    rows={2}
                    style={{ ...ip, resize: "vertical" }}
                  />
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
                      marginBottom: 12,
                    }}
                  >
                    {error}
                  </div>
                )}
                <div className="flex flex-col md:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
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
                    {saving ? t("Creating...") : t("Create Plan")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {appointmentPlan && (
          <div
            className="mobile-bottom-sheet"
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
                maxWidth: 460,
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
                <h2 style={{ fontSize: 18, fontWeight: 600, color: "var(--text-main)", margin: 0 }}>
                  {t("Add Treatment Appointment")}
                </h2>
                <button
                  onClick={() => setAppointmentPlan(null)}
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
              <form onSubmit={addAppointment} style={{ padding: 24 }}>
                <div style={{ marginBottom: 14 }}>
                  <label style={lb}>{t("Treatment Plan")}</label>
                  <div style={{ ...ip, backgroundColor: "var(--bg-app)", fontWeight: 600 }}>
                    {appointmentPlan.title} · {appointmentPlan.patient_name}
                  </div>
                </div>

                {/* Attach Ready Lab Item Dropdown */}
                {unassignedLabOrders.length > 0 && (
                  <div style={{
                    backgroundColor: "rgba(16, 185, 129, 0.08)",
                    border: "1px solid rgba(16, 185, 129, 0.3)",
                    borderRadius: 10,
                    padding: "12px 14px",
                    marginBottom: 16,
                  }}>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#10B981", marginBottom: 6 }}>
                      <CheckCircle2 className="h-4 w-4 inline-block me-1" /> Attach Ready Lab Item (Received at Clinic)
                    </label>
                    <select
                      value={appointmentForm.lab_order_id || ""}
                      onChange={(e) => setAppointmentForm(f => ({ ...f, lab_order_id: e.target.value }))}
                      style={ip}
                    >
                      <option value="">-- Select received lab order to attach --</option>
                      {unassignedLabOrders.map(lo => (
                        <option key={lo.id} value={lo.id}>
                          <TestTube className="h-5 w-5 inline-block" /> {lo.item_name} ({lo.lab_name}) — Patient Fee: {money.format(lo.patient_fee || 0)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4" style={{ marginBottom: 14 }}>
                  <div>
                    <label style={lb}>{t("Date & Time *")}</label>
                    <input
                      type="datetime-local"
                      required
                      value={appointmentForm.scheduled_at}
                      onChange={(e) =>
                        setAppointmentForm((f) => ({
                          ...f,
                          scheduled_at: e.target.value,
                        }))
                      }
                      style={ip}
                    />
                  </div>
                  <div>
                    <label style={lb}>{t("Duration (min)")}</label>
                    <select
                      value={appointmentForm.duration_minutes}
                      onChange={(e) =>
                        setAppointmentForm((f) => ({
                          ...f,
                          duration_minutes: parseInt(e.target.value),
                        }))
                      }
                      style={ip}
                    >
                      {[15, 30, 45, 60, 90, 120].map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes} minutes
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={lb}>{t("Dentist")}</label>
                    <select
                      value={appointmentForm.dentist_id || ""}
                      onChange={(e) => setAppointmentForm((f) => ({ ...f, dentist_id: e.target.value }))}
                      style={ip}
                    >
                      <option value="">-- Select Dentist --</option>
                      {dentists.map((d) => (
                        <option key={d.id} value={d.id}>
                          <UserCog className="h-5 w-5 inline-block" /> {d.first_name} {d.last_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={lb}>{t("Chair")}</label>
                    <select
                      value={appointmentForm.chair_id || ""}
                      onChange={(e) => setAppointmentForm((f) => ({ ...f, chair_id: e.target.value }))}
                      style={ip}
                    >
                      <option value="">-- Select Chair --</option>
                      {chairs.filter(c => c.is_active).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.room})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ marginBottom: 14 }}>
                  <SearchableSelect
                    label="Procedures"
                    isMulti={true}
                    options={[
                      ...bundles.map(b => ({ value: optionValueForBundle(b.id), label: `${b.name}` })),
                      ...templates.map((t) => ({
                        value: optionValueForProcedure(t.id),
                        label: `${t.name} (${money.format(parseFloat(t.default_cost || 0))})`,
                      }))
                    ]}
                    value={appointmentForm.procedures || []}
                    onChange={(newVal) => {
                      if (!catalog) return;
                      const expanded = expandProcedureSelections(newVal, catalog);
                      const { items: evaluatedItems } = calculateProcedurePricing({ items: expanded, catalog, bundles, taxRate: 0 });
                      setAppointmentForm((f) => ({ ...f, procedures: newVal, expandedItems: evaluatedItems }));
                    }}
                    placeholder="Select procedures or bundles..."
                  />
                  {(appointmentForm.expandedItems?.length > 0 || appointmentForm.procedures?.length > 0) && (() => {
                    const items = appointmentForm.expandedItems || [];
                    const { total } = calculateProcedurePricing({ items, catalog, bundles, taxRate: 0 }).totals;
                    return (
                      <div style={{
                        textAlign: "end",
                        fontSize: 14,
                        fontWeight: 700,
                        color: "var(--text-main)",
                        marginTop: 8,
                        paddingInlineEnd: 4,
                      }}>
                        Total: {money.format(total)}
                      </div>
                    );
                  })()}
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label style={lb}>{t("Notes")}</label>
                  <textarea
                    value={appointmentForm.notes}
                    onChange={(e) =>
                      setAppointmentForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    rows={2}
                    style={{ ...ip, resize: "vertical" }}
                    placeholder={t("Follow-up notes...")}
                  />
                </div>
                <div className="flex flex-col md:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => setAppointmentPlan(null)}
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
                    disabled={appointmentSaving}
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
                    {appointmentSaving ? t("Saving...") : t("Add Appointment")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* Insufficient Materials Warning Modal */}
        <InsufficientMaterialsModal
          isOpen={showMaterialWarning}
          shortages={materialShortages}
          loading={saving || appointmentSaving}
          onContinue={() => {
            setShowMaterialWarning(false);
            if (pendingSaveAction === "new_plan") {
              handleSave(null, true);
            } else if (pendingSaveAction === "add_appointment") {
              addAppointment(null, true);
            }
          }}
          onCancel={() => {
            setShowMaterialWarning(false);
            setMaterialShortages([]);
            setPendingSaveAction(null);
          }}
        />
      </div>
    </AppLayout>
  );
}
