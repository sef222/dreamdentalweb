"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { Button, EmptyState, SearchableSelect } from "@/components/ui";
import { cachedFetch, cacheDelete } from "@/utils/cache";
import {
  normalizeProcedureCatalog,
  expandProcedureSelections,
  optionValueForProcedure,
  optionValueForBundle,
  calculateProcedurePricing,
} from "@/utils/pricing-engine";
import {
  ClipboardList,
  Search,
  X,
  User,
  Calendar,
  ArrowRight,
  Plus,
  Trash2,
  Percent,
  Check,
  ChevronRight,
  ChevronLeft,
  Phone,
  AlertCircle,
  Package,
  CheckCircle2,
  Stethoscope,
  Sparkles,
  Clock,
  TestTube,
} from "lucide-react";

const STATUS_COLORS = {
  draft: "var(--text-secondary)",
  proposed: "#8B5CF6",
  approved: "var(--primary)",
  active: "var(--primary)",
  in_progress: "var(--primary)",
  completed: "#059669",
  cancelled: "var(--danger)",
};

const STATUS_BG = {
  draft: "var(--bg-app)",
  proposed: "#F5F3FF",
  approved: "var(--primary-bg)",
  active: "var(--primary-bg)",
  in_progress: "var(--primary-bg)",
  completed: "#ECFDF5",
  cancelled: "var(--danger-bg)",
};

export default function TreatmentPlansPage() {
  const navigate = useNavigate();
  const money = useCurrency();
  const { language, t, isRTL } = useLanguage();
  const { formatDateTime, formatDate } = useTime();

  // Plans & Filtering
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [planSearch, setPlanSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [patientIdFilter, setPatientIdFilter] = useState(null);

  // Auxiliary data
  const [dentists, setDentists] = useState([]);
  const [chairs, setChairs] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [catalogPricing, setCatalogPricing] = useState([]);
  const [selectedCatalogOptions, setSelectedCatalogOptions] = useState([]);

  // 6-Step Wizard State
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [creating, setCreating] = useState(false);
  const [wizardError, setWizardError] = useState("");

  // Wizard Form State
  const [patientSearch, setPatientSearch] = useState("");
  const [patientResults, setPatientResults] = useState([]);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [planInfo, setPlanInfo] = useState({
    title: "",
    description: "",
    dentist_id: "",
    status: "draft",
  });

  const [procedures, setProcedures] = useState([]);
  const [showCustomProc, setShowCustomProc] = useState(false);
  const [customProcInput, setCustomProcInput] = useState({
    procedure_name: "",
    description: "",
    tooth_numbers: "",
    quantity: 1,
    unit_price: 0,
  });

  const [pricing, setPricing] = useState({
    discount: 0,
    discount_type: "fixed",
    notes: "",
  });

  // First Appointment Form State
  const [scheduleFirstAppt, setScheduleFirstAppt] = useState(false);
  const [firstAppt, setFirstAppt] = useState({
    scheduled_at: "",
    duration_minutes: 30,
    dentist_id: "",
    chair_id: "",
    notes: "",
  });

  // Fetch plans and procedure catalog
  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [plansData, usersData, catalogData, settingsData] = await Promise.all([
        cachedFetch("/api/treatment-plans", 15_000),
        cachedFetch("/api/users", 5 * 60_000).catch(() => ({ users: [] })),
        cachedFetch("/api/procedures/catalog?active_only=true", 60_000).catch(() => ({ templates: [], bundles: [], pricing: [] })),
        cachedFetch("/api/settings", 5 * 60_000).catch(() => ({ chairs: [] })),
      ]);
      setPlans(plansData.plans || []);
      setChairs(settingsData?.chairs || []);
      const allUsers = usersData.users || [];
      const dentistList = allUsers.filter((u) => {
        if (u.is_active === false) return false;
        const role = (u.role_name || u.role || "").toLowerCase();
        return role.includes("dentist") || role.includes("doctor") || role.includes("admin") || role.includes("specialist");
      });
      setDentists(dentistList.length > 0 ? dentistList : allUsers.filter((u) => u.is_active !== false));
      setTemplates(catalogData.templates || []);
      setBundles(catalogData.bundles || []);
      setCatalogPricing(catalogData.pricing || []);
    } catch (e) {
      setError(t("Failed to load treatment plans"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  // Handle URL query parameters (e.g. ?patient_id=123&new=true)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const pid = params.get("patient_id");
    const isNew = params.get("new");

    if (pid) {
      setPatientIdFilter(pid);
      const token = sessionStorage.getItem("dental_token");
      fetch(`/api/patients/${pid}`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d) => {
          if (d.patient) {
            setSelectedPatient(d.patient);
            setPatientSearch(`${d.patient.first_name} ${d.patient.last_name}`);
            if (isNew === "true" || isNew === "1") {
              setShowWizard(true);
              setWizardStep(2);
            }
          }
        })
        .catch(() => {});
    } else if (isNew === "true" || isNew === "1") {
      setShowWizard(true);
    }
  }, []);

  // Normalize catalog for pricing engine
  const catalog = useMemo(() => {
    return normalizeProcedureCatalog(templates, bundles, catalogPricing);
  }, [templates, bundles, catalogPricing]);

  // Options for SearchableSelect
  const catalogSelectOptions = useMemo(() => {
    return [
      ...bundles.map((b) => ({
        value: optionValueForBundle(b.id),
        label: `📦 ${b.name} (${t("Bundle")})`,
      })),
      ...templates.map((tmpl) => ({
        value: optionValueForProcedure(tmpl.id),
        label: `🦷 ${tmpl.name} (${tmpl.estimated_duration_minutes ? tmpl.estimated_duration_minutes + "m · " : ""}${money.format(tmpl.default_cost || tmpl.cost || 0)})`,
      })),
    ];
  }, [bundles, templates, money, t]);

  // Search patients for wizard step 1
  const handleSearchPatients = async (query = "") => {
    setPatientSearch(query);
    setSearchingPatients(true);
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const q = (query || "").trim();
      const url = q ? `/api/patients?search=${encodeURIComponent(q)}&limit=10` : `/api/patients?limit=10`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setPatientResults(data.patients || []);
    } catch (err) {
      console.error(err);
    } finally {
      setSearchingPatients(false);
    }
  };

  // Load initial patients automatically when wizard opens
  useEffect(() => {
    if (showWizard) {
      setWizardError("");
      handleSearchPatients("");
    }
  }, [showWizard]);

  // Filtered plans list
  const filteredPlans = useMemo(() => {
    return plans.filter((plan) => {
      if (statusFilter !== "all" && plan.status !== statusFilter) return false;
      if (patientIdFilter && Number(plan.patient_id) !== Number(patientIdFilter)) return false;
      if (!planSearch.trim()) return true;
      const q = planSearch.toLowerCase().trim();
      const title = (plan.title || "").toLowerCase();
      const patient = (plan.patient_name || "").toLowerCase();
      const fileNum = String(plan.file_number || "").toLowerCase();
      const desc = (plan.description || "").toLowerCase();
      return title.includes(q) || patient.includes(q) || fileNum.includes(q) || desc.includes(q);
    });
  }, [plans, statusFilter, planSearch, patientIdFilter]);

  // Multi-select catalog change handler
  const handleCatalogSelectionChange = (newVals) => {
    setSelectedCatalogOptions(newVals);
    if (!catalog) return;

    // Expand selected catalog items
    const expanded = expandProcedureSelections(newVals, catalog);
    const calculation = calculateProcedurePricing({ items: expanded, catalog, bundles, taxRate: 0 });
    const evaluatedItems = calculation.items;

    // Preserve any existing quantity or price overrides
    const existingMap = new Map();
    procedures.forEach((p) => {
      const key = p.bundle_instance_id ? `${p.bundle_instance_id}:${p.template_id}` : `template:${p.template_id}`;
      if (p.template_id) existingMap.set(key, p);
    });

    const nextCatalogItems = evaluatedItems.map((item, idx) => {
      const key = item.bundle_instance_id ? `${item.bundle_instance_id}:${item.template_id}` : `template:${item.template_id}`;
      const prev = existingMap.get(key);
      const qty = prev?.quantity || item.quantity || 1;
      const unitPrice = prev?.manual_price_override ? prev.unit_price : Number(item.discounted_unit_price ?? item.unit_price ?? item.cost ?? 0);
      return {
        ...item,
        id: item.bundle_instance_id ? `proc_${item.bundle_instance_id}_${item.template_id}_${idx}` : `proc_tmpl_${item.template_id}_${idx}`,
        quantity: qty,
        unit_price: unitPrice,
        total_price: qty * unitPrice,
        status: "planned",
      };
    });

    // Retain custom procedures
    const customItems = procedures.filter((p) => String(p.id).startsWith("custom_"));
    setProcedures([...nextCatalogItems, ...customItems]);
  };

  // Add a custom procedure
  const handleAddCustomProcedure = () => {
    const name = customProcInput.procedure_name.trim();
    if (!name) return;

    // Prevent immediate duplicate procedure with the same name from rapid double-clicks
    const alreadyExists = procedures.some((p) => (p.procedure_name || p.name || "").toLowerCase() === name.toLowerCase());
    if (alreadyExists) {
      setProcedures((prev) =>
        prev.map((p) => {
          if ((p.procedure_name || p.name || "").toLowerCase() === name.toLowerCase()) {
            const newQty = Number(p.quantity || 1) + 1;
            return {
              ...p,
              quantity: newQty,
              total_price: newQty * Number(p.unit_price || 0),
            };
          }
          return p;
        })
      );
      setCustomProcInput({
        procedure_name: "",
        description: "",
        tooth_numbers: "",
        quantity: 1,
        unit_price: 0,
      });
      setShowCustomProc(false);
      return;
    }

    const qty = Math.max(1, Number(customProcInput.quantity || 1));
    const price = Math.max(0, Number(customProcInput.unit_price || 0));
    const total = qty * price;
    setProcedures((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}_${Math.random()}`,
        procedure_name: name,
        description: customProcInput.description.trim(),
        tooth_numbers: customProcInput.tooth_numbers ? customProcInput.tooth_numbers.trim() : "",
        quantity: qty,
        unit_price: price,
        total_price: total,
        cost: price,
        status: "planned",
      },
    ]);
    setCustomProcInput({
      procedure_name: "",
      description: "",
      tooth_numbers: "",
      quantity: 1,
      unit_price: 0,
    });
    setShowCustomProc(false);
  };

  // Remove procedure or bundle
  const handleRemoveProcedure = (idToRemove) => {
    const itemToRemove = procedures.find((p) => p.id === idToRemove);
    if (!itemToRemove) return;

    if (itemToRemove.bundle_instance_id) {
      const bundleOpt = optionValueForBundle(itemToRemove.source_bundle_id);
      const nextOpts = selectedCatalogOptions.filter((v) => v !== bundleOpt);
      handleCatalogSelectionChange(nextOpts);
    } else if (itemToRemove.template_id) {
      const tmplOpt = optionValueForProcedure(itemToRemove.template_id);
      const nextOpts = selectedCatalogOptions.filter((v) => v !== tmplOpt);
      handleCatalogSelectionChange(nextOpts);
    } else {
      setProcedures((prev) => prev.filter((p) => p.id !== idToRemove));
    }
  };

  // Update specific field on procedure
  const handleUpdateProcedureField = (id, field, value) => {
    setProcedures((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const updated = { ...p, [field]: value };
        if (field === "quantity" || field === "unit_price") {
          const q = field === "quantity" ? Math.max(1, Number(value || 1)) : p.quantity;
          const u = field === "unit_price" ? Math.max(0, Number(value || 0)) : p.unit_price;
          updated.quantity = q;
          updated.unit_price = u;
          updated.total_price = q * u;
          updated.manual_price_override = true;
        }
        return updated;
      })
    );
  };

  // Financial calculations in wizard
  const wizardSubtotal = useMemo(() => {
    return procedures.reduce((sum, p) => sum + (Number(p.quantity || 1) * Number(p.unit_price || 0)), 0);
  }, [procedures]);

  const wizardDiscountAmount = useMemo(() => {
    const val = Number(pricing.discount || 0);
    if (pricing.discount_type === "percentage") {
      return Math.min(wizardSubtotal, (wizardSubtotal * val) / 100);
    }
    return Math.min(wizardSubtotal, val);
  }, [wizardSubtotal, pricing.discount, pricing.discount_type]);

  const wizardFinalTotal = useMemo(() => {
    return Math.max(0, wizardSubtotal - wizardDiscountAmount);
  }, [wizardSubtotal, wizardDiscountAmount]);

  // Reset wizard
  const resetWizard = () => {
    setShowWizard(false);
    setWizardStep(1);
    setSelectedPatient(null);
    setPatientSearch("");
    setPatientResults([]);
    setPlanInfo({ title: "", description: "", dentist_id: "", status: "draft" });
    setProcedures([]);
    setSelectedCatalogOptions([]);
    setShowCustomProc(false);
    setCustomProcInput({ procedure_name: "", description: "", quantity: 1, unit_price: 0 });
    setPricing({ discount: 0, discount_type: "fixed", notes: "" });
    setScheduleFirstAppt(false);
    setFirstAppt({
      scheduled_at: "",
      duration_minutes: 30,
      dentist_id: "",
      chair_id: "",
      notes: "",
    });
    setWizardError("");
    setCreating(false);
  };

  // Create Treatment Plan
  const handleCreatePlan = async () => {
    if (!selectedPatient?.id) {
      setWizardError(t("Please select a patient in Step 1"));
      setWizardStep(1);
      return;
    }
    if (!planInfo.title.trim()) {
      setWizardError(t("Please enter a plan title in Step 2"));
      setWizardStep(2);
      return;
    }
    setCreating(true);
    setWizardError("");
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const payload = {
        patient_id: selectedPatient.id,
        dentist_id: planInfo.dentist_id ? parseInt(planInfo.dentist_id, 10) : undefined,
        title: planInfo.title.trim(),
        description: planInfo.description.trim() || undefined,
        status: planInfo.status || "draft",
        estimated_cost: wizardSubtotal,
        discount: wizardDiscountAmount,
        discount_type: pricing.discount_type,
        notes: pricing.notes.trim() || undefined,
        items: procedures.map((p, idx) => {
          const qty = Number(p.quantity || 1);
          const unitPrice = Number(p.discounted_unit_price ?? p.unit_price ?? p.cost ?? 0);
          return {
            template_id: p.template_id || undefined,
            procedure_name: p.procedure_name,
            description: p.description || undefined,
            tooth_numbers: p.tooth_numbers || undefined,
            quantity: qty,
            unit_price: unitPrice,
            total_price: p.total_price != null ? Number(p.total_price) : qty * unitPrice,
            cost: Number(p.cost ?? unitPrice),
            original_unit_price: p.original_unit_price != null ? Number(p.original_unit_price) : unitPrice,
            discounted_unit_price: p.discounted_unit_price != null ? Number(p.discounted_unit_price) : undefined,
            bundle_discount_amount: Number(p.bundle_discount_amount || 0),
            bundle_discount_type: p.bundle_discount_type || undefined,
            source_bundle_id: p.source_bundle_id || undefined,
            source_bundle_name: p.source_bundle_name || undefined,
            bundle_instance_id: p.bundle_instance_id || undefined,
            status: p.status || "planned",
            sort_order: idx + 1,
          };
        }),
        ...(scheduleFirstAppt && firstAppt.scheduled_at ? {
          scheduled_at: firstAppt.scheduled_at,
          duration_minutes: Number(firstAppt.duration_minutes || 30),
          chair_id: firstAppt.chair_id ? parseInt(firstAppt.chair_id, 10) : undefined,
          dentist_id: firstAppt.dentist_id
            ? parseInt(firstAppt.dentist_id, 10)
            : (planInfo.dentist_id ? parseInt(planInfo.dentist_id, 10) : undefined),
          appointment_notes: firstAppt.notes.trim() || undefined,
        } : {}),
      };

      const res = await fetch("/api/treatment-plans", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Failed to create treatment plan");

      cacheDelete("/api/treatment-plans");
      const newPlanId = d.plan?.id || d.id;
      if (newPlanId) {
        navigate(`/treatment-plans/${newPlanId}`);
      } else {
        resetWizard();
        loadPlans();
      }
    } catch (err) {
      setWizardError(err.message || "Failed to create plan");
    } finally {
      setCreating(false);
    }
  };

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen" style={{ fontFamily: "Inter, sans-serif" }}>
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
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <ClipboardList className="h-6 w-6 text-primary" /> {t("Treatment Plans")}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
              {filteredPlans.length} {t("plans logged")}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => setShowWizard(true)}
            icon={<Plus className="h-4 w-4" />}
          >
            {t("New Plan")}
          </Button>
        </div>

        {/* Search & Status Filter Controls Bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 24,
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
                  transition: "all 0.15s ease",
                }}
              >
                {t(sTab.label)}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div style={{ position: "relative", minWidth: 280 }}>
            <input
              type="text"
              placeholder={t("Search plan title, patient name, file #...")}
              value={planSearch}
              onChange={(e) => setPlanSearch(e.target.value)}
              style={{
                width: "100%",
                padding: "8px 14px",
                paddingInlineStart: 36,
                paddingInlineEnd: planSearch ? 32 : 14,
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
                insetInlineStart: 11,
                top: "50%",
                transform: "translateY(-50%)",
                fontSize: 14,
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            >
              <Search className="h-4 w-4" />
            </span>
            {planSearch && (
              <button
                onClick={() => setPlanSearch("")}
                style={{
                  position: "absolute",
                  insetInlineEnd: 10,
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: "var(--text-muted)",
                }}
              >
                <X className="h-4 w-4" />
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

        {/* Patient Filter Active Banner */}
        {patientIdFilter && selectedPatient && (
          <div
            style={{
              backgroundColor: "var(--primary-bg)",
              border: "1px solid var(--primary-border)",
              borderRadius: 8,
              padding: "10px 14px",
              marginBottom: 16,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 13,
              color: "var(--primary)",
            }}
          >
            <span>
              {t("Showing treatment plans for")} <strong>{selectedPatient.first_name} {selectedPatient.last_name}</strong> {selectedPatient.file_number ? `(#${selectedPatient.file_number})` : ""}
            </span>
            <button
              type="button"
              onClick={() => {
                setPatientIdFilter(null);
                if (typeof window !== "undefined") {
                  window.history.replaceState({}, "", "/treatment-plans");
                }
              }}
              style={{
                background: "none",
                border: "none",
                color: "var(--primary)",
                fontWeight: 700,
                cursor: "pointer",
                textDecoration: "underline",
                fontSize: 12,
              }}
            >
              {t("Show all patients")}
            </button>
          </div>
        )}

        {/* Clean, Simple Treatment Plan Cards Grid */}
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
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-primary mb-2" />
              <div>{t("Loading treatment plans...")}</div>
            </div>
          ) : filteredPlans.length === 0 ? (
            <div style={{ gridColumn: "1 / -1" }}>
              <EmptyState
                icon={<ClipboardList className="h-10 w-10 text-muted" />}
                title={t("No Treatment Plans Found")}
                description={
                  planSearch || statusFilter !== "all"
                    ? t("No treatment plans match your search or filter.")
                    : t("No treatment plans logged yet. Click '+ New Plan' to create your first clinical treatment plan.")
                }
              />
            </div>
          ) : (
            filteredPlans.map((plan) => {
              const procCount = plan.procedure_count ?? plan.items?.length ?? 0;
              const completedCount = plan.completed_count ?? 0;
              const progressPct = plan.progress_percent ?? (procCount > 0 ? Math.round((completedCount / procCount) * 100) : 0);
              const apptCount = plan.appointments_count ?? plan.appointments?.length ?? 0;
              const estTotal = plan.total_cost && Number(plan.total_cost) > 0 ? Number(plan.total_cost) : Number(plan.estimated_cost || 0);

              return (
                <div
                  key={plan.id}
                  onClick={() => {
                    navigate(`/treatment-plans/${plan.id}`);
                  }}
                  className="hover-lift"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    border: "1px solid var(--border-color)",
                    borderInlineStart: `4px solid ${STATUS_COLORS[plan.status] || "var(--border-color)"}`,
                    borderRadius: "var(--radius-xl)",
                    boxShadow: "var(--shadow-sm)",
                    padding: 18,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    cursor: "pointer",
                    transition: "all 0.2s ease",
                  }}
                >
                  <div>
                    {/* 1. Plan Title & Status Badge */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
                      <h3
                        style={{
                          fontSize: 15,
                          fontWeight: 700,
                          color: "var(--text-main)",
                          margin: 0,
                          lineHeight: 1.3,
                          overflow: "hidden",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                        }}
                      >
                        {plan.title || t("Untitled Plan")}
                      </h3>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 6,
                          textTransform: "capitalize",
                          whiteSpace: "nowrap",
                          backgroundColor: STATUS_BG[plan.status] || "var(--bg-app)",
                          color: STATUS_COLORS[plan.status] || "var(--text-secondary)",
                        }}
                      >
                        {t(plan.status || "draft")}
                      </span>
                    </div>

                    {/* 2. Patient Name & File # */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
                      <User className="h-3.5 w-3.5 text-muted flex-shrink-0" />
                      <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                        {plan.patient_name || t("Unknown Patient")}
                      </span>
                      {plan.file_number && (
                        <span
                          style={{
                            fontSize: 11,
                            backgroundColor: "var(--primary-bg)",
                            color: "var(--primary)",
                            padding: "1px 6px",
                            borderRadius: 4,
                            fontWeight: 600,
                          }}
                        >
                          #{plan.file_number}
                        </span>
                      )}
                    </div>

                    {/* 3. Procedures & Visual Progress Bar */}
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, marginBottom: 5 }}>
                        <span style={{ color: "var(--text-secondary)", fontWeight: 500 }}>
                          {procCount} {t("procedures")} · {completedCount} {t("completed")}
                        </span>
                        <span style={{ fontWeight: 700, color: progressPct === 100 ? "#059669" : "var(--primary)", fontSize: 11 }}>
                          {progressPct}%
                        </span>
                      </div>
                      <div style={{ height: 6, backgroundColor: "var(--bg-subtle)", borderRadius: 999, overflow: "hidden" }}>
                        <div
                          style={{
                            height: "100%",
                            width: `${progressPct}%`,
                            backgroundColor: progressPct === 100 ? "#059669" : "var(--primary)",
                            borderRadius: 999,
                            transition: "width 0.3s ease",
                          }}
                        />
                      </div>
                    </div>

                    {/* 4. Appointments & Upcoming Appointment */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        backgroundColor: "var(--bg-surface)",
                        padding: "6px 10px",
                        borderRadius: 6,
                        border: "1px solid var(--border-color)",
                        marginBottom: (plan.lab_orders && plan.lab_orders.length > 0) ? 6 : 14,
                      }}
                    >
                      <Calendar className="h-3.5 w-3.5 text-muted flex-shrink-0" />
                      <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {apptCount} {t("appts")} · {plan.upcoming_appointment ? `${t("Next:")} ${formatDate(plan.upcoming_appointment)}` : t("None scheduled")}
                      </span>
                    </div>

                    {/* Lab Orders indicator if present */}
                    {plan.lab_orders && plan.lab_orders.length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 12,
                          color: "#6366F1",
                          backgroundColor: "#EEF2FF",
                          padding: "5px 10px",
                          borderRadius: 6,
                          border: "1px solid #C7D2FE",
                          marginBottom: 14,
                        }}
                      >
                        <TestTube className="h-3.5 w-3.5 flex-shrink-0" />
                        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 600 }}>
                          {plan.lab_orders.length} {t("lab order")}{plan.lab_orders.length > 1 ? "s" : ""}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 5. Estimated Cost & View Details Button */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: 12,
                      borderTop: "1px solid var(--border-color)",
                      marginTop: 4,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--text-muted)", fontWeight: 600 }}>
                        {t("Estimated Cost")}
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "var(--text-main)" }}>
                        {money.format(estTotal)}
                      </div>
                    </div>

                    <a
                      href={`/treatment-plans/${plan.id}`}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "6px 12px",
                        borderRadius: 6,
                        backgroundColor: "var(--primary-bg)",
                        color: "var(--primary)",
                        fontSize: 12,
                        fontWeight: 600,
                        textDecoration: "none",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {t("View Details")} <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 5-STEP "+ NEW PLAN" WIZARD MODAL */}
        {showWizard && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: 16,
              backdropFilter: "blur(2px)",
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-card)",
                borderRadius: 16,
                padding: 24,
                width: "100%",
                maxWidth: 640,
                maxHeight: "90vh",
                overflowY: "auto",
                boxShadow: "0 24px 48px rgba(0,0,0,0.25)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {/* Wizard Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 800, color: "var(--text-main)", margin: 0 }}>
                    {t("Create Treatment Plan")}
                  </h2>
                  <p style={{ fontSize: 12, color: "var(--text-muted)", margin: "2px 0 0" }}>
                    {t("Step")} {wizardStep} {t("of")} 6:{" "}
                    {wizardStep === 1 && t("Select Patient")}
                    {wizardStep === 2 && t("Plan Details")}
                    {wizardStep === 3 && t("Add Procedures")}
                    {wizardStep === 4 && t("Pricing & Discounts")}
                    {wizardStep === 5 && t("First Appointment")}
                    {wizardStep === 6 && t("Review & Create")}
                  </p>
                </div>
                <button
                  onClick={resetWizard}
                  style={{ border: "none", background: "none", cursor: "pointer", color: "var(--text-muted)" }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Progress Steps Indicator */}
              <div style={{ display: "flex", gap: 4, marginBottom: 20 }}>
                {[1, 2, 3, 4, 5, 6].map((stepNum) => (
                  <div
                    key={stepNum}
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 999,
                      backgroundColor: stepNum <= wizardStep ? "var(--primary)" : "var(--bg-subtle)",
                      transition: "background-color 0.2s ease",
                    }}
                  />
                ))}
              </div>

              {/* Wizard Error Banner */}
              {wizardError && (
                <div
                  style={{
                    padding: "10px 14px",
                    borderRadius: 8,
                    backgroundColor: "var(--danger-bg, #FEE2E2)",
                    border: "1px solid var(--danger-border, #FCA5A5)",
                    color: "var(--danger, #DC2626)",
                    fontSize: 13,
                    marginBottom: 16,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <AlertCircle className="h-4 w-4 flex-shrink-0" />
                    <span>{wizardError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setWizardError("")}
                    style={{ border: "none", background: "none", cursor: "pointer", color: "inherit", padding: 0 }}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* STEP 1: PATIENT SELECTION */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Find Patient")} *
                    </label>
                    <div style={{ position: "relative" }}>
                      <input
                        type="text"
                        autoFocus
                        placeholder={t("Type patient name, file number, or phone...")}
                        value={patientSearch}
                        onChange={(e) => handleSearchPatients(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "9px 12px 9px 34px",
                          borderRadius: 8,
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--text-main)",
                          fontSize: 14,
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                      <Search className="h-4 w-4 text-muted absolute left-3 top-3 pointer-events-none" />
                    </div>
                  </div>

                  {/* Selected Patient Highlight */}
                  {selectedPatient && (
                    <div
                      style={{
                        padding: 14,
                        borderRadius: 10,
                        backgroundColor: "var(--primary-bg)",
                        border: "1px solid var(--primary-border)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: "50%",
                            backgroundColor: "var(--primary)",
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 700,
                            fontSize: 14,
                          }}
                        >
                          {selectedPatient.first_name?.[0]}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, color: "var(--primary)", fontSize: 14 }}>
                            {selectedPatient.first_name} {selectedPatient.last_name}
                            {selectedPatient.file_number && (
                              <span style={{ fontSize: 11, marginInlineStart: 6, opacity: 0.8 }}>
                                #{selectedPatient.file_number}
                              </span>
                            )}
                          </div>
                          {selectedPatient.primary_phone && (
                            <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                              <Phone className="h-3 w-3 inline-block me-1" /> {selectedPatient.primary_phone}
                            </div>
                          )}
                        </div>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--primary)", display: "flex", alignItems: "center", gap: 4 }}>
                        <Check className="h-4 w-4" /> {t("Selected")}
                      </span>
                    </div>
                  )}

                  {/* Search Results List */}
                  {searchingPatients ? (
                    <div style={{ textAlign: "center", padding: 16, color: "var(--text-muted)", fontSize: 13 }}>
                      {t("Searching patients...")}
                    </div>
                  ) : patientResults.length > 0 ? (
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", marginBottom: 6, textTransform: "uppercase" }}>
                        {patientSearch.trim() ? t("Search Results") : t("Select Patient")}
                      </div>
                      <div style={{ border: "1px solid var(--border-color)", borderRadius: 10, maxHeight: 200, overflowY: "auto" }}>
                        {patientResults.map((p) => (
                          <div
                            key={p.id}
                            onClick={() => setSelectedPatient(p)}
                            style={{
                              padding: "10px 14px",
                              borderBottom: "1px solid var(--bg-subtle)",
                              cursor: "pointer",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              backgroundColor: selectedPatient?.id === p.id ? "var(--primary-bg)" : "transparent",
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text-main)" }}>
                                {p.first_name} {p.last_name}
                                {p.file_number && (
                                  <span style={{ fontSize: 11, color: "var(--text-muted)", marginInlineStart: 6 }}>
                                    #{p.file_number}
                                  </span>
                                )}
                              </div>
                              {p.primary_phone && (
                                <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
                                  {p.primary_phone}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              style={{
                                padding: "4px 10px",
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 600,
                                backgroundColor: selectedPatient?.id === p.id ? "var(--primary)" : "var(--bg-surface)",
                                color: selectedPatient?.id === p.id ? "#fff" : "var(--text-main)",
                                border: "1px solid var(--border-color)",
                              }}
                            >
                              {selectedPatient?.id === p.id ? t("Selected") : t("Select")}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : patientSearch.trim() ? (
                    <div style={{ textAlign: "center", padding: 16, color: "var(--text-muted)", fontSize: 13 }}>
                      {t("No patients found matching your search.")}
                    </div>
                  ) : (
                    <div style={{ textAlign: "center", padding: 16, color: "var(--text-muted)", fontSize: 13 }}>
                      {t("No patients found in system.")}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: PLAN INFORMATION */}
              {wizardStep === 2 && (
                <div className="space-y-4">
                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Plan Title")} *
                    </label>
                    <input
                      type="text"
                      autoFocus
                      required
                      placeholder={t("e.g. Comprehensive Restoration, Periodontal Therapy, Smile Makeover")}
                      value={planInfo.title}
                      onChange={(e) => setPlanInfo({ ...planInfo, title: e.target.value })}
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
                      value={planInfo.dentist_id}
                      onChange={(e) => setPlanInfo({ ...planInfo, dentist_id: e.target.value })}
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
                      {t("Initial Status")}
                    </label>
                    <select
                      value={planInfo.status}
                      onChange={(e) => setPlanInfo({ ...planInfo, status: e.target.value })}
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
                    </select>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Clinical Objective / Description")}
                    </label>
                    <textarea
                      rows={3}
                      placeholder={t("Enter high-level treatment goals or patient specific requirements...")}
                      value={planInfo.description}
                      onChange={(e) => setPlanInfo({ ...planInfo, description: e.target.value })}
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
              )}

              {/* STEP 3: ADD PROCEDURES */}
              {wizardStep === 3 && (
                <div className="space-y-4">
                  {/* Step Header & Info */}
                  <div
                    style={{
                      padding: "12px 14px",
                      backgroundColor: "var(--primary-bg)",
                      border: "1px solid var(--primary-border)",
                      borderRadius: 10,
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <Stethoscope className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)" }}>
                        {t("Planned Procedures (Optional)")}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                        {t("Select procedures or bundles from your clinic catalog now, or schedule them within appointments later.")}
                      </div>
                    </div>
                  </div>

                  {/* Catalog Multi-Select Search */}
                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("Procedure Catalog & Bundles")}
                    </label>
                    <SearchableSelect
                      isMulti
                      options={catalogSelectOptions}
                      value={selectedCatalogOptions}
                      onChange={handleCatalogSelectionChange}
                      placeholder={t("Search catalog procedures or bundles...")}
                    />
                  </div>

                  {/* Custom Procedure Toggle & Form */}
                  <div style={{ display: "flex", justifyContent: "flex-end" }}>
                    <button
                      type="button"
                      onClick={() => setShowCustomProc(!showCustomProc)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--primary)",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        padding: "2px 6px",
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {showCustomProc ? t("Hide Custom Procedure Form") : t("Add Custom Procedure")}
                    </button>
                  </div>

                  {showCustomProc && (
                    <div
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--border-color)",
                        borderRadius: 10,
                        padding: 14,
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main)", marginBottom: 10 }}>
                        {t("Custom Procedure Details")}
                      </div>
                      <div className="mb-3">
                        <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                          {t("Procedure Name")} *
                        </label>
                        <input
                          type="text"
                          placeholder={t("e.g. Specialized Splinting")}
                          value={customProcInput.procedure_name}
                          onChange={(e) => setCustomProcInput({ ...customProcInput, procedure_name: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "7px 10px",
                            borderRadius: 6,
                            border: "1px solid var(--border-color)",
                            backgroundColor: "var(--bg-card)",
                            color: "var(--text-main)",
                            fontSize: 13,
                            outline: "none",
                            boxSizing: "border-box",
                          }}
                        />
                      </div>

                      <div className="mb-3">
                        <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                          {t("Target Teeth (Optional)")}
                        </label>
                        <input
                          type="text"
                          placeholder={t("e.g. 18, 16, 21 or #18, #16")}
                          value={customProcInput.tooth_numbers}
                          onChange={(e) => setCustomProcInput({ ...customProcInput, tooth_numbers: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "7px 10px",
                            borderRadius: 6,
                            border: "1px solid var(--border-color)",
                            backgroundColor: "var(--bg-card)",
                            color: "var(--text-main)",
                            fontSize: 13,
                            outline: "none",
                            boxSizing: "border-box",
                          }}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-3 mb-3">
                        <div>
                          <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                            {t("Quantity")}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={customProcInput.quantity}
                            onChange={(e) => setCustomProcInput({ ...customProcInput, quantity: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                            style={{
                              width: "100%",
                              padding: "7px 10px",
                              borderRadius: 6,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-card)",
                              color: "var(--text-main)",
                              fontSize: 13,
                              outline: "none",
                              boxSizing: "border-box",
                            }}
                          />
                        </div>
                        <div>
                          <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                            {t("Unit Price")}
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={customProcInput.unit_price}
                            onChange={(e) => setCustomProcInput({ ...customProcInput, unit_price: Math.max(0, parseFloat(e.target.value) || 0) })}
                            style={{
                              width: "100%",
                              padding: "7px 10px",
                              borderRadius: 6,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-card)",
                              color: "var(--text-main)",
                              fontSize: 13,
                              outline: "none",
                              boxSizing: "border-box",
                            }}
                          />
                        </div>
                        <div>
                          <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "var(--text-muted)", marginBottom: 4 }}>
                            {t("Total")}
                          </label>
                          <div
                            style={{
                              padding: "7px 10px",
                              fontSize: 13,
                              fontWeight: 700,
                              color: "var(--text-main)",
                              backgroundColor: "var(--bg-card)",
                              borderRadius: 6,
                              border: "1px solid var(--border-color)",
                            }}
                          >
                            {money.format((customProcInput.quantity || 1) * (customProcInput.unit_price || 0))}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => setShowCustomProc(false)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 6,
                            border: "1px solid var(--border-color)",
                            background: "var(--bg-card)",
                            color: "var(--text-main)",
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                        >
                          {t("Cancel")}
                        </button>
                        <button
                          type="button"
                          onClick={handleAddCustomProcedure}
                          disabled={!customProcInput.procedure_name.trim()}
                          style={{
                            padding: "6px 14px",
                            borderRadius: 6,
                            border: "none",
                            backgroundColor: "var(--primary)",
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: !customProcInput.procedure_name.trim() ? "not-allowed" : "pointer",
                            opacity: !customProcInput.procedure_name.trim() ? 0.6 : 1,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {t("Add Procedure")}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Planned Procedures List */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-main)" }}>
                        {t("Selected Procedures")} ({procedures.length})
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary)" }}>
                        {t("Subtotal:")} {money.format(wizardSubtotal)}
                      </span>
                    </div>

                    {procedures.length === 0 ? (
                      <div
                        style={{
                          textAlign: "center",
                          padding: "28px 16px",
                          color: "var(--text-muted)",
                          fontSize: 13,
                          border: "1px dashed var(--border-color)",
                          borderRadius: 10,
                          backgroundColor: "var(--bg-surface)",
                        }}
                      >
                        <Stethoscope className="h-8 w-8 mx-auto mb-2 opacity-40 text-primary" />
                        <div style={{ fontWeight: 600, color: "var(--text-main)", marginBottom: 4 }}>
                          {t("No procedures added yet")}
                        </div>
                        <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)" }}>
                          {t("You can select catalog procedures above or skip to the next step. Procedures can always be added via appointments.")}
                        </p>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto", paddingRight: 2 }}>
                        {(() => {
                          const groups = new Map();
                          procedures.forEach((item) => {
                            const key = item.bundle_instance_id || "standalone";
                            if (!groups.has(key)) groups.set(key, []);
                            groups.get(key).push(item);
                          });

                          return Array.from(groups.entries()).map(([key, groupItems]) => {
                            if (key === "standalone") {
                              return groupItems.map((item) => {
                                const unitPrice = Number(item.unit_price ?? item.cost ?? 0);
                                const total = Number(item.total_price ?? (item.quantity * unitPrice));
                                return (
                                  <div
                                    key={item.id}
                                    style={{
                                      padding: "10px 12px",
                                      borderRadius: 8,
                                      border: "1px solid var(--border-color)",
                                      backgroundColor: "var(--bg-surface)",
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      gap: 10,
                                    }}
                                  >
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                      <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text-main)" }}>
                                        {item.procedure_name}
                                      </div>
                                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                          {item.quantity}x @ {money.format(unitPrice)}
                                        </span>
                                      </div>
                                    </div>

                                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                      <span style={{ fontWeight: 700, fontSize: 13, color: "var(--text-main)" }}>
                                        {money.format(total)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveProcedure(item.id)}
                                        style={{ border: "none", background: "none", color: "var(--danger)", cursor: "pointer", padding: 4 }}
                                      >
                                        <Trash2 className="h-4 w-4 opacity-70 hover:opacity-100" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              });
                            }

                            // Bundle group
                            const first = groupItems[0];
                            const bundleTotal = groupItems.reduce(
                              (sum, it) => sum + Number(it.discounted_unit_price ?? it.unit_price ?? it.cost ?? 0) * Number(it.quantity || 1),
                              0
                            );

                            return (
                              <div
                                key={`bundle-${key}`}
                                style={{
                                  border: "1px solid #BBF7D0",
                                  borderRadius: 8,
                                  overflow: "hidden",
                                  backgroundColor: "var(--bg-surface)",
                                }}
                              >
                                <div
                                  style={{
                                    backgroundColor: "#F0FDF4",
                                    padding: "8px 12px",
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                  }}
                                >
                                  <div style={{ fontWeight: 700, fontSize: 13, color: "#166534", display: "flex", alignItems: "center", gap: 6 }}>
                                    <Package className="h-4 w-4" /> {first.source_bundle_name || t("Procedure Bundle")}
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <span style={{ fontSize: 11, fontWeight: 700, color: "#15803D", display: "flex", alignItems: "center", gap: 4 }}>
                                      <CheckCircle2 className="h-3.5 w-3.5" /> {t("Bundle Discount Applied")}
                                    </span>
                                    <span style={{ fontWeight: 800, fontSize: 13, color: "#166534" }}>
                                      {money.format(bundleTotal)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveProcedure(first.id)}
                                      style={{ border: "none", background: "none", color: "var(--danger)", cursor: "pointer", padding: 2 }}
                                    >
                                      <Trash2 className="h-4 w-4 opacity-70 hover:opacity-100" />
                                    </button>
                                  </div>
                                </div>
                                <div style={{ padding: "8px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                                  {groupItems.map((item) => {
                                    const displayPrice = Number(item.discounted_unit_price ?? item.unit_price ?? item.cost ?? 0);
                                    const origPrice = Number(item.original_unit_price ?? item.unit_price ?? item.cost ?? 0);
                                    const hasDiscount = item.discounted_unit_price != null && displayPrice < origPrice;
                                    return (
                                      <div
                                        key={item.id}
                                        style={{
                                          display: "flex",
                                          justifyContent: "space-between",
                                          alignItems: "center",
                                          fontSize: 12,
                                          borderBottom: "1px solid var(--bg-subtle)",
                                          paddingBottom: 4,
                                        }}
                                      >
                                        <div style={{ flex: 1 }}>
                                          <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                                            {item.procedure_name}
                                          </div>
                                          {hasDiscount && (
                                            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                                              <span style={{ fontSize: 11, color: "var(--text-muted)", textDecoration: "line-through" }}>
                                                {money.format(origPrice)}
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                        <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                                          {money.format(displayPrice * Number(item.quantity || 1))}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: PRICING & DISCOUNTS */}
              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div style={{ backgroundColor: "var(--bg-surface)", padding: 16, borderRadius: 10, border: "1px solid var(--border-color)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-secondary)", fontSize: 14 }}>
                      <span>{t("Estimated Subtotal")}</span>
                      <span style={{ fontWeight: 600 }}>{money.format(wizardSubtotal)}</span>
                    </div>

                    <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--border-color)" }}>
                      <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                        {t("Apply Discount (Optional)")}
                      </label>
                      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                        <button
                          type="button"
                          onClick={() => setPricing({ ...pricing, discount_type: "fixed" })}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            border: pricing.discount_type === "fixed" ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                            backgroundColor: pricing.discount_type === "fixed" ? "var(--primary-bg)" : "var(--bg-card)",
                            color: pricing.discount_type === "fixed" ? "var(--primary)" : "var(--text-main)",
                            cursor: "pointer",
                          }}
                        >
                          {t("Fixed Amount")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPricing({ ...pricing, discount_type: "percentage" })}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 600,
                            border: pricing.discount_type === "percentage" ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                            backgroundColor: pricing.discount_type === "percentage" ? "var(--primary-bg)" : "var(--bg-card)",
                            color: pricing.discount_type === "percentage" ? "var(--primary)" : "var(--text-main)",
                            cursor: "pointer",
                          }}
                        >
                          {t("Percentage (%)")}
                        </button>
                      </div>

                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder={pricing.discount_type === "percentage" ? t("e.g. 10%") : t("e.g. 200")}
                        value={pricing.discount}
                        onChange={(e) => setPricing({ ...pricing, discount: Math.max(0, parseFloat(e.target.value) || 0) })}
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          borderRadius: 8,
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-card)",
                          color: "var(--text-main)",
                          fontSize: 14,
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>

                    <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)" }}>{t("Final Total")}</span>
                      <span style={{ fontSize: 20, fontWeight: 800, color: "var(--primary)" }}>
                        {money.format(wizardFinalTotal)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {t("General Notes")}
                    </label>
                    <textarea
                      rows={3}
                      placeholder={t("Enter payment agreement, financing conditions, or patient notes...")}
                      value={pricing.notes}
                      onChange={(e) => setPricing({ ...pricing, notes: e.target.value })}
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
              )}

              {/* STEP 5: FIRST APPOINTMENT */}
              {wizardStep === 5 && (
                <div className="space-y-4">
                  {/* Scheduling toggle card */}
                  <div
                    onClick={() => setScheduleFirstAppt(!scheduleFirstAppt)}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: 16,
                      borderRadius: 12,
                      border: scheduleFirstAppt ? "2px solid var(--primary)" : "1px solid var(--border-color)",
                      backgroundColor: scheduleFirstAppt ? "var(--primary-subtle, rgba(37, 99, 235, 0.05))" : "var(--bg-surface)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={scheduleFirstAppt}
                      onChange={(e) => setScheduleFirstAppt(e.target.checked)}
                      style={{ marginTop: 3, width: 18, height: 18, cursor: "pointer", accentColor: "var(--primary)" }}
                    />
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-main)" }}>
                        {t("Schedule First Appointment Now")}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                        {t("Immediately link this plan to a newly scheduled appointment and attach its procedures.")}
                      </div>
                    </div>
                  </div>

                  {scheduleFirstAppt ? (
                    <div
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        border: "1px solid var(--border-color)",
                        backgroundColor: "var(--bg-surface)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 14,
                      }}
                    >
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                        <div>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                            {t("Date & Time")} <span style={{ color: "#EF4444" }}>*</span>
                          </label>
                          <input
                            type="datetime-local"
                            value={firstAppt.scheduled_at}
                            onChange={(e) => setFirstAppt({ ...firstAppt, scheduled_at: e.target.value })}
                            style={{
                              width: "100%",
                              padding: "8px 12px",
                              borderRadius: 8,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-app)",
                              color: "var(--text-main)",
                              fontSize: 13,
                              outline: "none",
                              boxSizing: "border-box",
                            }}
                          />
                        </div>

                        <div>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                            {t("Duration (Minutes)")}
                          </label>
                          <select
                            value={firstAppt.duration_minutes}
                            onChange={(e) => setFirstAppt({ ...firstAppt, duration_minutes: Number(e.target.value) })}
                            style={{
                              width: "100%",
                              padding: "8px 12px",
                              borderRadius: 8,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-app)",
                              color: "var(--text-main)",
                              fontSize: 13,
                              outline: "none",
                              boxSizing: "border-box",
                            }}
                          >
                            <option value={15}>15 {t("min")}</option>
                            <option value={30}>30 {t("min")}</option>
                            <option value={45}>45 {t("min")}</option>
                            <option value={60}>60 {t("min (1 hour)")}</option>
                            <option value={90}>90 {t("min (1.5 hours)")}</option>
                            <option value={120}>120 {t("min (2 hours)")}</option>
                          </select>
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                        <div>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                            {t("Dentist / Doctor")}
                          </label>
                          <select
                            value={firstAppt.dentist_id || planInfo.dentist_id || ""}
                            onChange={(e) => setFirstAppt({ ...firstAppt, dentist_id: e.target.value })}
                            style={{
                              width: "100%",
                              padding: "8px 12px",
                              borderRadius: 8,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-app)",
                              color: "var(--text-main)",
                              fontSize: 13,
                              outline: "none",
                              boxSizing: "border-box",
                            }}
                          >
                            <option value="">{t("Select Dentist (or default to plan)")}</option>
                            {dentists.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name || d.username || d.email} {d.specialty ? `(${d.specialty})` : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                            {t("Dental Chair / Operatory")}
                          </label>
                          <select
                            value={firstAppt.chair_id}
                            onChange={(e) => setFirstAppt({ ...firstAppt, chair_id: e.target.value })}
                            style={{
                              width: "100%",
                              padding: "8px 12px",
                              borderRadius: 8,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-app)",
                              color: "var(--text-main)",
                              fontSize: 13,
                              outline: "none",
                              boxSizing: "border-box",
                            }}
                          >
                            <option value="">{t("Select Chair / Room")}</option>
                            {chairs.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name || c.chair_number} {c.room_name ? `(${c.room_name})` : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label style={{ display: "block", fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                          {t("Appointment Notes / Chief Concern")}
                        </label>
                        <input
                          type="text"
                          placeholder={t("e.g., Initial consultation, preparation for procedure 1...")}
                          value={firstAppt.notes}
                          onChange={(e) => setFirstAppt({ ...firstAppt, notes: e.target.value })}
                          style={{
                            width: "100%",
                            padding: "8px 12px",
                            borderRadius: 8,
                            border: "1px solid var(--border-color)",
                            backgroundColor: "var(--bg-app)",
                            color: "var(--text-main)",
                            fontSize: 13,
                            outline: "none",
                            boxSizing: "border-box",
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: 24,
                        borderRadius: 12,
                        border: "1px dashed var(--border-color)",
                        textAlign: "center",
                        backgroundColor: "var(--bg-surface)",
                      }}
                    >
                      <Calendar className="h-8 w-8" style={{ margin: "0 auto 8px", color: "var(--text-muted)", opacity: 0.6 }} />
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)", marginBottom: 4 }}>
                        {t("No first appointment will be scheduled")}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {t("You can create and link appointments to this treatment plan at any time later.")}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 6: REVIEW & CREATE */}
              {wizardStep === 6 && (
                <div className="space-y-4">
                  <div style={{ backgroundColor: "var(--bg-surface)", padding: 16, borderRadius: 12, border: "1px solid var(--border-color)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <div>
                        <h4 style={{ fontSize: 16, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
                          {planInfo.title}
                        </h4>
                        <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
                          {selectedPatient?.first_name} {selectedPatient?.last_name}
                          {selectedPatient?.file_number && ` (#${selectedPatient.file_number})`}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 6,
                          textTransform: "capitalize",
                          backgroundColor: STATUS_BG[planInfo.status] || "var(--bg-app)",
                          color: STATUS_COLORS[planInfo.status] || "var(--text-main)",
                        }}
                      >
                        {t(planInfo.status)}
                      </span>
                    </div>

                    {planInfo.description && (
                      <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "0 0 12px", fontStyle: "italic" }}>
                        &ldquo;{planInfo.description}&rdquo;
                      </p>
                    )}

                    {/* Procedures Summary Table */}
                    <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: 10, marginBottom: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 6 }}>
                        {t("Procedures")} ({procedures.length})
                      </div>
                      {procedures.length === 0 ? (
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{t("No procedures specified.")}</div>
                      ) : (
                        <div className="space-y-1">
                          {procedures.map((p, idx) => (
                            <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                              <span style={{ color: "var(--text-main)" }}>
                                {p.quantity}x {p.procedure_name}
                              </span>
                              <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                                {money.format(p.total_price)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* First Appointment Summary */}
                    <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: 10, marginBottom: 12 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 6 }}>
                        {t("First Appointment")}
                      </div>
                      {scheduleFirstAppt && firstAppt.scheduled_at ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-main)" }}>
                          <Calendar className="h-4 w-4" style={{ color: "var(--primary)" }} />
                          <span>
                            {new Date(firstAppt.scheduled_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                            {" • "}{firstAppt.duration_minutes || 30} {t("min")}
                            {firstAppt.chair_id && chairs.find((c) => String(c.id) === String(firstAppt.chair_id)) && ` • ${chairs.find((c) => String(c.id) === String(firstAppt.chair_id)).name}`}
                          </span>
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{t("None scheduled (can be scheduled later)")}</div>
                      )}
                    </div>

                    {/* Financial Summary */}
                    <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-secondary)", marginBottom: 4 }}>
                        <span>{t("Estimated Subtotal")}</span>
                        <span>{money.format(wizardSubtotal)}</span>
                      </div>
                      {wizardDiscountAmount > 0 && (
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#B45309", marginBottom: 4 }}>
                          <span>{t("Discount")}</span>
                          <span>-{money.format(wizardDiscountAmount)}</span>
                        </div>
                      )}
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 800, color: "var(--text-main)", borderTop: "1px solid var(--border-color)", paddingTop: 6 }}>
                        <span>{t("Final Total")}</span>
                        <span>{money.format(wizardFinalTotal)}</span>
                      </div>
                    </div>
                  </div>

                  <div style={{ fontSize: 12, color: "var(--text-muted)", textAlign: "center" }}>
                    {t("Upon creation, you will be redirected to the full Treatment Plan detail page.")}
                  </div>
                </div>
              )}

              {/* Wizard Action Footer Navigation */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 24,
                  paddingTop: 16,
                  borderTop: "1px solid var(--border-color)",
                }}
              >
                {wizardStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWizardError("");
                      setWizardStep(wizardStep - 1);
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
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
                    <ChevronLeft className="h-4 w-4" /> {t("Back")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetWizard}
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
                )}

                {wizardStep < 6 ? (
                  <button
                    type="button"
                    disabled={
                      (wizardStep === 1 && !selectedPatient) ||
                      (wizardStep === 2 && !planInfo.title.trim()) ||
                      (wizardStep === 5 && scheduleFirstAppt && !firstAppt.scheduled_at)
                    }
                    onClick={() => {
                      if (wizardStep === 5 && scheduleFirstAppt && !firstAppt.scheduled_at) {
                        setWizardError(t("Please select a date and time for the first appointment, or uncheck the scheduling box."));
                        return;
                      }
                      setWizardError("");
                      setWizardStep(wizardStep + 1);
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "8px 20px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor:
                        (wizardStep === 1 && !selectedPatient) ||
                        (wizardStep === 2 && !planInfo.title.trim()) ||
                        (wizardStep === 5 && scheduleFirstAppt && !firstAppt.scheduled_at)
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        (wizardStep === 1 && !selectedPatient) ||
                        (wizardStep === 2 && !planInfo.title.trim()) ||
                        (wizardStep === 5 && scheduleFirstAppt && !firstAppt.scheduled_at)
                          ? 0.6
                          : 1,
                    }}
                  >
                    {t("Next")} <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={creating}
                    onClick={handleCreatePlan}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "9px 24px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: "var(--primary)",
                      color: "#fff",
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: creating ? "not-allowed" : "pointer",
                      boxShadow: "var(--shadow-md)",
                    }}
                  >
                    <Check className="h-4 w-4" />
                    {creating
                      ? t("Creating Plan...")
                      : scheduleFirstAppt && firstAppt.scheduled_at
                      ? t("Create Plan & Schedule Appointment")
                      : t("Create Treatment Plan")}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
