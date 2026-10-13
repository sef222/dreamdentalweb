"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import { Button, Badge } from "@/components/ui";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { cachedFetch, cacheDelete } from "@/utils/cache";
import {
  ArrowLeft,
  ClipboardList,
  CheckCircle2,
  Clock,
  AlertCircle,
  Calendar,
  DollarSign,
  FileText,
  History,
  Plus,
  Trash2,
  Edit3,
  MoveUp,
  MoveDown,
  User,
  Phone,
  Check,
  X,
  UserCog,
  CalendarPlus,
  Percent,
  TestTube,
} from "lucide-react";

const LAB_STATUS_BADGES = {
  draft: { bg: "var(--bg-surface)", border: "var(--border-color)", text: "var(--text-secondary)", label: "Draft" },
  sent: { bg: "#EFF6FF", border: "#BFDBFE", text: "#1D4ED8", label: "Sent to Lab" },
  received: { bg: "#ECFDF5", border: "#A7F3D0", text: "#059669", label: "Received in Clinic" },
  delivered: { bg: "#F0FDF4", border: "#BBF7D0", text: "#166534", label: "Delivered to Patient" },
  cancelled: { bg: "#FEF2F2", border: "#FECACA", text: "#DC2626", label: "Cancelled" },
};

const STATUS_COLORS = {
  draft: "var(--text-secondary)",
  proposed: "var(--primary)",
  approved: "var(--primary)",
  active: "var(--primary)",
  in_progress: "var(--primary)",
  completed: "var(--success)",
  cancelled: "var(--danger)",
};

const STATUS_BG = {
  draft: "var(--bg-app)",
  proposed: "var(--primary-bg)",
  approved: "var(--primary-bg)",
  active: "var(--primary-bg)",
  in_progress: "var(--primary-bg)",
  completed: "var(--success-bg)",
  cancelled: "var(--danger-bg)",
};

const PROCEDURE_STATUS_BADGES = {
  planned: { label: "Planned", color: "var(--text-secondary)", bg: "var(--bg-app)", border: "var(--border-color)" },
  in_progress: { label: "In Progress", color: "var(--primary)", bg: "var(--primary-bg)", border: "var(--primary-border)" },
  completed: { label: "Completed", color: "var(--success)", bg: "var(--success-bg)", border: "var(--success-border)" },
  cancelled: { label: "Cancelled", color: "var(--danger)", bg: "var(--danger-bg)", border: "var(--danger-border)" },
};

export default function TreatmentPlanDetailPage({ params }) {
  const navigate = useNavigate();
  const money = useCurrency();
  const { language, t, isRTL } = useLanguage();
  const { formatDateTime, formatDate } = useTime();

  // Route ID resolution
  const [planId, setPlanId] = useState(() => {
    if (params?.id) return params.id;
    if (typeof window !== "undefined") {
      const parts = window.location.pathname.split("/").filter(Boolean);
      return parts[parts.length - 1];
    }
    return null;
  });

  useEffect(() => {
    if (params && typeof params.then === "function") {
      params.then((p) => {
        if (p?.id) setPlanId(p.id);
      });
    } else if (params?.id) {
      setPlanId(params.id);
    }
  }, [params]);

  // Main state
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");

  // Auxiliary data for modals (dentists, chairs, procedure templates)
  const [dentists, setDentists] = useState([]);
  const [chairs, setChairs] = useState([]);
  const [templates, setTemplates] = useState([]);

  // Modals state
  const [showEditPlanModal, setShowEditPlanModal] = useState(false);
  const [planForm, setPlanForm] = useState({ title: "", description: "", dentist_id: "", status: "", notes: "" });
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [generalNotes, setGeneralNotes] = useState("");

  const [showProcedureModal, setShowProcedureModal] = useState(false);
  const [editingProcedure, setEditingProcedure] = useState(null);
  const [procedureForm, setProcedureForm] = useState({
    procedure_name: "",
    description: "",
    tooth_numbers: "",
    quantity: 1,
    unit_price: 0,
    status: "planned",
    notes: "",
  });

  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountForm, setDiscountForm] = useState({ discount: 0, discount_type: "fixed" });

  const [newNote, setNewNote] = useState("");
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [invoiceForm, setInvoiceForm] = useState({
    items: [],
    discount: 0,
    discount_type: "fixed",
    notes: "",
  });
  const [savingAction, setSavingAction] = useState(false);
  const [successToast, setSuccessToast] = useState("");

  const showToast = (msg) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(""), 3500);
  };

  // Fetch treatment plan details
  const fetchPlan = useCallback(async () => {
    if (!planId) return;
    setLoading(true);
    setError("");
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to load treatment plan");
      }
      const json = await res.json();
      setData(json);
      setPlanForm({
        title: json.plan.title || "",
        description: json.plan.description || "",
        dentist_id: json.plan.dentist_id || "",
        status: json.plan.status || "draft",
        notes: json.plan.notes || "",
      });
      setGeneralNotes(json.plan.notes || "");
      setDiscountForm({
        discount: json.financials?.discount || 0,
        discount_type: json.financials?.discount_type || "fixed",
      });
    } catch (e) {
      setError(e.message || "Failed to load treatment plan");
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => {
    fetchPlan();
  }, [fetchPlan]);

  // Load auxiliary data (dentists, chairs, procedure catalog) on mount
  useEffect(() => {
    const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
    Promise.all([
      cachedFetch("/api/users", 5 * 60_000).catch(() => ({ users: [] })),
      cachedFetch("/api/settings", 5 * 60_000).catch(() => ({ chairs: [] })),
      cachedFetch("/api/procedures/catalog?active_only=true", 60_000).catch(() => ({ templates: [] })),
    ]).then(([usersData, settingsData, catalogData]) => {
      const allUsers = usersData.users || [];
      const dentistList = allUsers.filter((u) => {
        if (u.is_active === false) return false;
        const role = (u.role_name || u.role || "").toLowerCase();
        return role.includes("dentist") || role.includes("doctor") || role.includes("admin") || role.includes("specialist");
      });
      setDentists(dentistList.length > 0 ? dentistList : allUsers.filter((u) => u.is_active !== false));
      setChairs(settingsData.chairs || []);
      setTemplates(catalogData.templates || []);
    });
  }, []);

  // Update general plan fields
  const handleUpdatePlan = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (savingAction) return;
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(planForm),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to update plan");
      }
      setShowEditPlanModal(false);
      cacheDelete("/api/treatment-plans");
      showToast("Treatment plan updated successfully");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to update plan");
    } finally {
      setSavingAction(false);
    }
  };

  // Quick Status change
  const handleQuickStatusChange = async (newStatus) => {
    if (savingAction) return;
    if (!data?.plan || data.plan.status === newStatus) return;
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to change status");
      cacheDelete("/api/treatment-plans");
      showToast(`Plan status changed to ${newStatus}`);
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to change status");
    } finally {
      setSavingAction(false);
    }
  };

  // Procedure Add / Edit
  const openAddProcedureModal = () => {
    setEditingProcedure(null);
    setProcedureForm({
      procedure_name: "",
      description: "",
      tooth_numbers: "",
      quantity: 1,
      unit_price: 0,
      status: "planned",
      notes: "",
    });
    setShowProcedureModal(true);
  };

  const openEditProcedureModal = (proc) => {
    setEditingProcedure(proc);
    const teethStr = Array.isArray(proc.tooth_numbers)
      ? proc.tooth_numbers.join(", ")
      : typeof proc.tooth_numbers === "string"
      ? proc.tooth_numbers
      : "";
    setProcedureForm({
      procedure_name: proc.procedure_name || "",
      description: proc.description || "",
      tooth_numbers: teethStr,
      quantity: proc.quantity != null ? proc.quantity : 1,
      unit_price: proc.unit_price != null ? proc.unit_price : proc.cost || 0,
      status: proc.status || "planned",
      notes: proc.notes || "",
    });
    setShowProcedureModal(true);
  };

  const handleSaveProcedure = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (savingAction) return;
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const isEdit = Boolean(editingProcedure?.id);
      const payload = isEdit
        ? { action: "update_procedure", item_id: editingProcedure.id, ...procedureForm }
        : { action: "add_procedure", ...procedureForm };

      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to save procedure");
      }
      setShowProcedureModal(false);
      cacheDelete("/api/treatment-plans");
      showToast(isEdit ? "Procedure updated" : "Procedure added to plan");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to save procedure");
    } finally {
      setSavingAction(false);
    }
  };

  // Quick procedure status update (Planned -> In Progress -> Completed -> Cancelled)
  const handleProcedureStatusChange = async (procId, newStatus) => {
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_procedure", item_id: procId, status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update procedure status");
      cacheDelete("/api/treatment-plans");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to update procedure status");
    } finally {
      setSavingAction(false);
    }
  };

  // Procedure Delete
  const handleDeleteProcedure = async (procId, procName) => {
    if (!window.confirm(`Are you sure you want to remove "${procName}" from this treatment plan?`)) return;
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_procedure", item_id: procId }),
      });
      if (!res.ok) throw new Error("Failed to delete procedure");
      cacheDelete("/api/treatment-plans");
      showToast("Procedure removed");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to delete procedure");
    } finally {
      setSavingAction(false);
    }
  };

  // Reorder procedures
  const handleMoveProcedure = async (index, direction) => {
    if (!data?.items) return;
    const items = [...data.items];
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    // Swap elements
    const temp = items[index];
    items[index] = items[targetIndex];
    items[targetIndex] = temp;

    const orderPayload = items.map((it, idx) => ({ id: it.id, sort_order: idx + 1 }));

    // Optimistically update UI
    setData((prev) => ({ ...prev, items }));

    try {
      const token = sessionStorage.getItem("dental_token");
      await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reorder_procedures", order: orderPayload }),
      });
      cacheDelete("/api/treatment-plans");
    } catch (err) {
      fetchPlan(); // Rollback if error
    }
  };

  // Update Discount
  const handleSaveDiscount = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          discount: Number(discountForm.discount || 0),
          discount_type: discountForm.discount_type || "fixed",
        }),
      });
      if (!res.ok) throw new Error("Failed to update discount");
      setShowDiscountModal(false);
      cacheDelete("/api/treatment-plans");
      showToast("Discount updated");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to update discount");
    } finally {
      setSavingAction(false);
    }
  };

  // Add Note
  const handleAddNote = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newNote.trim()) return;
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_note", note: newNote }),
      });
      if (!res.ok) throw new Error("Failed to add note");
      setNewNote("");
      showToast("Note added");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to add note");
    } finally {
      setSavingAction(false);
    }
  };

  // Save General Notes directly to treatment plan
  const handleSaveGeneralNotes = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ notes: generalNotes }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to update general notes");
      }
      setIsEditingNotes(false);
      cacheDelete("/api/treatment-plans");
      showToast("General notes updated successfully");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to update general notes");
    } finally {
      setSavingAction(false);
    }
  };

  // Open normal appointments creation panel at /appointments
  const handleOpenAppointmentScheduler = () => {
    const returnUrl = `/treatment-plans/${planId}`;
    const patientId = data?.plan?.patient_id || "";
    const dentistId = data?.plan?.dentist_id || "";
    const title = data?.plan?.title || "";
    const url = `/appointments?new=true&patient_id=${encodeURIComponent(patientId)}&treatment_plan_id=${encodeURIComponent(planId)}&dentist_id=${encodeURIComponent(dentistId)}&treatment_type=${encodeURIComponent(title)}&return_to=${encodeURIComponent(returnUrl)}`;
    navigate(url);
  };

  // Create invoice for plan - only items with a completed linked appointment
  const openCreateInvoiceModal = () => {
    const planItems = data?.items || [];
    const completableItems = planItems.filter((it) => {
      if (it.is_invoiced) return false;
      if (it.status === "cancelled") return false;
      if (!it.appointment_id) return false;
      const linkedAppt = (data?.appointments || []).find(
        (a) => Number(a.id) === Number(it.appointment_id)
      );
      const apptStatus = (linkedAppt?.status || it.appointment_status || it.status || "").toLowerCase();
      return apptStatus === "completed" || apptStatus === "complete";
    });

    if (completableItems.length === 0) {
      toast.warning(t("No completed appointment procedures found to invoice. Only procedures whose linked appointment is marked as Complete can be invoiced."));
      return;
    }

    const initialItems = completableItems.map((it) => {
      const qty = Number(it.quantity || 1);
      const effectivePrice = (it.discounted_unit_price != null && Number(it.discounted_unit_price) >= 0)
        ? Number(it.discounted_unit_price)
        : (it.unit_price != null && Number(it.unit_price) >= 0)
        ? Number(it.unit_price)
        : (it.total_price != null && Number(it.total_price) >= 0 && qty > 0)
        ? Number(it.total_price) / qty
        : (it.cost != null && Number(it.cost) >= 0 && qty > 0)
        ? Number(it.cost) / qty
        : Number(it.cost ?? 0);

      return {
        id: it.id,
        description: it.procedure_name + (it.description ? " (" + it.description + ")" : ""),
        quantity: qty,
        unit_price: effectivePrice,
        original_unit_price: Number(it.original_unit_price || it.unit_price || effectivePrice),
        discounted_unit_price: it.discounted_unit_price != null && Number(it.discounted_unit_price) >= 0 ? Number(it.discounted_unit_price) : effectivePrice,
        source_bundle_id: it.source_bundle_id || null,
        source_bundle_name: it.source_bundle_name || null,
        bundle_instance_id: it.bundle_instance_id || null,
        bundle_sort_order: it.bundle_sort_order ?? null,
        bundle_discount_amount: 0,
        bundle_discount_type: it.bundle_discount_type || null,
        manual_price_override: true,
        selected: true,
        appointment_id: it.appointment_id,
      };
    });

    setInvoiceForm({
      items: initialItems,
      discount: data?.financials?.discount || 0,
      discount_type: data?.financials?.discount_type || "fixed",
      notes: "",
    });
    setShowInvoiceModal(true);
  };

  const handleCreateInvoice = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const selected = (invoiceForm.items || []).filter((it) => it.selected);
    if (selected.length === 0) {
      toast.warning(t("Please select at least one procedure to invoice"));
      return;
    }
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/financial/invoices", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({
          patient_id: data.plan.patient_id,
          treatment_plan_id: planId,
          discount: Number(invoiceForm.discount || 0),
          discount_type: invoiceForm.discount_type || "fixed",
          notes: invoiceForm.notes || undefined,
          items: selected.map((it) => ({
            description: it.description,
            quantity: it.quantity,
            unit_price: it.unit_price,
            original_unit_price: it.original_unit_price,
            discounted_unit_price: it.discounted_unit_price,
            source_bundle_id: it.source_bundle_id,
            source_bundle_name: it.source_bundle_name,
            bundle_instance_id: it.bundle_instance_id,
            bundle_sort_order: it.bundle_sort_order,
            bundle_discount_amount: 0,
            bundle_discount_type: it.bundle_discount_type,
            manual_price_override: true,
            source_type: "treatment_plan_item",
            source_id: it.id !== "default" ? it.id : undefined,
            appointment_id: it.appointment_id,
            treatment_plan_id: planId,
          })),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to create invoice");
      }
      setShowInvoiceModal(false);
      cacheDelete("/api/financial/invoices");
      cacheDelete("/api/treatment-plans");
      showToast("Invoice created successfully");
      fetchPlan();
    } catch (err) {
      toast.error(err.message || "Failed to create invoice");
    } finally {
      setSavingAction(false);
    }
  };

  const invoiceSubtotal = useMemo(() => {
    return (invoiceForm.items || [])
      .filter((it) => it.selected)
      .reduce((sum, it) => sum + (Number(it.quantity || 1) * Number(it.unit_price || 0)), 0);
  }, [invoiceForm.items]);

  const invoiceDiscountAmount = useMemo(() => {
    const val = Number(invoiceForm.discount || 0);
    if (invoiceForm.discount_type === "percentage") {
      return Math.min(invoiceSubtotal, (invoiceSubtotal * val) / 100);
    }
    return Math.min(invoiceSubtotal, val);
  }, [invoiceSubtotal, invoiceForm.discount, invoiceForm.discount_type]);

  const invoiceTotal = useMemo(() => {
    return Math.max(0, invoiceSubtotal - invoiceDiscountAmount);
  }, [invoiceSubtotal, invoiceDiscountAmount]);

  // Delete entire plan
  const handleDeletePlan = async () => {
    if (!window.confirm("Are you sure you want to delete this treatment plan? This action cannot be undone.")) return;
    setSavingAction(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/treatment-plans/${planId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to delete treatment plan");
      }
      cacheDelete("/api/treatment-plans");
      navigate("/treatment-plans");
    } catch (err) {
      alert(err.message || "Failed to delete treatment plan");
      setSavingAction(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="p-8 max-w-7xl mx-auto text-center py-24">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4" />
          <p style={{ color: "var(--text-secondary)", fontSize: 15 }}>{t("Loading treatment plan...")}</p>
        </div>
      </AppLayout>
    );
  }

  if (error || !data?.plan) {
    return (
      <AppLayout>
        <div className="p-8 max-w-4xl mx-auto">
          <div style={{ backgroundColor: "var(--danger-bg)", border: "1px solid var(--danger-border)", borderRadius: 12, padding: 24, textAlign: "center" }}>
            <AlertCircle className="h-10 w-10 mx-auto text-danger mb-3" />
            <h2 style={{ fontSize: 18, fontWeight: 700, color: "var(--danger)", margin: "0 0 8px" }}>
              {error || t("Treatment Plan Not Found")}
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "0 0 16px" }}>
              {t("The treatment plan could not be found or you do not have permission to view it.")}
            </p>
            <a
              href="/treatment-plans"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "8px 16px",
                borderRadius: 8,
                backgroundColor: "var(--primary)",
                color: "#fff",
                fontWeight: 600,
                fontSize: 14,
                textDecoration: "none",
              }}
            >
              <ArrowLeft className="h-4 w-4" /> {t("Back to Treatment Plans")}
            </a>
          </div>
        </div>
      </AppLayout>
    );
  }

  const { plan, items = [], appointments = [], lab_orders = [], invoices = [], history = [], financials = {}, progress = {}, appointments_summary = {} } = data;

  const TABS = [
    { id: "overview", label: t("Overview"), icon: <ClipboardList className="h-4 w-4" /> },
    { id: "procedures", label: `${t("Procedures")} (${items.length})`, icon: <CheckCircle2 className="h-4 w-4" /> },
    { id: "appointments", label: `${t("Appointments")} (${appointments.length})`, icon: <Calendar className="h-4 w-4" /> },
    { id: "labs", label: `${t("Lab Orders")} (${lab_orders.length})`, icon: <TestTube className="h-4 w-4" /> },
    { id: "financial", label: t("Financial"), icon: <DollarSign className="h-4 w-4" /> },
    { id: "notes", label: t("Notes"), icon: <FileText className="h-4 w-4" /> },
    { id: "history", label: `${t("History")} (${history.length})`, icon: <History className="h-4 w-4" /> },
  ];

  return (
    <AppLayout>
      <div className="w-full p-4 md:p-8 max-w-7xl mx-auto" style={{ width: "100%", maxWidth: "80rem", boxSizing: "border-box", fontFamily: "Inter, sans-serif" }}>
        {/* Toast Notification */}
        {successToast && (
          <div
            style={{
              position: "fixed",
              top: 24,
              insetInlineEnd: 24,
              zIndex: 9999,
              backgroundColor: "var(--primary)",
              color: "#fff",
              padding: "12px 20px",
              borderRadius: 10,
              boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
              fontSize: 14,
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 8,
              animation: "slideIn 0.25s ease-out",
            }}
          >
            <Check className="h-5 w-5" /> {successToast}
          </div>
        )}

        {/* Back Link & Quick Actions */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <a
            href="/treatment-plans"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "var(--text-secondary)",
              textDecoration: "none",
              fontSize: 14,
              fontWeight: 500,
              padding: "6px 12px",
              borderRadius: 8,
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
            }}
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" /> {t("Back to Treatment Plans")}
          </a>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowEditPlanModal(true)}
              icon={<Edit3 className="h-4 w-4" />}
            >
              {t("Edit Details")}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleDeletePlan}
              icon={<Trash2 className="h-4 w-4" />}
            />
          </div>
        </div>

        {/* Master Header Card */}
        <div
          style={{
            backgroundColor: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: 16,
            padding: 24,
            marginBottom: 24,
            boxShadow: "var(--shadow-sm)",
          }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--text-main)", margin: 0 }}>
                  {plan.title || t("Untitled Treatment Plan")}
                </h1>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  {["draft", "proposed", "approved", "completed", "cancelled"].map((st) => (
                    <button
                      key={st}
                      onClick={() => handleQuickStatusChange(st)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        border: plan.status === st ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                        backgroundColor: plan.status === st ? (STATUS_BG[st] || "var(--bg-app)") : "var(--bg-surface)",
                        color: plan.status === st ? (STATUS_COLORS[st] || "var(--text-main)") : "var(--text-muted)",
                        fontSize: 11,
                        fontWeight: plan.status === st ? 700 : 500,
                        textTransform: "capitalize",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {st === "approved" && <Check className="h-3 w-3 inline-block me-1" />}
                      {t(st)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Patient and Dentist Metadata */}
              <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", fontSize: 13, color: "var(--text-secondary)", marginTop: 8 }}>
                <a
                  href={`/patients/${plan.patient_id}`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    color: "var(--primary)",
                    fontWeight: 600,
                    textDecoration: "none",
                  }}
                >
                  <User className="h-4 w-4" /> {plan.patient_name || t("Unknown Patient")}
                  {plan.file_number && (
                    <span style={{ fontSize: 11, backgroundColor: "var(--primary-bg)", color: "var(--primary)", padding: "1px 6px", borderRadius: 4 }}>
                      <bdi dir="ltr">#{plan.file_number}</bdi>
                    </span>
                  )}
                </a>

                {plan.patient_phone && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--text-muted)" }}>
                    <Phone className="h-3.5 w-3.5" /> <bdi dir="ltr">{plan.patient_phone}</bdi>
                  </span>
                )}

                {plan.dentist_name && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--text-secondary)" }}>
                    <UserCog className="h-3.5 w-3.5" /> {plan.dentist_name}
                  </span>
                )}

                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--text-muted)" }}>
                  <Clock className="h-3.5 w-3.5" /> {t("Created")} {formatDate(plan.created_at)}
                </span>
              </div>
            </div>

            {/* Header Right Action: Schedule Appointment with Procedures */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                onClick={handleOpenAppointmentScheduler}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 16px",
                  borderRadius: 8,
                  backgroundColor: "var(--primary)",
                  color: "#fff",
                  border: "none",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                <CalendarPlus className="h-4 w-4" /> {t("Schedule Appointment with Procedures")}
              </button>
            </div>
          </div>

          {/* High-level KPI Snapshot Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-6 pt-6 border-t border-[var(--border-color)]">
            {/* Procedures Progress */}
            <div style={{ backgroundColor: "var(--bg-surface)", padding: 12, borderRadius: 10, border: "1px solid var(--border-color)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                {t("Procedures")}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>
                {progress.completed || 0} / {progress.total || 0}
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--primary)", marginInlineStart: 6 }}>
                  {progress.percent || 0}%
                </span>
              </div>
              <div style={{ height: 4, backgroundColor: "var(--bg-subtle)", borderRadius: 999, overflow: "hidden", marginTop: 6 }}>
                <div style={{ height: "100%", width: `${progress.percent || 0}%`, backgroundColor: "var(--primary)", borderRadius: 999 }} />
              </div>
            </div>

            {/* Estimated Total */}
            <div style={{ backgroundColor: "var(--bg-surface)", padding: 12, borderRadius: 10, border: "1px solid var(--border-color)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                {t("Estimated Total")}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>
                {money.format(financials.estimated_total || 0)}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                {items.length} {t("items total")}
              </div>
            </div>

            {/* Final Total (after discount) */}
            <div style={{ backgroundColor: "var(--bg-surface)", padding: 12, borderRadius: 10, border: "1px solid var(--border-color)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                  {t("Final Total")}
                </div>
                {financials.discount > 0 && (
                  <span style={{ fontSize: 10, backgroundColor: "#FEF3C7", color: "#B45309", padding: "1px 5px", borderRadius: 4, fontWeight: 700 }}>
                    -{money.format(financials.discount)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)" }}>
                {money.format(financials.final_total || 0)}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                <button
                  onClick={() => setShowDiscountModal(true)}
                  style={{ background: "none", border: "none", color: "var(--primary)", padding: 0, cursor: "pointer", fontSize: 11, fontWeight: 600 }}
                >
                  {financials.discount > 0 ? t("Edit discount") : t("+ Apply discount")}
                </button>
              </div>
            </div>

            {/* Amount Paid (from Invoices / Payments) */}
            <div style={{ backgroundColor: "var(--bg-surface)", padding: 12, borderRadius: 10, border: "1px solid var(--border-color)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                {t("Amount Paid")}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#059669" }}>
                {money.format(financials.amount_paid || 0)}
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                {t("From linked invoices")}
              </div>
            </div>

            {/* Remaining Balance */}
            <div style={{ backgroundColor: (financials.remaining_balance || 0) > 0 ? "#FFFBEB" : "var(--bg-surface)", padding: 12, borderRadius: 10, border: "1px solid var(--border-color)" }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 4 }}>
                {t("Remaining Balance")}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: (financials.remaining_balance || 0) > 0 ? "#D97706" : "#059669" }}>
                {money.format(financials.remaining_balance || 0)}
              </div>
              <div style={{ fontSize: 11, color: (financials.remaining_balance || 0) > 0 ? "#B45309" : "#059669", marginTop: 4, fontWeight: 500 }}>
                {(financials.remaining_balance || 0) > 0 ? t("Unsettled balance") : t("Fully settled")}
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: "flex",
            gap: 4,
            borderBottom: "1px solid var(--border-color)",
            marginBottom: 20,
            overflowX: "auto",
            paddingBottom: 2,
          }}
        >
          {TABS.map((tabItem) => (
            <button
              key={tabItem.id}
              onClick={() => setActiveTab(tabItem.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 16px",
                border: "none",
                background: "none",
                fontSize: 14,
                fontWeight: activeTab === tabItem.id ? 700 : 500,
                color: activeTab === tabItem.id ? "var(--primary)" : "var(--text-secondary)",
                borderBottom: activeTab === tabItem.id ? "2px solid var(--primary)" : "2px solid transparent",
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.15s ease",
              }}
            >
              {tabItem.icon}
              {tabItem.label}
            </button>
          ))}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-6" style={{ width: "100%", boxSizing: "border-box" }}>
            {/* Left Column: Progress & Plan Objective */}
            <div className="lg:col-span-2 space-y-6">
              {/* Objective / Description */}
              <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 14, padding: 20 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: "0 0 8px" }}>
                  {t("Clinical Objective & Plan Details")}
                </h3>
                <p style={{ color: "var(--text-secondary)", fontSize: 14, lineHeight: 1.6, margin: 0 }}>
                  {plan.description || t("No detailed clinical objective entered for this treatment plan. Click 'Edit Details' to specify treatment goals.")}
                </p>
              </div>

              {/* Real-time Procedure Breakdown Card */}
              <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 14, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                    {t("Procedure Progress")}
                  </h3>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)" }}>
                    {progress.percent || 0}% {t("completed")}
                  </span>
                </div>

                {/* Visual Progress Bar */}
                <div style={{ height: 10, backgroundColor: "var(--bg-subtle)", borderRadius: 999, overflow: "hidden", display: "flex", marginBottom: 16 }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${progress.percent || 0}%`,
                      backgroundColor: "#059669",
                      transition: "width 0.3s ease",
                    }}
                  />
                  <div
                    style={{
                      height: "100%",
                      width: `${progress.total ? Math.round(((progress.in_progress || 0) / progress.total) * 100) : 0}%`,
                      backgroundColor: "var(--primary)",
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>

                {/* Procedure Count Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div style={{ padding: 10, borderRadius: 8, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>{t("Planned")}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-main)", marginTop: 2 }}>{progress.planned || 0}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, backgroundColor: "var(--primary-bg)", border: "1px solid var(--primary-border)" }}>
                    <div style={{ fontSize: 11, color: "var(--primary)", fontWeight: 600 }}>{t("In Progress")}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary)", marginTop: 2 }}>{progress.in_progress || 0}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, backgroundColor: "#ECFDF5", border: "1px solid #A7F3D0" }}>
                    <div style={{ fontSize: 11, color: "#059669", fontWeight: 600 }}>{t("Completed")}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "#059669", marginTop: 2 }}>{progress.completed || 0}</div>
                  </div>
                  <div style={{ padding: 10, borderRadius: 8, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600 }}>{t("Cancelled")}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "var(--text-muted)", marginTop: 2 }}>{progress.cancelled || 0}</div>
                  </div>
                </div>
              </div>

              {/* Quick Procedures Preview Table */}
              <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 14, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                    {t("Included Procedures")} ({items.length})
                  </h3>
                  <button
                    onClick={() => setActiveTab("procedures")}
                    style={{ background: "none", border: "none", color: "var(--primary)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}
                  >
                    {t("Manage all")} &rarr;
                  </button>
                </div>

                {items.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "24px 0", color: "var(--text-muted)", fontSize: 14 }}>
                    {t("No procedures linked yet.")}{" "}
                    <button
                      onClick={handleOpenAppointmentScheduler}
                      style={{ background: "none", border: "none", color: "var(--primary)", fontWeight: 600, cursor: "pointer", textDecoration: "underline" }}
                    >
                      {t("Schedule an appointment with procedures")} &rarr;
                    </button>
                  </div>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid var(--border-color)", textAlign: "start", color: "var(--text-muted)", fontSize: 11, textTransform: "uppercase" }}>
                          <th style={{ padding: "8px 12px", textAlign: "start" }}>{t("Procedure")}</th>
                          <th style={{ padding: "8px 12px", width: 80, textAlign: "end" }}>{t("Qty")}</th>
                          <th style={{ padding: "8px 12px", width: 120, textAlign: "end" }}>{t("Price")}</th>
                          <th style={{ padding: "8px 12px", width: 120, textAlign: "end" }}>{t("Total")}</th>
                          <th style={{ padding: "8px 12px", width: 130, textAlign: "start" }}>{t("Status")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.slice(0, 5).map((proc) => {
                          const badge = PROCEDURE_STATUS_BADGES[proc.status] || PROCEDURE_STATUS_BADGES.planned;
                          return (
                            <tr key={proc.id} style={{ borderBottom: "1px solid var(--bg-subtle)" }}>
                              <td style={{ padding: "10px 12px", fontWeight: 600, color: "var(--text-main)" }}>
                                {proc.procedure_name}
                                {proc.description && (
                                  <div style={{ fontSize: 11, fontWeight: 400, color: "var(--text-secondary)" }}>
                                    {proc.description}
                                  </div>
                                )}
                                {proc.appointment_id && (
                                  <div style={{ marginTop: 2 }}>
                                    <span style={{ fontSize: 10, fontWeight: 600, color: "var(--primary)", backgroundColor: "var(--primary-bg)", padding: "1px 6px", borderRadius: 4 }}>
                                      {t("Appt")} #{proc.appointment_id}
                                    </span>
                                  </div>
                                )}
                                {proc.lab_orders && proc.lab_orders.length > 0 && (
                                  <div style={{ marginTop: 3, display: "flex", gap: 4, flexWrap: "wrap" }}>
                                    {proc.lab_orders.map((lo) => {
                                      const lBadge = LAB_STATUS_BADGES[lo.status] || LAB_STATUS_BADGES.draft;
                                      return (
                                        <span
                                          key={lo.id}
                                          style={{
                                            fontSize: 10,
                                            fontWeight: 600,
                                            color: lBadge.color,
                                            backgroundColor: lBadge.bg,
                                            border: `1px solid ${lBadge.border}`,
                                            padding: "1px 6px",
                                            borderRadius: 4,
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 3,
                                          }}
                                          title={`${lo.lab_name} - ${lo.item_name} (${t(lBadge.label)})`}
                                        >
                                          <TestTube className="h-2.5 w-2.5" />
                                          {lo.item_name} ({t(lBadge.label)})
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: "10px 12px", color: "var(--text-secondary)", textAlign: "end" }}>{proc.quantity || 1}x</td>
                              <td style={{ padding: "10px 12px", color: "var(--text-secondary)", textAlign: "end" }}>{money.format(proc.unit_price ?? proc.cost ?? 0)}</td>
                              <td style={{ padding: "10px 12px", fontWeight: 600, color: "var(--text-main)", textAlign: "end" }}>{money.format(proc.total_price ?? (proc.quantity || 1) * (proc.unit_price ?? proc.cost ?? 0))}</td>
                              <td style={{ padding: "10px 12px", textAlign: "start" }}>
                                <span style={{ fontSize: 11, fontWeight: 600, color: badge.color, backgroundColor: badge.bg, border: `1px solid ${badge.border}`, padding: "2px 8px", borderRadius: 999 }}>
                                  {t(badge.label)}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Upcoming Appointment & Financial Highlights */}
            <div className="space-y-6">
              {/* Upcoming Appointment Card */}
              <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 14, padding: 20 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: "0 0 12px", display: "flex", alignItems: "center", gap: 8 }}>
                  <Calendar className="h-4 w-4 text-primary" /> {t("Next Appointment")}
                </h3>
                {appointments_summary.upcoming ? (
                  <div style={{ backgroundColor: "var(--primary-bg)", border: "1px solid var(--primary-border)", borderRadius: 10, padding: 14 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--primary)" }}>
                      {formatDateTime(appointments_summary.upcoming.scheduled_at)}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                      {appointments_summary.upcoming.duration_minutes || 60} {t("mins")} · {appointments_summary.upcoming.dentist_name || plan.dentist_name || t("Assigned Clinician")}
                    </div>
                    {appointments_summary.upcoming.notes && (
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6, fontStyle: "italic" }}>
                        &ldquo;{appointments_summary.upcoming.notes}&rdquo;
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: "14px 0", backgroundColor: "var(--bg-surface)", borderRadius: 10, border: "1px dashed var(--border-color)" }}>
                    <p style={{ color: "var(--text-muted)", fontSize: 13, margin: "0 0 10px" }}>{t("No upcoming appointment scheduled.")}</p>
                    <button
                      onClick={handleOpenAppointmentScheduler}
                      style={{
                        padding: "6px 14px",
                        borderRadius: 6,
                        backgroundColor: "var(--primary)",
                        color: "#fff",
                        border: "none",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      <CalendarPlus className="h-3.5 w-3.5 inline-block me-1" /> {t("Schedule Now")}
                    </button>
                  </div>
                )}
              </div>

              {/* Financial Quick View */}
              <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 14, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                    {t("Financial Breakdown")}
                  </h3>
                  <button
                    onClick={() => setActiveTab("financial")}
                    style={{ background: "none", border: "none", color: "var(--primary)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                  >
                    {t("View Details")} &rarr;
                  </button>
                </div>

                <div className="space-y-2 text-sm">
                  <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-secondary)" }}>
                    <span>{t("Estimated Subtotal")}</span>
                    <span>{money.format(financials.estimated_total || 0)}</span>
                  </div>
                  {financials.discount > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", color: "#B45309" }}>
                      <span>{t("Discount")}</span>
                      <span>-{money.format(financials.discount)}</span>
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: "var(--text-main)", borderTop: "1px solid var(--border-color)", paddingTop: 8 }}>
                    <span>{t("Final Total")}</span>
                    <span>{money.format(financials.final_total || 0)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#059669", fontWeight: 600 }}>
                    <span>{t("Amount Paid")}</span>
                    <span>{money.format(financials.amount_paid || 0)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: (financials.remaining_balance || 0) > 0 ? "#D97706" : "#059669", fontWeight: 700, borderTop: "1px solid var(--border-color)", paddingTop: 8 }}>
                    <span>{t("Remaining Balance")}</span>
                    <span>{money.format(financials.remaining_balance || 0)}</span>
                  </div>
                </div>
              </div>

              {/* Latest Notes Box */}
              <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 14, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <h3 style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                    {t("Clinical Notes")}
                  </h3>
                  <button
                    onClick={() => setActiveTab("notes")}
                    style={{ background: "none", border: "none", color: "var(--primary)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                  >
                    {t("Open Notes")} &rarr;
                  </button>
                </div>
                <div style={{ fontSize: 13, color: "var(--text-secondary)", whiteSpace: "pre-wrap", maxHeight: 120, overflowY: "auto" }}>
                  {plan.notes || t("No notes recorded yet.")}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PROCEDURES */}
        {activeTab === "procedures" && (
          <div className="w-full" style={{ width: "100%", boxSizing: "border-box", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {t("Procedures List")}
                </h3>
                <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "4px 0 0" }}>
                  {t("Track clinical procedures, teeth, progress, and financial estimates for this treatment plan.")}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={openAddProcedureModal}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "9px 16px",
                    borderRadius: 8,
                    backgroundColor: "var(--primary)",
                    color: "#fff",
                    border: "none",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    boxShadow: "var(--shadow-sm)",
                  }}
                >
                  <Plus className="h-4 w-4" /> {t("Add Procedure")}
                </button>
                <button
                  type="button"
                  onClick={handleOpenAppointmentScheduler}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "9px 16px",
                    borderRadius: 8,
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-main)",
                    border: "1px solid var(--border-color)",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <CalendarPlus className="h-4 w-4" /> {t("Schedule Appointment with Procedures")}
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 0", color: "var(--text-muted)" }}>
                <ClipboardList className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <h4 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", margin: "0 0 6px" }}>{t("No procedures planned yet")}</h4>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "0 0 16px" }}>
                  {t("Add individual procedures to this plan or schedule appointments linked to it.")}
                </p>
                <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={openAddProcedureModal}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 18px",
                      borderRadius: 8,
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      border: "none",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <Plus className="h-4 w-4" /> {t("Add Procedure")}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenAppointmentScheduler}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 16px",
                      borderRadius: 8,
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      border: "1px solid var(--border-color)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <CalendarPlus className="h-4 w-4" /> {t("Schedule Appointment")}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-color)", textAlign: "start", color: "var(--text-muted)", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                      <th style={{ padding: "10px 12px", width: 60, textAlign: "start" }}>{t("Order")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Procedure")}</th>
                      <th style={{ padding: "10px 12px", width: 90, textAlign: "end" }}>{t("Qty")}</th>
                      <th style={{ padding: "10px 12px", width: 130, textAlign: "end" }}>{t("Unit Price")}</th>
                      <th style={{ padding: "10px 12px", width: 130, textAlign: "end" }}>{t("Total Price")}</th>
                      <th style={{ padding: "10px 12px", width: 160, textAlign: "start" }}>{t("Status")}</th>
                      <th style={{ padding: "10px 12px", width: 100, textAlign: "end" }}>{t("Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((proc, index) => {
                      const badge = PROCEDURE_STATUS_BADGES[proc.status] || PROCEDURE_STATUS_BADGES.planned;
                      const lineTotal = proc.total_price != null && Number(proc.total_price) > 0
                        ? Number(proc.total_price)
                        : Number(proc.quantity || 1) * Number(proc.unit_price ?? proc.cost ?? 0);

                      const teethList = Array.isArray(proc.tooth_numbers)
                        ? proc.tooth_numbers
                        : typeof proc.tooth_numbers === "string" && proc.tooth_numbers.trim()
                        ? proc.tooth_numbers.split(",").map((s) => s.trim()).filter(Boolean)
                        : [];

                      return (
                        <tr
                          key={proc.id}
                          style={{
                            borderBottom: "1px solid var(--border-color)",
                            backgroundColor: proc.status === "completed" ? "rgba(16, 185, 129, 0.03)" : "transparent",
                          }}
                        >
                          {/* Order & Reorder Controls */}
                          <td style={{ padding: "12px 12px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)", width: 16 }}>{index + 1}</span>
                              <div style={{ display: "flex", flexDirection: "column" }}>
                                <button
                                  onClick={() => handleMoveProcedure(index, "up")}
                                  disabled={index === 0}
                                  style={{
                                    border: "none",
                                    background: "none",
                                    padding: 0,
                                    cursor: index === 0 ? "not-allowed" : "pointer",
                                    color: index === 0 ? "var(--border-color)" : "var(--text-muted)",
                                  }}
                                  title={t("Move up")}
                                >
                                  <MoveUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => handleMoveProcedure(index, "down")}
                                  disabled={index === items.length - 1}
                                  style={{
                                    border: "none",
                                    background: "none",
                                    padding: 0,
                                    cursor: index === items.length - 1 ? "not-allowed" : "pointer",
                                    color: index === items.length - 1 ? "var(--border-color)" : "var(--text-muted)",
                                  }}
                                  title={t("Move down")}
                                >
                                  <MoveDown className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </td>

                          {/* Procedure Name, Description & Tooth Tags */}
                          <td style={{ padding: "12px 12px" }}>
                            <div style={{ fontWeight: 700, color: "var(--text-main)", fontSize: 14 }}>
                              {proc.procedure_name}
                            </div>
                            {proc.description && (
                              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                                {proc.description}
                              </div>
                            )}
                            {teethList.length > 0 && (
                              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                                {teethList.map((tn, i) => (
                                  <span
                                    key={i}
                                    style={{
                                      fontSize: 10,
                                      fontWeight: 700,
                                      color: "var(--text-main)",
                                      backgroundColor: "var(--bg-app)",
                                      border: "1px solid var(--border-color)",
                                      padding: "1px 6px",
                                      borderRadius: 4,
                                    }}
                                  >
                                    Tooth #{String(tn).replace(/^#/, "")}
                                  </span>
                                ))}
                              </div>
                            )}
                            {proc.appointment_id && (
                              <div style={{ marginTop: 4 }}>
                                <span style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: "var(--primary)",
                                  backgroundColor: "var(--primary-bg)",
                                  padding: "2px 7px",
                                  borderRadius: 4,
                                }}>
                                  <Calendar className="h-3 w-3" /> {t("Appointment")} #{proc.appointment_id}
                                </span>
                              </div>
                            )}
                            {proc.lab_orders && proc.lab_orders.length > 0 && (
                              <div style={{ marginTop: 4, display: "flex", gap: 4, flexWrap: "wrap" }}>
                                {proc.lab_orders.map((lo) => {
                                  const lBadge = LAB_STATUS_BADGES[lo.status] || LAB_STATUS_BADGES.draft;
                                  return (
                                    <a
                                      key={lo.id}
                                      href="/labs"
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 4,
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: lBadge.color,
                                        backgroundColor: lBadge.bg,
                                        border: `1px solid ${lBadge.border}`,
                                        padding: "2px 7px",
                                        borderRadius: 4,
                                        textDecoration: "none",
                                      }}
                                      title={`${lo.lab_name} - ${lo.item_name} (${t(lBadge.label)})`}
                                    >
                                      <TestTube className="h-3 w-3" />
                                      {t("Lab")}: {lo.item_name} ({t(lBadge.label)})
                                    </a>
                                  );
                                })}
                              </div>
                            )}
                            {proc.notes && (
                              <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2, fontStyle: "italic" }}>
                                {t("Note:")} {proc.notes}
                              </div>
                            )}
                          </td>

                          {/* Quantity */}
                          <td style={{ padding: "12px 12px", color: "var(--text-main)", fontWeight: 600, textAlign: "end" }}>
                            {proc.quantity || 1}
                          </td>

                          {/* Unit Price */}
                          <td style={{ padding: "12px 12px", color: "var(--text-secondary)", textAlign: "end" }}>
                            {money.format(proc.unit_price ?? proc.cost ?? 0)}
                          </td>

                          {/* Total Price */}
                          <td style={{ padding: "12px 12px", fontWeight: 700, color: "var(--text-main)", textAlign: "end" }}>
                            {money.format(lineTotal)}
                          </td>

                          {/* Status Dropdown/Selector */}
                          <td style={{ padding: "12px 12px", textAlign: "start" }}>
                            <select
                              value={proc.status || "planned"}
                              onChange={(e) => handleProcedureStatusChange(proc.id, e.target.value)}
                              style={{
                                padding: "4px 8px",
                                borderRadius: 6,
                                fontSize: 12,
                                fontWeight: 600,
                                color: badge.color,
                                backgroundColor: badge.bg,
                                border: `1px solid ${badge.border}`,
                                outline: "none",
                                cursor: "pointer",
                              }}
                            >
                              <option value="planned">{t("Planned")}</option>
                              <option value="in_progress">{t("In Progress")}</option>
                              <option value="completed">{t("Completed")}</option>
                              <option value="cancelled">{t("Cancelled")}</option>
                            </select>
                          </td>

                          {/* Actions */}
                          <td style={{ padding: "12px 12px", textAlign: "end" }}>
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                onClick={() => openEditProcedureModal(proc)}
                                style={{
                                  border: "none",
                                  background: "none",
                                  color: "var(--text-secondary)",
                                  cursor: "pointer",
                                  padding: 4,
                                }}
                                title={t("Edit procedure")}
                              >
                                <Edit3 className="h-4 w-4 hover:text-primary" />
                              </button>
                              <button
                                onClick={() => handleDeleteProcedure(proc.id, proc.procedure_name)}
                                style={{
                                  border: "none",
                                  background: "none",
                                  color: "var(--danger)",
                                  cursor: "pointer",
                                  padding: 4,
                                }}
                                title={t("Delete procedure")}
                              >
                                <Trash2 className="h-4 w-4 opacity-70 hover:opacity-100" />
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
          </div>
        )}

        {/* TAB 3: APPOINTMENTS */}
        {activeTab === "appointments" && (
          <div className="w-full" style={{ width: "100%", boxSizing: "border-box", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {t("Linked Appointments")}
                </h3>
                <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "4px 0 0" }}>
                  {t("Appointments linked to this treatment plan. The Appointments module remains the central source of truth.")}
                </p>
              </div>
              <button
                onClick={handleOpenAppointmentScheduler}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 18px",
                  borderRadius: 8,
                  backgroundColor: "var(--primary)",
                  color: "#fff",
                  border: "none",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <CalendarPlus className="h-4 w-4" /> {t("Schedule Appointment")}
              </button>
            </div>

            {appointments.length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 0", color: "var(--text-muted)" }}>
                <Calendar className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <h4 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", margin: "0 0 6px" }}>
                  {t("No appointments scheduled")}
                </h4>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "0 0 16px" }}>
                  {t("Link clinical visits directly to this plan to coordinate patient treatments.")}
                </p>
                <button
                  onClick={handleOpenAppointmentScheduler}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 8,
                    backgroundColor: "var(--primary)",
                    color: "#fff",
                    border: "none",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <CalendarPlus className="h-4 w-4 inline-block me-1" /> {t("Schedule First Appointment")}
                </button>
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-color)", textAlign: "start", color: "var(--text-muted)", fontSize: 12, textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Scheduled Time")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Dentist / Clinician")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Chair")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Duration")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Status")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Notes")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {appointments.map((appt) => (
                      <tr key={appt.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                        <td style={{ padding: "12px 12px", fontWeight: 700, color: "var(--text-main)" }}>
                          {formatDateTime(appt.scheduled_at)}
                        </td>
                        <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                          {appt.dentist_name || plan.dentist_name || "—"}
                        </td>
                        <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                          {appt.chair_name || "—"}
                        </td>
                        <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                          {appt.duration_minutes || 60} {t("min")}
                        </td>
                        <td style={{ padding: "12px 12px" }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "2px 8px",
                              borderRadius: 999,
                              textTransform: "capitalize",
                              backgroundColor: appt.status === "completed" ? "#ECFDF5" : "var(--primary-bg)",
                              color: appt.status === "completed" ? "#059669" : "var(--primary)",
                              border: `1px solid ${appt.status === "completed" ? "#A7F3D0" : "var(--primary-border)"}`,
                            }}
                          >
                            {appt.status}
                          </span>
                        </td>
                        <td style={{ padding: "12px 12px", color: "var(--text-muted)", fontSize: 12 }}>
                          {appt.notes || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: LAB ORDERS */}
        {activeTab === "labs" && (
          <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {t("Lab Orders")} ({lab_orders.length})
                </h3>
                <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "4px 0 0" }}>
                  {t("Track restorations, prosthetics, and dental lab cases linked to this treatment plan.")}
                </p>
              </div>
              <a
                href="/labs"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 18px",
                  borderRadius: 8,
                  backgroundColor: "var(--primary)",
                  color: "#fff",
                  textDecoration: "none",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <TestTube className="h-4 w-4" /> {t("Open Labs Module")}
              </a>
            </div>

            {lab_orders.length === 0 ? (
              <div style={{ textAlign: "center", padding: "48px 0", color: "var(--text-muted)" }}>
                <TestTube className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <h4 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", margin: "0 0 6px" }}>
                  {t("No lab orders linked")}
                </h4>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "0 0 16px" }}>
                  {t("Lab orders created for procedures in this treatment plan will automatically appear here.")}
                </p>
                <a
                  href="/labs"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 16px",
                    borderRadius: 8,
                    backgroundColor: "var(--primary)",
                    color: "#fff",
                    textDecoration: "none",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  <TestTube className="h-4 w-4" /> {t("Go to Labs")}
                </a>
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border-color)", textAlign: "start", color: "var(--text-muted)", fontSize: 12, textTransform: "uppercase" }}>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Order / Restoration")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Dental Lab")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Linked Procedure")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Doctor")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Status")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Patient Fee")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Lab Cost")}</th>
                      <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Date Created")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lab_orders.map((lo) => {
                      const badge = LAB_STATUS_BADGES[lo.status] || LAB_STATUS_BADGES.draft;
                      return (
                        <tr key={lo.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                          <td style={{ padding: "12px 12px" }}>
                            <div style={{ fontWeight: 700, color: "var(--text-main)" }}>
                              {lo.item_name}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                              #{lo.id}
                            </div>
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-main)", fontWeight: 500 }}>
                            {lo.lab_name}
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                            {lo.procedure_name || (lo.procedure_id ? `${t("Procedure")} #${lo.procedure_id}` : "—")}
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                            {lo.doctor_name || "—"}
                          </td>
                          <td style={{ padding: "12px 12px" }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 999,
                                backgroundColor: badge.bg,
                                color: badge.color,
                                border: `1px solid ${badge.border}`,
                              }}
                            >
                              {t(badge.label)}
                            </span>
                          </td>
                          <td style={{ padding: "12px 12px", fontWeight: 600, color: "var(--text-main)", textAlign: "end" }}>
                            {money.format(lo.patient_fee || 0)}
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-secondary)", textAlign: "end" }}>
                            {money.format(lo.cost || 0)}
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-muted)", fontSize: 12 }}>
                            {formatDateTime(lo.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: FINANCIAL */}
        {activeTab === "financial" && (
          <div className="w-full space-y-6" style={{ width: "100%", boxSizing: "border-box" }}>
            {/* Financial Summary Calculation Card */}
            <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                    {t("Financial Summary")}
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "4px 0 0" }}>
                    {t("Estimated total, discount rules, and payment progress sourced from billing records.")}
                  </p>
                </div>
                <button
                  onClick={() => setShowDiscountModal(true)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 14px",
                    borderRadius: 8,
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    color: "var(--text-main)",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <Percent className="h-4 w-4" /> {financials.discount > 0 ? t("Adjust Discount") : t("Apply Discount")}
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div style={{ padding: 16, borderRadius: 12, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    {t("Estimated Total")}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text-main)", marginTop: 6 }}>
                    {money.format(financials.estimated_total || 0)}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    {items.length} {t("generic procedures")}
                  </div>
                </div>

                <div style={{ padding: 16, borderRadius: 12, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    {t("Discount Applied")}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#B45309", marginTop: 6 }}>
                    -{money.format(financials.discount || 0)}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    {financials.discount_type === "percentage" ? `${financials.discount}% rate` : t("Fixed discount")}
                  </div>
                </div>

                <div style={{ padding: 16, borderRadius: 12, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)" }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase" }}>
                    {t("Final Total")}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text-main)", marginTop: 6 }}>
                    {money.format(financials.final_total || 0)}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                    {t("Total billable amount")}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div style={{ padding: 18, borderRadius: 12, backgroundColor: "#ECFDF5", border: "1px solid #A7F3D0" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#059669", textTransform: "uppercase" }}>
                    {t("Amount Paid (Source of Truth)")}
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: "#059669", marginTop: 6 }}>
                    {money.format(financials.amount_paid || 0)}
                  </div>
                  <p style={{ fontSize: 12, color: "#065F46", margin: "6px 0 0", lineHeight: 1.4 }}>
                    {t("Read directly from dental payments linked to invoices for this treatment plan. Payments are strictly processed in the Billing module.")}
                  </p>
                </div>

                <div style={{ padding: 18, borderRadius: 12, backgroundColor: (financials.remaining_balance || 0) > 0 ? "#FFFBEB" : "#ECFDF5", border: `1px solid ${(financials.remaining_balance || 0) > 0 ? "#FDE68A" : "#A7F3D0"}` }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: (financials.remaining_balance || 0) > 0 ? "#D97706" : "#059669", textTransform: "uppercase" }}>
                    {t("Remaining Balance")}
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: (financials.remaining_balance || 0) > 0 ? "#D97706" : "#059669", marginTop: 6 }}>
                    {money.format(financials.remaining_balance || 0)}
                  </div>
                  <p style={{ fontSize: 12, color: (financials.remaining_balance || 0) > 0 ? "#92400E" : "#065F46", margin: "6px 0 0", lineHeight: 1.4 }}>
                    {(financials.remaining_balance || 0) > 0
                      ? t("Outstanding amount across all procedures in this treatment plan.")
                      : t("This treatment plan is completely paid and settled.")}
                  </p>
                </div>
              </div>
            </div>

            {/* Invoices List */}
            <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                    {t("Linked Invoices")} ({invoices.length})
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "4px 0 0" }}>
                    {t("Invoices generated for this treatment plan.")}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <a
                    href={`/financial?new=true&patient_id=${plan.patient_id}&treatment_plan_id=${plan.id}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "8px 12px",
                      borderRadius: 8,
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      color: "var(--text-secondary)",
                      textDecoration: "none",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {t("Open in Financial")}
                  </a>
                  <button
                    type="button"
                    onClick={openCreateInvoiceModal}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 14px",
                      borderRadius: 8,
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      border: "none",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <Plus className="h-4 w-4" /> {t("New Invoice")}
                  </button>
                </div>
              </div>

              {invoices.length === 0 ? (
                <div style={{ textAlign: "center", padding: "32px 0", color: "var(--text-muted)", fontSize: 13 }}>
                  {t("No invoices created for this treatment plan yet.")}
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--border-color)", textAlign: "start", color: "var(--text-muted)", fontSize: 12, textTransform: "uppercase" }}>
                        <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Invoice #")}</th>
                        <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Date")}</th>
                        <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Subtotal")}</th>
                        <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Total")}</th>
                        <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Paid")}</th>
                        <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Status")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                          <td style={{ padding: "12px 12px", fontWeight: 700, color: "var(--primary)", textAlign: "start" }}>
                            <a href={`/financial?invoice_id=${inv.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                              <bdi dir="ltr">{inv.invoice_number || `INV-${inv.id}`}</bdi>
                            </a>
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-secondary)", textAlign: "start" }}>
                            {formatDate(inv.created_at)}
                          </td>
                          <td style={{ padding: "12px 12px", color: "var(--text-secondary)", textAlign: "end" }}>
                            {money.format(inv.subtotal || 0)}
                          </td>
                          <td style={{ padding: "12px 12px", fontWeight: 700, color: "var(--text-main)", textAlign: "end" }}>
                            {money.format(inv.total || 0)}
                          </td>
                          <td style={{ padding: "12px 12px", color: "#059669", fontWeight: 600, textAlign: "end" }}>
                            {money.format(inv.paid_amount || 0)}
                          </td>
                          <td style={{ padding: "12px 12px" }}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 999,
                                textTransform: "capitalize",
                                backgroundColor: inv.status === "paid" ? "#ECFDF5" : "var(--primary-bg)",
                                color: inv.status === "paid" ? "#059669" : "var(--primary)",
                              }}
                            >
                              {inv.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: NOTES */}
        {activeTab === "notes" && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6" style={{ width: "100%", boxSizing: "border-box" }}>
            {/* General Plan Notes */}
            <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                <div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: "0 0 4px" }}>
                    {t("General Treatment Plan Notes")}
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: 0 }}>
                    {t("Comprehensive notes, treatment agreements, or medical prerequisites.")}
                  </p>
                </div>
                {!isEditingNotes && (
                  <button
                    onClick={() => {
                      setGeneralNotes(plan.notes || "");
                      setIsEditingNotes(true);
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "7px 14px",
                      borderRadius: 8,
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      color: "var(--text-main)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <Edit3 className="h-4 w-4" /> {t("Edit General Notes")}
                  </button>
                )}
              </div>

              {isEditingNotes ? (
                <form onSubmit={handleSaveGeneralNotes} className="space-y-3">
                  <textarea
                    rows={8}
                    placeholder={t("Enter general treatment plan notes, patient agreements, or clinical prerequisites...")}
                    value={generalNotes}
                    onChange={(e) => setGeneralNotes(e.target.value)}
                    style={{
                      width: "100%",
                      padding: 12,
                      borderRadius: 8,
                      border: "1px solid var(--primary-border, var(--primary))",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      lineHeight: 1.6,
                      outline: "none",
                      boxSizing: "border-box",
                      resize: "vertical",
                    }}
                  />
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => {
                        setGeneralNotes(plan.notes || "");
                        setIsEditingNotes(false);
                      }}
                      style={{
                        padding: "8px 16px",
                        borderRadius: 8,
                        border: "1px solid var(--border-color)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-main)",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {t("Cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={savingAction}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "8px 20px",
                        borderRadius: 8,
                        border: "none",
                        backgroundColor: "var(--primary)",
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: savingAction ? "not-allowed" : "pointer",
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {savingAction ? t("Saving...") : t("Save Notes")}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div
                    style={{
                      minHeight: 180,
                      padding: 16,
                      borderRadius: 10,
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      fontSize: 14,
                      lineHeight: 1.6,
                      color: plan.notes ? "var(--text-main)" : "var(--text-muted)",
                      whiteSpace: "pre-wrap",
                      fontStyle: plan.notes ? "normal" : "italic",
                    }}
                  >
                    {plan.notes || t("No general notes recorded for this plan yet.")}
                  </div>
                </>
              )}
            </div>

            {/* Doctor Clinical Notes Composer */}
            <div style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
              <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: "0 0 12px" }}>
                {t("Add Timestamped Clinical Note")}
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "0 0 16px" }}>
                {t("Append an immutable timestamped note with the logged-in doctor's name.")}
              </p>
              <form onSubmit={handleAddNote}>
                <textarea
                  rows={6}
                  placeholder={t("Enter clinical observations, progress observations, patient compliance...")}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  style={{
                    width: "100%",
                    padding: 12,
                    borderRadius: 8,
                    border: "1px solid var(--border-color)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-main)",
                    fontSize: 14,
                    outline: "none",
                    boxSizing: "border-box",
                    resize: "vertical",
                  }}
                />
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                  <button
                    type="submit"
                    disabled={savingAction || !newNote.trim()}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "8px 20px",
                      borderRadius: 8,
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      border: "none",
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: savingAction || !newNote.trim() ? "not-allowed" : "pointer",
                      opacity: savingAction || !newNote.trim() ? 0.6 : 1,
                    }}
                  >
                    <Plus className="h-4 w-4" /> {savingAction ? t("Saving...") : t("Add Note")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 6: HISTORY */}
        {activeTab === "history" && (
          <div className="w-full" style={{ width: "100%", boxSizing: "border-box", backgroundColor: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: 16, padding: 24 }}>
            <h3 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-main)", margin: "0 0 6px" }}>
              {t("Audit History Timeline")}
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "0 0 20px" }}>
              {t("Audit trace of status modifications, procedure alterations, financial changes, and clinical notes.")}
            </p>

            {history.length === 0 ? (
              <div style={{ textAlign: "center", padding: "32px 0", color: "var(--text-muted)", fontSize: 13 }}>
                {t("No audit history events recorded yet.")}
              </div>
            ) : (
              <div style={{ position: "relative", paddingInlineStart: 24 }}>
                {/* Timeline vertical bar */}
                <div
                  style={{
                    position: "absolute",
                    top: 8,
                    bottom: 8,
                    left: isRTL ? "auto" : 8,
                    right: isRTL ? 8 : "auto",
                    width: 2,
                    backgroundColor: "var(--border-color)",
                  }}
                />

                <div className="space-y-6">
                  {history.map((ev) => (
                    <div key={ev.id} style={{ position: "relative" }}>
                      {/* Timeline indicator node */}
                      <div
                        style={{
                          position: "absolute",
                          left: isRTL ? "auto" : -20,
                          right: isRTL ? -20 : "auto",
                          top: 4,
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          backgroundColor:
                            ev.change_type === "status_change"
                              ? "var(--primary)"
                              : ev.change_type === "financial_change"
                              ? "#D97706"
                              : ev.change_type === "note_added"
                              ? "#8B5CF6"
                              : "#059669",
                          border: "2px solid var(--bg-card)",
                        }}
                      />

                      <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 10, padding: "12px 16px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main)" }}>
                            {ev.description || ev.change_type}
                          </span>
                          <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                            {formatDateTime(ev.created_at)}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                          {t("Author:")} <span style={{ fontWeight: 600 }}>{ev.user_name || "System"}</span>
                          <span style={{ marginInline: 6 }}>·</span>
                          <span style={{ textTransform: "capitalize", color: "var(--text-muted)" }}>
                            {ev.change_type?.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODAL: Edit Plan Details */}
        {showEditPlanModal && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: 16,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderRadius: 16,
                padding: 24,
                width: "100%",
                maxWidth: 540,
                boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {t("Edit Treatment Plan")}
                </h3>
                <button
                  onClick={() => setShowEditPlanModal(false)}
                  style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)" }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleUpdatePlan} className="space-y-4">
                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Plan Title")} *
                  </label>
                  <input
                    type="text"
                    required
                    value={planForm.title}
                    onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Treating Dentist")}
                  </label>
                  <select
                    value={planForm.dentist_id || ""}
                    onChange={(e) => setPlanForm({ ...planForm, dentist_id: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="">{t("Select Dentist")}</option>
                    {dentists.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.first_name} {d.last_name}{d.role_name ? ` (${d.role_name})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Status")}
                  </label>
                  <select
                    value={planForm.status || "draft"}
                    onChange={(e) => setPlanForm({ ...planForm, status: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="draft">{t("Draft")}</option>
                    <option value="proposed">{t("Proposed")}</option>
                    <option value="approved">{t("Approved")}</option>
                    <option value="completed">{t("Completed")}</option>
                    <option value="cancelled">{t("Cancelled")}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Clinical Objective & Plan Details")}
                  </label>
                  <textarea
                    rows={3}
                    placeholder={t("Treatment goals and clinical objective...")}
                    value={planForm.description}
                    onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("General Notes")}
                  </label>
                  <textarea
                    rows={4}
                    placeholder={t("General treatment notes, patient agreements, or prerequisites...")}
                    value={planForm.notes || ""}
                    onChange={(e) => setPlanForm({ ...planForm, notes: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => setShowEditPlanModal(false)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={savingAction}
                    style={{
                      padding: "8px 20px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: savingAction ? "not-allowed" : "pointer",
                    }}
                  >
                    {savingAction ? t("Saving...") : t("Save Changes")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: Add / Edit Procedure */}
        {showProcedureModal && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: 16,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderRadius: 16,
                padding: 24,
                width: "100%",
                maxWidth: 540,
                boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {editingProcedure ? t("Edit Procedure") : t("Add Procedure")}
                </h3>
                <button
                  onClick={() => setShowProcedureModal(false)}
                  style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)" }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveProcedure} className="space-y-4">

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Procedure Name")} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={t("e.g. Composite Restoration, Root Canal Therapy, Dental Scaling")}
                    value={procedureForm.procedure_name}
                    onChange={(e) => setProcedureForm({ ...procedureForm, procedure_name: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Description / Notes")}
                  </label>
                  <input
                    type="text"
                    placeholder={t("e.g. Anterior tooth, upper quadrant, porcelain fused to metal")}
                    value={procedureForm.description}
                    onChange={(e) => setProcedureForm({ ...procedureForm, description: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Target Teeth (Optional)")}
                  </label>
                  <input
                    type="text"
                    placeholder={t("e.g. 18, 16, 21 or #18, #16")}
                    value={procedureForm.tooth_numbers}
                    onChange={(e) => setProcedureForm({ ...procedureForm, tooth_numbers: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                  <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>
                    {t("Comma-separated tooth numbers, e.g. 18, 17, 16")}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Quantity")}
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={procedureForm.quantity}
                      onChange={(e) => setProcedureForm({ ...procedureForm, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--border-color)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-main)",
                        fontSize: 14,
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Unit Price")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={procedureForm.unit_price}
                      onChange={(e) => setProcedureForm({ ...procedureForm, unit_price: Math.max(0, parseFloat(e.target.value) || 0) })}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--border-color)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-main)",
                        fontSize: 14,
                        outline: "none",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 8, backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{t("Subtotal Calculation:")}</span>
                  <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)" }}>
                    {money.format((procedureForm.quantity || 1) * (procedureForm.unit_price || 0))}
                  </span>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Status")}
                  </label>
                  <select
                    value={procedureForm.status}
                    onChange={(e) => setProcedureForm({ ...procedureForm, status: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="planned">{t("Planned")}</option>
                    <option value="in_progress">{t("In Progress")}</option>
                    <option value="completed">{t("Completed")}</option>
                    <option value="cancelled">{t("Cancelled")}</option>
                  </select>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => setShowProcedureModal(false)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={savingAction}
                    style={{
                      padding: "8px 20px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: savingAction ? "not-allowed" : "pointer",
                    }}
                  >
                    {savingAction ? t("Saving...") : editingProcedure ? t("Update Procedure") : t("Add Procedure")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: Adjust Discount */}
        {showDiscountModal && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: 16,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderRadius: 16,
                padding: 24,
                width: "100%",
                maxWidth: 440,
                boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                  {t("Plan Discount")}
                </h3>
                <button
                  onClick={() => setShowDiscountModal(false)}
                  style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)" }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveDiscount} className="space-y-4">
                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Discount Type")}
                  </label>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      onClick={() => setDiscountForm({ ...discountForm, discount_type: "fixed" })}
                      style={{
                        flex: 1,
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: discountForm.discount_type === "fixed" ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                        backgroundColor: discountForm.discount_type === "fixed" ? "var(--primary-bg)" : "var(--bg-surface)",
                        color: discountForm.discount_type === "fixed" ? "var(--primary)" : "var(--text-main)",
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      {t("Fixed Amount")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountForm({ ...discountForm, discount_type: "percentage" })}
                      style={{
                        flex: 1,
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: discountForm.discount_type === "percentage" ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                        backgroundColor: discountForm.discount_type === "percentage" ? "var(--primary-bg)" : "var(--bg-surface)",
                        color: discountForm.discount_type === "percentage" ? "var(--primary)" : "var(--text-main)",
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      {t("Percentage (%)")}
                    </button>
                  </div>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {discountForm.discount_type === "percentage" ? t("Discount Percentage (%)") : t("Discount Amount")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={discountForm.discount}
                    onChange={(e) => setDiscountForm({ ...discountForm, discount: Math.max(0, parseFloat(e.target.value) || 0) })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => setShowDiscountModal(false)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={savingAction}
                    style={{
                      padding: "8px 20px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: savingAction ? "not-allowed" : "pointer",
                    }}
                  >
                    {savingAction ? t("Saving...") : t("Save Discount")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Create Invoice Modal */}
        {showInvoiceModal && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: 16,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderRadius: 16,
                padding: 24,
                width: "100%",
                maxWidth: 600,
                maxHeight: "90vh",
                overflowY: "auto",
                boxShadow: "0 24px 48px rgba(0,0,0,0.25)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div>
                  <h3 style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)", margin: 0 }}>
                    {t("Create Invoice")}
                  </h3>
                  <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "2px 0 0" }}>
                    {t("Generate billing invoice for patient")} {plan.patient_name}
                  </p>
                </div>
                <button
                  onClick={() => setShowInvoiceModal(false)}
                  style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)" }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateInvoice} className="space-y-4">
                {/* Procedures to Invoice */}
                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8 }}>
                    {t("Select Procedures to Bill")} *
                  </label>
                  <div style={{ border: "1px solid var(--border-color)", borderRadius: 10, overflow: "hidden" }}>
                    {invoiceForm.items.map((it, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          const newItems = [...invoiceForm.items];
                          newItems[idx].selected = !newItems[idx].selected;
                          setInvoiceForm({ ...invoiceForm, items: newItems });
                        }}
                        style={{
                          padding: "10px 14px",
                          borderBottom: idx === invoiceForm.items.length - 1 ? "none" : "1px solid var(--border-color)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          backgroundColor: it.selected ? "var(--primary-bg)" : "var(--bg-surface)",
                          cursor: "pointer",
                          transition: "background-color 0.15s ease",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <input
                            type="checkbox"
                            checked={Boolean(it.selected)}
                            onChange={() => {}}
                            style={{ cursor: "pointer", accentColor: "var(--primary)", width: 16, height: 16 }}
                          />
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text-main)" }}>
                              {it.description}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              {it.quantity}x @ {money.format(it.unit_price)}
                            </div>
                          </div>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text-main)" }}>
                          {money.format((it.quantity || 1) * (it.unit_price || 0))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Financial Summary */}
                <div style={{ backgroundColor: "var(--bg-surface)", padding: 14, borderRadius: 10, border: "1px solid var(--border-color)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--text-secondary)", marginBottom: 6 }}>
                    <span>{t("Subtotal")}</span>
                    <span style={{ fontWeight: 600 }}>{money.format(invoiceSubtotal)}</span>
                  </div>
                  {invoiceDiscountAmount > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#B45309", marginBottom: 6 }}>
                      <span>{t("Discount")}</span>
                      <span>-{money.format(invoiceDiscountAmount)}</span>
                    </div>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 800, color: "var(--text-main)", borderTop: "1px solid var(--border-color)", paddingTop: 8 }}>
                    <span>{t("Invoice Total")}</span>
                    <span style={{ color: "var(--primary)" }}>{money.format(invoiceTotal)}</span>
                  </div>
                </div>

                {/* Optional Notes */}
                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                    {t("Invoice Notes (Optional)")}
                  </label>
                  <input
                    type="text"
                    placeholder={t("e.g. Due upon next visit")}
                    value={invoiceForm.notes}
                    onChange={(e) => setInvoiceForm({ ...invoiceForm, notes: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-main)",
                      fontSize: 14,
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* Actions */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 20 }}>
                  <a
                    href={`/financial?new=true&patient_id=${plan.patient_id}&treatment_plan_id=${plan.id}`}
                    style={{ fontSize: 12, color: "var(--text-secondary)", textDecoration: "underline" }}
                  >
                    {t("Open Full Financial Form →")}
                  </a>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      type="button"
                      onClick={() => setShowInvoiceModal(false)}
                      style={{
                        padding: "8px 16px",
                        borderRadius: 8,
                        border: "1px solid var(--border-color)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-main)",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {t("Cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={savingAction}
                      style={{
                        padding: "8px 20px",
                        borderRadius: 8,
                        border: "none",
                        backgroundColor: "var(--primary)",
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: savingAction ? "not-allowed" : "pointer",
                      }}
                    >
                      {savingAction ? t("Creating...") : t("Create Invoice")}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
