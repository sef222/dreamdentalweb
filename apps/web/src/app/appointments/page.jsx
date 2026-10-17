"use client";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import AppLayout from "@/components/AppLayout";
import { Card, Badge, Button, Input, Select, SearchableSelect } from "@/components/ui";
import { useCachedFetch, cachedFetch, invalidateCache } from "@/utils/cache";
import { useLanguage } from "@/utils/useLanguage";
import { useCurrency } from "@/utils/currency";
import {
  Calendar,
  Clock,
  User,
  UserCog,
  Armchair,
  FileText,
  ClipboardList,
  Trash2,
  TestTube,
  Pencil,
  CircleDollarSign,
  Phone,
  X,
  Package,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { CustomToothIcon } from "@/components/CustomToothIcon";
import InsufficientMaterialsModal from "@/components/InsufficientMaterialsModal";
import AppointmentSupplyTriageModal from "@/components/AppointmentSupplyTriageModal";
import {
  normalizeProcedureCatalog,
  expandProcedureSelections,
  optionValueForProcedure,
  optionValueForBundle,
  calculateProcedurePricing
} from "@/utils/pricing-engine";
import { parseWorkingHours, getAppointmentTimeMinutes } from "@/utils/working-hours";
import { useTime } from "@/utils/useTime";
import {
  utcToLocalDatetimeInput,
  localDatetimeToUtcIso,
  getHourInTimezone,
  isSameDay,
} from "@/utils/time";

import { StatusPickerPill, STATUS_COLORS, STATUS_BG, STATUS_LABELS } from "@/components/StatusPickerPill";
export { StatusPickerPill };

function formatTime(value, locale = "en-US", timezone = "Africa/Cairo") {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timezone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch (e) {
    return date.toLocaleTimeString(locale, {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }
}

function formatHour(hour, locale = "en-US", timezone = "Africa/Cairo") {
  const h = hour % 24;
  const dummyIso = `2026-01-01T${String(h).padStart(2, '0')}:00:00`;
  const date = new Date(dummyIso);
  return date.toLocaleTimeString(locale, {
    hour: "numeric",
    hour12: true,
  });
}

export default function AppointmentsPage() {
  const routerNavigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { t, language, isRTL } = useLanguage();
  const { format } = useCurrency();
  const { timezone, todayDate } = useTime();
  const locale = language === "ar" ? "ar-EG" : "en-US";
  const [appointments, setAppointments] = useState([]);
  const [workHoursStart, setWorkHoursStart] = useState(() => {
    if (typeof window !== "undefined") {
      const s = localStorage.getItem("dental_work_start");
      const e = localStorage.getItem("dental_work_end");
      if (s || e) return parseWorkingHours(s, e).startHour;
    }
    return 8;
  });
  const [workHoursEnd, setWorkHoursEnd] = useState(() => {
    if (typeof window !== "undefined") {
      const s = localStorage.getItem("dental_work_start");
      const e = localStorage.getItem("dental_work_end");
      if (s || e) return parseWorkingHours(s, e).endHour;
    }
    return 22;
  });
  const [workHoursStartMin, setWorkHoursStartMin] = useState(() => {
    if (typeof window !== "undefined") {
      const s = localStorage.getItem("dental_work_start");
      const e = localStorage.getItem("dental_work_end");
      if (s || e) return parseWorkingHours(s, e).startMin;
    }
    return 8 * 60;
  });
  const [workHoursEndMin, setWorkHoursEndMin] = useState(() => {
    if (typeof window !== "undefined") {
      const s = localStorage.getItem("dental_work_start");
      const e = localStorage.getItem("dental_work_end");
      if (s || e) return parseWorkingHours(s, e).endMin;
    }
    return 22 * 60;
  });
  const [view, setView] = useState("day");
  const [currentDate, setCurrentDate] = useState(() => todayDate || "2026-08-17");
  const [showForm, setShowForm] = useState(false);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [editingApptId, setEditingApptId] = useState(null);
  const [formError, setFormError] = useState("");
  const [dentists, setDentists] = useState([]);
  const [chairs, setChairs] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [patients, setPatients] = useState([]);
  const [patientSearch, setPatientSearch] = useState("");
  const [unassignedLabOrders, setUnassignedLabOrders] = useState([]);
  const [form, setForm] = useState({
    patient_id: "",
    treatment_plan_id: null,
    dentist_id: "",
    chair_id: "",
    scheduled_at: "",
    duration_minutes: 30,
    treatment_type: "",
    template_id: "",
    template_ids: [],
    items: [],
    lab_order_id: "",
    total_cost: 0,
    notes: "",
    status: "scheduled",
  });
  const [saving, setSaving] = useState(false);
  const [materialShortages, setMaterialShortages] = useState([]);
  const [showMaterialWarning, setShowMaterialWarning] = useState(false);
  const [checkingMaterials, setCheckingMaterials] = useState(false);
  const [triageModalOpen, setTriageModalOpen] = useState(false);
  const [triageAppt, setTriageAppt] = useState(null);
  const [triageLoading, setTriageLoading] = useState(false);

  useEffect(() => {
    if (!form.patient_id) {
      setUnassignedLabOrders([]);
      return;
    }
    const token = sessionStorage.getItem("dental_token");
    fetch(`/api/labs?patient_id=${form.patient_id}&unassigned_received=true`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        setUnassignedLabOrders(data.orders || []);
      })
      .catch(() => setUnassignedLabOrders([]));
  }, [form.patient_id]);

  const [patientPlans, setPatientPlans] = useState([]);
  useEffect(() => {
    if (!form.patient_id) {
      setPatientPlans([]);
      return;
    }
    const token = sessionStorage.getItem("dental_token");
    fetch(`/api/treatment-plans?patient_id=${form.patient_id}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((d) => {
        setPatientPlans(d.plans || []);
      })
      .catch(() => setPatientPlans([]));
  }, [form.patient_id]);

  const handleViewAppointment = useCallback((appt) => {
    setSelectedAppt(appt);
    setViewModalOpen(true);
    const token = sessionStorage.getItem("dental_token");
    fetch(`/api/appointments/${appt.id}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => {
        if (data.appointment) {
          const detailProcs = data.appointment.procedures || data.procedures;
          setSelectedAppt(prev => (prev && prev.id === appt.id ? {
            ...prev,
            ...data.appointment,
            procedures: (detailProcs && detailProcs.length > 0) ? detailProcs : (prev.procedures || []),
            lab_orders: data.appointment.lab_orders || data.lab_orders || prev.lab_orders || []
          } : prev));
        }
      })
      .catch(() => {});
  }, []);

  const handleQuickDurationChange = async (newDuration) => {
    if (!selectedAppt || newDuration <= 0) return;
    const updatedDuration = Math.max(5, newDuration);
    const previousDuration = selectedAppt.duration_minutes || 30;
    setSelectedAppt(prev => (prev ? { ...prev, duration_minutes: updatedDuration } : null));
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/appointments/${selectedAppt.id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ duration_minutes: updatedDuration }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || t("Failed to update duration"));
      }
      invalidateCache("/api/appointments");
      await load();
      toast.success(`${t("Duration updated to")} ${updatedDuration} ${t("minutes")}`);
    } catch (e) {
      console.error(e);
      setSelectedAppt(prev => (prev ? { ...prev, duration_minutes: previousDuration } : null));
      toast.error(e.message || t("Failed to update duration"));
    }
  };

  const handleOpenNew = () => {
    setEditingApptId(null);
    setForm({
      patient_id: "",
      treatment_plan_id: null,
      dentist_id: "",
      chair_id: "",
      scheduled_at: "",
      duration_minutes: 30,
      treatment_type: "",
      template_id: "",
      template_ids: [],
      items: [],
      total_cost: 0,
      notes: "",
      status: "scheduled",
    });
    setPatientSearch("");
    setFormError("");
    setShowForm(true);
  };

  const handleOpenEdit = async (appt) => {
    setEditingApptId(appt.id);
    setViewModalOpen(false);

    let rawProcedures = appt.procedures;
    if (!rawProcedures || !Array.isArray(rawProcedures) || rawProcedures.length === 0) {
      try {
        const token = sessionStorage.getItem("dental_token");
        const res = await fetch(`/api/appointments/${appt.id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const detail = await res.json();
          const fetched = detail?.appointment?.procedures || detail?.procedures;
          if (fetched && fetched.length > 0) {
            rawProcedures = fetched;
          }
        }
      } catch (err) {
        console.error("Failed to load appointment procedures for edit:", err);
      }
    }

    const procList = (rawProcedures || []).map((p) => {
      const templateId = p.template_id ? Number(p.template_id) : (p.id ? Number(p.id) : null);
      const unitPrice = p.unit_price != null ? Number(p.unit_price) : (p.cost != null ? Number(p.cost) : (p.default_cost != null ? Number(p.default_cost) : 0));
      return {
        ...p,
        template_id: templateId,
        procedure_name: p.procedure_name || p.template_name || p.name || "",
        template_name: p.template_name || p.procedure_name || p.name || "",
        unit_price: unitPrice,
        cost: p.cost != null ? Number(p.cost) : unitPrice,
        default_cost: p.default_cost != null ? Number(p.default_cost) : unitPrice,
        original_unit_price: p.original_unit_price != null ? Number(p.original_unit_price) : unitPrice,
        discounted_unit_price: p.discounted_unit_price != null ? Number(p.discounted_unit_price) : unitPrice,
        quantity: Number(p.quantity || 1) || 1,
        selected: p.selected !== false,
        source_bundle_id: p.source_bundle_id || null,
        source_bundle_name: p.source_bundle_name || null,
        bundle_instance_id: p.bundle_instance_id || null,
        manual_price_override: Boolean(p.manual_price_override),
      };
    });

    const bundleKeys = new Set();
    const template_ids = [];
    procList.forEach((p) => {
      if (p.source_bundle_id) {
        const bKey = p.bundle_instance_id || `bundle:${p.source_bundle_id}`;
        if (!bundleKeys.has(bKey)) {
          bundleKeys.add(bKey);
          template_ids.push(optionValueForBundle(p.source_bundle_id));
        }
      } else if (p.template_id) {
        const pVal = optionValueForProcedure(p.template_id);
        if (!template_ids.includes(pVal)) {
          template_ids.push(pVal);
        }
      }
    });

    if (template_ids.length === 0 && appt.template_id) {
      template_ids.push(optionValueForProcedure(appt.template_id));
    }

    const total_cost = procList.reduce(
      (sum, p) => sum + (Number(p.discounted_unit_price ?? p.unit_price ?? p.cost ?? 0) * (Number(p.quantity) || 1)),
      0
    );

    setForm({
      patient_id: appt.patient_id,
      treatment_plan_id: appt.treatment_plan_id || null,
      dentist_id: appt.dentist_id || "",
      chair_id: appt.chair_id || "",
      scheduled_at: appt.scheduled_at ? utcToLocalDatetimeInput(appt.scheduled_at, timezone) : "",
      duration_minutes: appt.duration_minutes || 30,
      treatment_type: appt.treatment_type || "",
      template_id: template_ids[0] || "",
      template_ids,
      items: procList,
      total_cost,
      notes: appt.notes || "",
      status: appt.status || "scheduled",
    });
    setPatientSearch(appt.patient_name || "");
    setFormError("");
    setShowForm(true);
  };

  const queryUrl = useMemo(() => {
    let url = "/api/appointments?";
    if (view === "day") url += `date=${currentDate}`;
    else if (view === "week") {
      const d = new Date(currentDate);
      const start = new Date(d);
      start.setDate(d.getDate() - d.getDay());
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      url += `start=${start.toISOString().slice(0, 10)}&end=${end.toISOString().slice(0, 10)}`;
    } else {
      url += `start=${currentDate.slice(0, 7)}-01&end=${currentDate.slice(0, 7)}-31`;
    }
    return url;
  }, [view, currentDate]);

  const { data, isLoading: loading, error, mutate: load } = useCachedFetch(queryUrl);
  useEffect(() => {
    const isNew = searchParams.get("new") === "true" || searchParams.get("new") === "1";
    const patientId = searchParams.get("patient_id");
    const treatmentPlanId = searchParams.get("treatment_plan_id");
    const dentistId = searchParams.get("dentist_id");
    const chairId = searchParams.get("chair_id");
    const treatmentType = searchParams.get("treatment_type");

    if (isNew || patientId || treatmentPlanId) {
      setEditingApptId(null);
      setShowForm(true);

      setForm((prev) => ({
        ...prev,
        patient_id: patientId || prev.patient_id,
        treatment_plan_id: treatmentPlanId ? parseInt(treatmentPlanId, 10) : prev.treatment_plan_id,
        dentist_id: dentistId || prev.dentist_id,
        chair_id: chairId || prev.chair_id,
        treatment_type: treatmentType ? decodeURIComponent(treatmentType) : prev.treatment_type,
      }));

      if (patientId) {
        cachedFetch(`/api/patients/${patientId}`, 60 * 1000)
          .then((d) => {
            if (d?.patient) {
              setPatientSearch(`${d.patient.first_name} ${d.patient.last_name} (${d.patient.file_number || ""})`);
            }
          })
          .catch(() => {});
      }

      if (treatmentPlanId) {
        cachedFetch(`/api/treatment-plans/${treatmentPlanId}`, 30 * 1000)
          .then((planData) => {
            if (planData?.items && planData.items.length > 0) {
              const unlinked = planData.items.filter((it) => !it.appointment_id || it.status === "planned");
              const targetItems = unlinked.length > 0 ? unlinked : planData.items;

              const templateOpts = [];
              targetItems.forEach((it) => {
                if (it.source_bundle_id) {
                  const bVal = optionValueForBundle(it.source_bundle_id);
                  if (!templateOpts.includes(bVal)) templateOpts.push(bVal);
                } else if (it.template_id) {
                  const tVal = optionValueForProcedure(it.template_id);
                  if (!templateOpts.includes(tVal)) templateOpts.push(tVal);
                }
              });

              setForm((prev) => {
                const procNames = targetItems.map((it) => it.procedure_name).filter(Boolean).join(", ");
                return {
                  ...prev,
                  treatment_plan_id: parseInt(treatmentPlanId, 10),
                  template_ids: templateOpts.length > 0 ? templateOpts : prev.template_ids,
                  template_id: templateOpts[0] || prev.template_id,
                  treatment_type: procNames || prev.treatment_type,
                };
              });
            }
          })
          .catch(() => {});
      }
    }
  }, [searchParams]);

  // Auto-expand template_ids into form.items and duration when catalog is ready
  useEffect(() => {
    if (!catalog || !form.template_ids || form.template_ids.length === 0) return;
    if (form.items && form.items.length > 0) return;

    const items = expandProcedureSelections(form.template_ids, catalog);
    const calculation = calculateProcedurePricing({ items, catalog, bundles, taxRate: 0 });
    const evaluatedItems = calculation.items;
    const duration_minutes = evaluatedItems.reduce(
      (sum, t) => sum + (t.estimated_duration_minutes || 0),
      0
    ) || 30;
    const { total } = calculation.totals;

    setForm((f) => ({
      ...f,
      duration_minutes: f.duration_minutes || duration_minutes,
      items: evaluatedItems,
      total_cost: total,
    }));
  }, [catalog, form.template_ids, bundles]);

  useEffect(() => {
    if (data?.appointments) {
      setAppointments(data.appointments);
    }
  }, [data]);

  useEffect(() => {
    Promise.all([
      cachedFetch("/api/settings", 5 * 60_000),
      cachedFetch("/api/users", 5 * 60_000),
      cachedFetch("/api/procedures/catalog?active_only=true", 5 * 60_000),
    ]).then(([settingsData, usersData, catalogData]) => {
      setChairs(settingsData.chairs || []);
      const s = settingsData.settings || {};
      if (s.working_hours_start) localStorage.setItem("dental_work_start", s.working_hours_start);
      if (s.working_hours_end) localStorage.setItem("dental_work_end", s.working_hours_end);
      if (s.working_hours_start || s.working_hours_end) {
        const { startMin, endMin, startHour, endHour } = parseWorkingHours(
          s.working_hours_start,
          s.working_hours_end
        );
        setWorkHoursStart(startHour);
        setWorkHoursEnd(endHour);
        setWorkHoursStartMin(startMin);
        setWorkHoursEndMin(endMin);
      }
      setDentists(
        (usersData.users || []).filter(
          (u) => u.is_active !== false
        ),
      );
      setTemplates(catalogData.templates || []);
      setBundles(catalogData.bundles || []);
      setCatalog(normalizeProcedureCatalog(catalogData.templates || [], catalogData.bundles || [], catalogData.pricing || []));
    }).catch(console.error);
  }, []);

  const searchPatients = async (query) => {
    if (!query) {
      setPatients([]);
      return;
    }
    const token = sessionStorage.getItem("dental_token");
    const res = await fetch(`/api/patients?search=${encodeURIComponent(query)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const data = await res.json();
      setPatients(data.patients || []);
    };
  };

  const workingHours = useMemo(() => {
    let start = Math.max(0, Math.min(23, workHoursStart));
    let end = Math.max(start + 1, Math.min(24, workHoursEnd));
    if (appointments && appointments.length > 0) {
      for (const appt of appointments) {
        if (!appt.scheduled_at) continue;
        const apptHour = getHourInTimezone(appt.scheduled_at, timezone);
        const apptEndHour = Math.min(24, Math.ceil((apptHour * 60 + (appt.duration_minutes || 30)) / 60));
        if (apptHour < start) start = Math.max(0, apptHour);
        if (apptEndHour > end) end = Math.min(24, apptEndHour);
      }
    }
    const length = Math.max(1, end - start + 1);
    return Array.from({ length }, (_, i) => start + i);
  }, [workHoursStart, workHoursEnd, appointments, timezone]);

  const procedureSelectOptions = useMemo(() => {
    const opts = [
      ...bundles.map((b) => ({ value: optionValueForBundle(b.id), label: `${b.name}` })),
      ...templates.map((tmpl) => ({
        value: optionValueForProcedure(tmpl.id),
        label: `${tmpl.name} (${tmpl.estimated_duration_minutes || 30}m)`,
      })),
    ];
    const existingValues = new Set(opts.map((o) => o.value));

    (form.items || []).forEach((item) => {
      if (item.source_bundle_id) {
        const bVal = optionValueForBundle(item.source_bundle_id);
        if (!existingValues.has(bVal)) {
          existingValues.add(bVal);
          opts.push({
            value: bVal,
            label: `${item.source_bundle_name || t("Bundle")} (${t("INACTIVE")})`,
          });
        }
      } else if (item.template_id) {
        const pVal = optionValueForProcedure(item.template_id);
        if (!existingValues.has(pVal)) {
          existingValues.add(pVal);
          opts.push({
            value: pVal,
            label: `${item.procedure_name || item.template_name || t("Procedure")} (${t("INACTIVE")})`,
          });
        }
      }
    });

    return opts;
  }, [bundles, templates, form.items, t]);

  const handleProcedureSelectChange = (vals) => {
    if (!catalog) return;

    const currentItems = form.items || [];
    const existingByValue = new Map();
    currentItems.forEach((item) => {
      let key;
      if (item.source_bundle_id) {
        key = optionValueForBundle(item.source_bundle_id);
      } else if (item.template_id) {
        key = optionValueForProcedure(item.template_id);
      }
      if (key) {
        if (!existingByValue.has(key)) existingByValue.set(key, []);
        existingByValue.get(key).push(item);
      }
    });

    const nextItems = [];
    vals.forEach((val) => {
      if (existingByValue.has(val)) {
        nextItems.push(...existingByValue.get(val));
      } else {
        const expanded = expandProcedureSelections([val], catalog);
        nextItems.push(...expanded);
      }
    });

    const calculation = calculateProcedurePricing({ items: nextItems, catalog, bundles, taxRate: 0 });
    const evaluatedItems = calculation.items;

    const treatment_type = vals
      .map((v) => {
        const [kind, id] = v.split(":");
        if (kind === "bundle") return catalog.bundlesById.get(id)?.name;
        return catalog.templatesById.get(id)?.name;
      })
      .filter(Boolean)
      .join(", ");

    const duration_minutes =
      evaluatedItems.reduce((sum, t) => sum + (t.estimated_duration_minutes || 0), 0) ||
      form.duration_minutes ||
      30;

    setForm((f) => ({
      ...f,
      template_ids: vals,
      template_id: vals[0] || "",
      treatment_type: treatment_type || f.treatment_type,
      duration_minutes,
      items: evaluatedItems,
      total_cost: calculation.totals.total,
    }));
  };

  const handleRemoveItem = (indexToRemove) => {
    const itemToRemove = form.items[indexToRemove];
    if (!itemToRemove) return;

    let nextItems;
    if (itemToRemove.bundle_instance_id) {
      nextItems = form.items.filter((it) => it.bundle_instance_id !== itemToRemove.bundle_instance_id);
    } else {
      nextItems = form.items.filter((_, idx) => idx !== indexToRemove);
    }

    const seenBundles = new Set();
    const nextTemplateIds = [];
    nextItems.forEach((it) => {
      if (it.source_bundle_id) {
        const bKey = it.bundle_instance_id || `bundle:${it.source_bundle_id}`;
        if (!seenBundles.has(bKey)) {
          seenBundles.add(bKey);
          nextTemplateIds.push(optionValueForBundle(it.source_bundle_id));
        }
      } else if (it.template_id) {
        const pVal = optionValueForProcedure(it.template_id);
        if (!nextTemplateIds.includes(pVal)) {
          nextTemplateIds.push(pVal);
        }
      }
    });

    const calculation = calculateProcedurePricing({ items: nextItems, catalog, bundles, taxRate: 0 });
    setForm((f) => ({
      ...f,
      template_ids: nextTemplateIds,
      template_id: nextTemplateIds[0] || "",
      items: calculation.items,
      total_cost: calculation.totals.total,
    }));
  };

  const handleSave = async (e, skipMaterialCheck = false) => {
    if (e && e.preventDefault) e.preventDefault();
    setSaving(true);
    setFormError("");

    if (!form.patient_id) {
      setFormError("Please select a patient from the search results.");
      setSaving(false);
      return;
    }

    // Material availability check (real-time, non-blocking warning)
    if (!skipMaterialCheck && !editingApptId) {
      const hasProcedures =
        (form.items && form.items.length > 0) ||
        (form.template_ids && form.template_ids.length > 0) ||
        Boolean(form.template_id);

      if (hasProcedures) {
        setCheckingMaterials(true);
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
              template_id: form.template_id,
            }),
          });
          if (checkRes.ok) {
            const checkData = await checkRes.json();
            if (checkData.has_shortages && checkData.shortages?.length > 0) {
              setMaterialShortages(checkData.shortages);
              setShowMaterialWarning(true);
              setSaving(false);
              setCheckingMaterials(false);
              return;
            }
          }
        } catch (err) {
          console.error("Material check error:", err);
        } finally {
          setCheckingMaterials(false);
        }
      }
    }

    try {
      const token = sessionStorage.getItem("dental_token");
      const payload = { ...form };
      if (payload.scheduled_at) {
        payload.scheduled_at = localDatetimeToUtcIso(payload.scheduled_at, timezone);
      }

      const method = editingApptId ? "PUT" : "POST";
      const endpoint = editingApptId ? `/api/appointments/${editingApptId}` : "/api/appointments";
      const res = await fetch(endpoint, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        setFormError(d.error);
        setSaving(false);
        return;
      }
      setShowForm(false);
      setEditingApptId(null);
      setShowMaterialWarning(false);
      setMaterialShortages([]);
      invalidateCache("/api/appointments");
      invalidateCache("/api/treatment-plans");
      invalidateCache("/api/inventory");
      load();

      const returnTo = searchParams.get("return_to");
      if (returnTo) {
        toast.success(t("Appointment booked successfully"));
        routerNavigate(returnTo);
      }
    } catch (e) {
      setFormError("Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const deleteAppointment = async (id) => {
    const deleteMessage =
      language === "ar"
        ? "هل أنت متأكد أنك تريد حذف هذا الموعد؟"
        : "Are you sure you want to delete this appointment?";
    const deleteError =
      language === "ar" ? "فشل حذف الموعد" : "Failed to delete appointment";
    if (!window.confirm(deleteMessage)) return;
    setFormError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/appointments/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || deleteError);

      setAppointments((current) => current.filter((appt) => appt.id !== id));
      invalidateCache("/api/appointments");
      invalidateCache("/api/reports");
      await load();
    } catch (e) {
      setFormError(e.message || deleteError);
    }
  };

  const updateStatus = async (id, status, triagePayload = null) => {
    const targetAppt =
      appointments.find((a) => a.id === id) ||
      (selectedAppt?.id === id ? selectedAppt : null);

    // If cancelling an appointment, check if it has clinical supplies or inventory deductions requiring triage
    if (status === "cancelled" && !triagePayload) {
      if (targetAppt?.inventory_deducted || targetAppt?.status === "completed") {
        setTriageAppt(targetAppt);
        setTriageModalOpen(true);
        return;
      }

      // Check whether this appointment has pre-allocated clinical supplies from procedures
      try {
        const token = sessionStorage.getItem("dental_token");
        const res = await fetch(`/api/appointments/${id}/supplies`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
          const data = await res.json();
          if (data && ((Array.isArray(data.supplies) && data.supplies.length > 0) || data.inventory_deducted)) {
            setTriageAppt({ ...targetAppt, ...data });
            setTriageModalOpen(true);
            return;
          }
        }
      } catch (e) {
        console.error("Failed to check appointment supplies for cancellation triage:", e);
      }
    }

    setAppointments((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              inventory_deducted: status === "completed",
            }
          : a
      )
    );
    if (selectedAppt && selectedAppt.id === id) {
      setSelectedAppt((prev) =>
        prev
          ? {
              ...prev,
              status,
              inventory_deducted: status === "completed",
            }
          : prev
      );
    }
    const token = sessionStorage.getItem("dental_token");
    await fetch(`/api/appointments/${id}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        status,
        ...(triagePayload ? { inventory_triage: triagePayload } : {}),
      }),
    });
    invalidateCache("/api/appointments");
    invalidateCache("/api/reports");
    invalidateCache("/api/inventory");
    load();
  };

  const handleConfirmTriage = async (payload) => {
    if (!triageAppt) return;
    setTriageLoading(true);
    try {
      await updateStatus(triageAppt.id, "cancelled", payload);
      setTriageModalOpen(false);
      setTriageAppt(null);
    } catch (e) {
      console.error(e);
    } finally {
      setTriageLoading(false);
    }
  };

  const navigate = (dir) => {
    const d = new Date(currentDate + "T00:00:00");
    if (view === "day") d.setDate(d.getDate() + dir);
    else if (view === "week") d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    setCurrentDate(`${y}-${m}-${dd}`);
  };

  const dateLabel = () => {
    const d = new Date(currentDate);
    if (view === "day")
      return d.toLocaleDateString(locale, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    if (view === "week")
      return `${t("Week of")} ${d.toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" })}`;
    return d.toLocaleDateString(locale, { month: "long", year: "numeric" });
  };

  const byHour = (hour) =>
    appointments.filter(
      (a) =>
        getHourInTimezone(a.scheduled_at, timezone) === hour &&
        isSameDay(a.scheduled_at, currentDate, timezone),
    );

  const getDayAppts = (dateStr) =>
    appointments.filter((a) => isSameDay(a.scheduled_at, dateStr, timezone));
  const getDayColor = (count) =>
    count === 0
      ? "var(--bg-app)"
      : count < 3
        ? "var(--warning-bg)"
        : count < 6
          ? "#FED7AA"
          : "var(--danger-border)";

  const getWeekDays = () => {
    const d = new Date(currentDate);
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const dd = new Date(start);
      dd.setDate(start.getDate() + i);
      return dd;
    });
  };

  const getMonthDays = () => {
    const d = new Date(currentDate);
    const firstDay = new Date(d.getFullYear(), d.getMonth(), 1);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const days = [];
    for (let i = 0; i < firstDay.getDay(); i++) days.push(null);
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(d.getFullYear(), d.getMonth(), i));
    }
    return days;
  };

  return (
    <AppLayout>
      <div
        className="p-4 md:p-8 min-h-screen"
        style={{
          fontFamily: "Inter, sans-serif",
        }}
      >
        {/* Header */}
        <div
          className="mobile-stack mobile-gap-3"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <h1
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: "var(--text-main)",
              margin: 0,
              letterSpacing: "-0.02em",
            }}
          >
            {t("Appointments")}
          </h1>
          <Button
            variant="primary"
            onClick={() => {
              handleOpenNew();
              setForm((f) => ({ ...f, scheduled_at: `${currentDate}T${String(workHoursStart).padStart(2, '0')}:00` }));
            }}
          >
            + {t("Book Appointment")}
          </Button>
        </div>

        {searchParams.get("return_to") && (
          <div
            style={{
              backgroundColor: "var(--primary-bg)",
              border: "1px solid var(--primary-border)",
              borderRadius: 10,
              padding: "10px 16px",
              marginBottom: 16,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--primary)", fontWeight: 600 }}>
              <Calendar className="h-4 w-4" />
              <span>{t("Booking appointment for treatment plan")}</span>
            </div>
            <button
              type="button"
              onClick={() => routerNavigate(searchParams.get("return_to"))}
              style={{
                border: "none",
                background: "none",
                color: "var(--primary)",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              {isRTL ? "→" : "←"} {t("Back to Treatment Plan")}
            </button>
          </div>
        )}

        {/* Controls */}
        <div
          className="mobile-stack mobile-gap-3"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            marginBottom: 20,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              display: "flex",
              border: "1px solid var(--border-color)",
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            {["day", "week", "month"].map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                style={{
                  padding: "7px 16px",
                  border: "none",
                  borderInlineEnd: v !== "month" ? "1px solid var(--border-color)" : "none",
                  backgroundColor: view === v ? "var(--primary)" : "var(--bg-surface)",
                  color: view === v ? "var(--bg-surface)" : "var(--text-main)",
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: "pointer",
                  fontFamily: "Inter, sans-serif",
                  textTransform: "capitalize",
                }}
              >
                {t(v)}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variant="secondary" onClick={() => navigate(-1)}>
            {isRTL ? "→" : "←"}
          </Button>
          <Button variant="secondary" onClick={() => {
            const d = new Date();
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            setCurrentDate(`${y}-${m}-${dd}`);
          }}>
            {t("Today")}
          </Button>
          <Button variant="secondary" onClick={() => navigate(1)}>
            {isRTL ? "←" : "→"}
          </Button>
        </div>
        <span style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", marginInlineStart: 12 }}>
          {dateLabel()}
        </span>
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

        {/* Day View */}
        {view === "day" && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflow: "visible",
            }}
          >
            {workingHours.map((hour) => {
              const appts = byHour(hour);
              return (
                <div
                  key={hour}
                  style={{
                    display: "flex",
                    borderBottom: "1px solid var(--bg-subtle)",
                    minHeight: 64,
                  }}
                >
                  <div
                    style={{
                      width: 64,
                      padding: "12px 8px",
                      flexShrink: 0,
                      borderInlineEnd: "1px solid var(--bg-subtle)",
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "center",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        color: "var(--text-muted)",
                        fontWeight: 500,
                      }}
                    >
                      {formatHour(hour, locale)}
                    </span>
                  </div>
                  <div
                    style={{
                      flex: 1,
                      padding: "6px 12px",
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                      alignContent: "flex-start",
                    }}
                  >
                    {appts.length === 0 ? (
                      <div style={{ padding: "20px", color: "var(--text-muted)", fontSize: 13, fontStyle: "italic" }}>
                        {t("No appointments found.")}
                      </div>
                    ) : appts.map((appt) => (
                      <Card
                        key={appt.id}
                        className="hover-lift slide-up"
                        onClick={() => handleViewAppointment(appt)}
                        style={{
                          borderInlineStart: `4px solid ${STATUS_COLORS[appt.status] || "var(--border-color)"}`,
                          padding: "12px",
                          width: "100%",
                          flex: "1 1 100%",
                          maxWidth: 300,
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                          <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-main)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "200px" }}>
                            {appt.patient_name}
                            <div style={{ fontSize: 12, fontWeight: 500, color: "var(--text-muted)", marginTop: 2 }}>
                              {formatTime(appt.scheduled_at, locale)}
                            </div>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            {(appt.has_lab_ready || appt.lab_orders?.some(l => l.status === 'received')) ? (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  color: "#047857",
                                  backgroundColor: "#D1FAE5",
                                  border: "1px solid #A7F3D0",
                                  padding: "2px 6px",
                                  borderRadius: 10,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <TestTube size={11} /> {t("Lab Ready")}
                              </span>
                            ) : (appt.has_lab_order || (appt.lab_orders && appt.lab_orders.length > 0)) ? (
                              <span
                                style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  color: appt.status === 'completed' || appt.lab_orders?.every(l => l.status === 'delivered') ? "#4338CA" : "#D97706",
                                  backgroundColor: appt.status === 'completed' || appt.lab_orders?.every(l => l.status === 'delivered') ? "#EEF2FF" : "#FEF3C7",
                                  border: `1px solid ${appt.status === 'completed' || appt.lab_orders?.every(l => l.status === 'delivered') ? "#C7D2FE" : "#FDE68A"}`,
                                  padding: "2px 6px",
                                  borderRadius: 10,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <TestTube size={11} /> {appt.status === 'completed' || appt.lab_orders?.every(l => l.status === 'delivered') ? t("Lab Completed") : t("Lab Linked")}
                              </span>
                            ) : null}
                            <Badge status={
                              appt.status === 'completed' ? 'completed' :
                              appt.status === 'scheduled' ? 'active' :
                              appt.status === 'in_treatment' ? 'pending' :
                              appt.status === 'no-show' ? 'overdue' : 'default'
                            }>
                              {t(STATUS_LABELS[appt.status] || appt.status)}
                            </Badge>
                          </div>
                        </div>
                        
                        <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", color: "var(--primary)" }}>
                            {appt.treatment_type === "Cleaning" ? <Sparkles size={14} /> : appt.treatment_type === "Extraction" ? <CustomToothIcon size={14} /> : <Stethoscope size={14} />}
                          </span>
                          <a
                            href={`/patients/${appt.patient_id}`}
                            onClick={(e) => e.stopPropagation()}
                            style={{ color: "inherit", textDecoration: "none" }}
                            className="hover-text-primary"
                          >
                            {appt.treatment_type || t("General Procedure")}
                          </a>
                        </div>

                        {(appt.dentist_name || appt.chair_name) && (
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 6, display: "flex", flexWrap: "wrap", gap: 8 }}>
                            {appt.dentist_name && (
                              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                <UserCog size={13} /> {appt.dentist_name}
                              </span>
                            )}
                            {appt.chair_name && (
                              <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                <Armchair size={13} /> {appt.chair_name}{appt.chair_room ? ` (${appt.chair_room})` : ""}
                              </span>
                            )}
                          </div>
                        )}

                        {appt.notes && (
                          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 4 }}>
                            <FileText size={12} style={{ flexShrink: 0 }} /> {appt.notes}
                          </div>
                        )}
                        
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "var(--text-muted)" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <Clock size={12} /> {appt.duration_minutes} {t("minutes")}
                          </div>
                            <StatusPickerPill
                              currentStatus={appt.status}
                              onSelectStatus={(newStatus) => updateStatus(appt.id, newStatus)}
                              compact
                            />
                            <button
                              onClick={(e) => { e.stopPropagation(); deleteAppointment(appt.id); }}
                              style={{
                                border: "none",
                                background: "none",
                                color: "var(--danger)",
                                cursor: "pointer",
                                padding: "2px 4px",
                                fontSize: 14,
                                display: "flex",
                                alignItems: "center"
                              }}
                              title={t("Delete Appointment")}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </Card>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Week View */}
        {view === "week" && (
          <div
            className="mobile-scroll-x"
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflowX: "auto",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                borderBottom: "1px solid var(--border-color)",
              }}
            >
              {getWeekDays().map((day, i) => {
                const dStr = day.toISOString().slice(0, 10);
                const appts = getDayAppts(dStr);
                const isToday = dStr === new Date().toISOString().slice(0, 10);
                return (
                  <div
                    key={i}
                    style={{
                      borderInlineEnd: i < 6 ? "1px solid var(--bg-subtle)" : "none",
                      padding: 12,
                      cursor: "pointer",
                      backgroundColor: isToday ? "var(--primary-bg)" : "var(--bg-surface)",
                    }}
                    onClick={() => {
                      setCurrentDate(dStr);
                      setView("day");
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--text-secondary)",
                        fontWeight: 500,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                      }}
                    >
                      {day.toLocaleDateString(locale, { weekday: "short" })}
                    </div>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 700,
                        color: isToday ? "var(--primary)" : "var(--text-main)",
                        marginTop: 2,
                      }}
                    >
                      {day.getDate()}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      {appts.slice(0, 3).map((a) => (
                        <div
                          key={a.id}
                          className="hover-lift"
                          onClick={(e) => { e.stopPropagation(); handleViewAppointment(a); }}
                          style={{
                            fontSize: 11,
                            backgroundColor: "var(--bg-surface)",
                            borderInlineStart: `3px solid ${STATUS_COLORS[a.status]}`,
                            color: "var(--text-main)",
                            padding: "4px 6px",
                            borderRadius: "var(--radius-sm)",
                            marginBottom: 4,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            cursor: "pointer",
                          }}
                        >
                          <span style={{color: "var(--text-muted)", marginInlineEnd: 4}}>{formatTime(a.scheduled_at, locale)}</span> 
                          {a.patient_name}
                          {(a.has_lab_ready || a.has_lab_order || (a.lab_orders && a.lab_orders.length > 0)) && (
                            <span title={t("Linked Lab Order")} style={{ marginInlineStart: 4, display: "inline-flex", alignItems: "center", verticalAlign: "middle", color: a.has_lab_ready ? "var(--success)" : "var(--primary)" }}>
                              <TestTube size={10} />
                            </span>
                          )}
                        </div>
                      ))}
                      {appts.length > 3 && (
                        <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
                          +{appts.length - 3} {t("more")}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Month View */}
        {view === "month" && (
          <div
            className="mobile-scroll-x"
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflowX: "auto",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(7, 1fr)",
                backgroundColor: "var(--bg-app)",
                borderBottom: "1px solid var(--border-color)",
              }}
            >
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div
                  key={d}
                  style={{
                    padding: "10px",
                    textAlign: "center",
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  {t(d)}
                </div>
              ))}
            </div>
            <div
              style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}
            >
              {getMonthDays().map((day, i) => {
                if (!day)
                  return (
                    <div
                      key={i}
                      style={{
                        minHeight: 80,
                        borderInlineEnd:
                          (i + 1) % 7 !== 0 ? "1px solid var(--bg-subtle)" : "none",
                        borderBottom: "1px solid var(--bg-subtle)",
                      }}
                    />
                  );
                const dStr = day.toISOString().slice(0, 10);
                const appts = getDayAppts(dStr);
                const isToday = dStr === new Date().toISOString().slice(0, 10);
                return (
                  <div
                    key={i}
                    style={{
                      minHeight: 80,
                      borderInlineEnd:
                        (i + 1) % 7 !== 0 ? "1px solid var(--bg-subtle)" : "none",
                      borderBottom: "1px solid var(--bg-subtle)",
                      padding: 6,
                      cursor: "pointer",
                      backgroundColor: getDayColor(appts.length),
                    }}
                    onClick={() => {
                      setCurrentDate(dStr);
                      setView("day");
                    }}
                  >
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: isToday ? 700 : 500,
                        color: isToday ? "var(--primary)" : "var(--text-main)",
                        width: 24,
                        height: 24,
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: isToday ? "var(--primary-bg)" : "transparent",
                      }}
                    >
                      {day.getDate()}
                    </div>
                    {appts.length > 0 && (
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: "var(--text-main)",
                          marginTop: 2,
                        }}
                      >
                        {appts.length} {appts.length > 1 ? t("appointments") : t("appointment")}
                      </div>
                    )}
                    {appts.slice(0, 2).map((a) => (
                      <div
                        key={a.id}
                        onClick={(e) => { e.stopPropagation(); handleViewAppointment(a); }}
                        style={{
                          fontSize: 9,
                          color: "var(--text-secondary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          marginTop: 1,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: 3,
                        }}
                      >
                        {a.treatment_plan_title ? <CustomToothIcon size={9} style={{ flexShrink: 0 }} /> : <span>•</span>}
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{a.patient_name}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
            <div
              style={{
                padding: "10px 16px",
                borderTop: "1px solid var(--border-color)",
                display: "flex",
                gap: 16,
                fontSize: 11,
                color: "var(--text-secondary)",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "var(--warning)" }} /> 1-2 {t("appointments")}
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#f97316" }} /> 3-5 {t("appointments")}
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "var(--danger)" }} /> 6+ {t("appointments")}
              </span>
            </div>
          </div>
        )}

        {/* New Appointment Modal */}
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
                maxWidth: 520,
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
                  {t("Book Appointment")}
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
                <div style={{ marginBottom: 14 }}>
                  <Input
                    label={t("Patient *")}
                    placeholder={t("Search patient by name...")}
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
                        maxHeight: 160,
                        overflowY: "auto",
                      }}
                    >
                      {patients.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => {
                            setForm((f) => ({ ...f, patient_id: p.id }));
                            setPatientSearch(
                              `${p.first_name} ${p.last_name} (${p.file_number})`,
                            );
                            setPatients([]);
                          }}
                          style={{
                            padding: "8px 12px",
                            cursor: "pointer",
                            fontSize: 13,
                            color: "var(--text-main)",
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

                {patientPlans.length > 0 && (
                  <div style={{ marginBottom: 14 }}>
                    <label style={lStyle}>{t("Linked Treatment Plan")}</label>
                    <select
                      value={form.treatment_plan_id || ""}
                      onChange={(e) => {
                        const planId = e.target.value ? parseInt(e.target.value, 10) : null;
                        setForm((f) => ({ ...f, treatment_plan_id: planId }));
                        if (planId) {
                          const selected = patientPlans.find((p) => p.id === planId);
                          if (selected?.items && selected.items.length > 0) {
                            const unlinked = selected.items.filter((it) => !it.appointment_id || it.status === "planned");
                            const targetItems = unlinked.length > 0 ? unlinked : selected.items;
                            const templateOpts = [];
                            targetItems.forEach((it) => {
                              if (it.source_bundle_id) {
                                const bVal = optionValueForBundle(it.source_bundle_id);
                                if (!templateOpts.includes(bVal)) templateOpts.push(bVal);
                              } else if (it.template_id) {
                                const tVal = optionValueForProcedure(it.template_id);
                                if (!templateOpts.includes(tVal)) templateOpts.push(tVal);
                              }
                            });
                            const procNames = targetItems.map((it) => it.procedure_name).filter(Boolean).join(", ");
                            if (templateOpts.length > 0 && catalog) {
                              const items = expandProcedureSelections(templateOpts, catalog);
                              const calculation = calculateProcedurePricing({ items, catalog, bundles, taxRate: 0 });
                              const duration_minutes = calculation.items.reduce(
                                (sum, t) => sum + (t.estimated_duration_minutes || 0),
                                0
                              ) || 30;
                              setForm((f) => ({
                                ...f,
                                treatment_plan_id: planId,
                                template_ids: templateOpts,
                                template_id: templateOpts[0] || "",
                                treatment_type: procNames || f.treatment_type,
                                items: calculation.items,
                                duration_minutes: f.duration_minutes || duration_minutes,
                                total_cost: calculation.totals.total,
                              }));
                            } else {
                              setForm((f) => ({
                                ...f,
                                treatment_plan_id: planId,
                                template_ids: templateOpts,
                                template_id: templateOpts[0] || "",
                                treatment_type: procNames || f.treatment_type,
                              }));
                            }
                          }
                        }
                      }}
                      style={iStyle}
                    >
                      <option value="">-- {t("None (Standalone Appointment)")} --</option>
                      {patientPlans.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.title} (#{pl.id}) &mdash; {t(pl.status)} ({pl.items?.length || 0} {t("procedures")})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {unassignedLabOrders.length > 0 && (
                  <div style={{
                    backgroundColor: "rgba(16, 185, 129, 0.08)",
                    border: "1px solid rgba(16, 185, 129, 0.3)",
                    borderRadius: 10,
                    padding: "12px 14px",
                    marginBottom: 16,
                  }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: "#10B981", marginBottom: 6 }}>
                      <TestTube size={14} /> {t("Attach Ready Lab Item (Received at Clinic)")}
                    </label>
                    <select
                      value={form.lab_order_id || ""}
                      onChange={(e) => setForm(f => ({ ...f, lab_order_id: e.target.value }))}
                      style={iStyle}
                    >
                      <option value="">-- {t("Select received lab order to attach")} --</option>
                      {unassignedLabOrders.map(lo => (
                        <option key={lo.id} value={lo.id}>
                          {lo.item_name} ({lo.lab_name}) — {t("Patient Fee")}: {lo.patient_fee != null ? format(lo.patient_fee) : "-"}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Input
                      label={t("Date & Time *")}
                      type="datetime-local"
                      value={form.scheduled_at}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((f) => ({ ...f, scheduled_at: val }));
                        // Clear error when user changes the time
                        if (formError && formError.includes('Working hours')) setFormError('');
                      }}
                      required
                    />
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                      {t("Working hours:")} {formatHour(workHoursStart, locale)} – {formatHour(workHoursEnd, locale)}
                    </div>
                  </div>
                  <div>
                    <Select
                      label={t("Duration (min)")}
                      value={form.duration_minutes || 30}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          duration_minutes: parseInt(e.target.value) || 30,
                        }))
                      }
                      options={[15, 30, 45, 60, 90, 120].map(d => ({ label: `${d} ${t("minutes")}`, value: d }))}
                    />
                    <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                      {[15, 30, 45, 60].map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setForm(f => ({ ...f, duration_minutes: m }))}
                          style={{
                            fontSize: 10,
                            padding: "2px 6px",
                            borderRadius: 4,
                            border: `1px solid ${(form.duration_minutes || 30) === m ? "var(--primary)" : "var(--border-color)"}`,
                            backgroundColor: (form.duration_minutes || 30) === m ? "var(--primary-bg)" : "var(--bg-surface)",
                            color: (form.duration_minutes || 30) === m ? "var(--primary)" : "var(--text-muted)",
                            cursor: "pointer"
                          }}
                        >
                          {m}m
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, duration_minutes: (f.duration_minutes || 30) + 15 }))}
                        style={{
                          fontSize: 10,
                          padding: "2px 6px",
                          borderRadius: 4,
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--success)",
                          cursor: "pointer"
                        }}
                      >
                        +15m
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, duration_minutes: Math.max(5, (f.duration_minutes || 30) - 15) }))}
                        style={{
                          fontSize: 10,
                          padding: "2px 6px",
                          borderRadius: 4,
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--danger)",
                          cursor: "pointer"
                        }}
                      >
                        -15m
                      </button>
                    </div>
                  </div>
                  <div>
                    <Select
                      label={t("Dentist")}
                      value={form.dentist_id}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, dentist_id: e.target.value }))
                      }
                      options={dentists.map((d) => ({ label: `${d.first_name} ${d.last_name}`, value: d.id }))}
                    />
                  </div>
                  <div>
                    <Select
                      label={t("Chair")}
                      value={form.chair_id}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, chair_id: e.target.value }))
                      }
                      options={chairs.filter((c) => c.is_active).map((c) => ({ label: `${c.name} - ${c.room}`, value: c.id }))}
                    />
                  </div>
                  {form.treatment_plan_id && (
                    <div style={{
                      gridColumn: "1 / -1",
                      padding: "10px 14px",
                      backgroundColor: "rgba(37, 99, 235, 0.08)",
                      border: "1px solid rgba(37, 99, 235, 0.25)",
                      borderRadius: 8,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 13,
                      color: "var(--primary)",
                      fontWeight: 600,
                    }}>
                      <ClipboardList className="h-4 w-4 flex-shrink-0" />
                      <span>
                        {t("Linked to Treatment Plan")} #{form.treatment_plan_id} &mdash; {t("Procedures added here will automatically link to the treatment plan.")}
                      </span>
                    </div>
                  )}
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={lStyle}>{t("Treatment Template (Procedure)")}</label>
                    <SearchableSelect
                      isMulti
                      label=""
                      options={procedureSelectOptions}
                      value={form.template_ids || []}
                      onChange={handleProcedureSelectChange}
                      placeholder={t("Select procedures or bundles...")}
                    />
                    {form.items.length > 0 && (
                      <>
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
                                <div key={`item-${item.index}`} className="mobile-grid-1" style={{ display: "grid", gridTemplateColumns: "2fr 1fr auto", gap: 8, marginTop: 8, alignItems: "center" }}>
                                  <div style={{ fontSize: 13, fontWeight: 500 }}>{item.procedure_name || item.template_name || t("Procedure")}</div>
                                  <input
                                    type="number"
                                    value={item.unit_price ?? item.cost ?? ""}
                                    style={iStyle}
                                    onChange={(e) => {
                                      const val = e.target.value === "" ? 0 : Number(e.target.value);
                                      const newItems = form.items.map((it, idx) => {
                                        if (idx === item.index) {
                                          return {
                                            ...it,
                                            unit_price: val,
                                            cost: val,
                                            manual_price_override: true,
                                            manual_override: true,
                                          };
                                        }
                                        return it;
                                      });
                                      const calculation = calculateProcedurePricing({ items: newItems, catalog, bundles, taxRate: 0 });
                                      setForm(f => ({ ...f, items: calculation.items, total_cost: calculation.totals.total }));
                                    }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItem(item.index)}
                                    title={t("Remove")}
                                    aria-label={t("Remove item")}
                                    style={{
                                      border: "none",
                                      background: "none",
                                      color: "var(--danger)",
                                      cursor: "pointer",
                                      padding: "4px",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                    }}
                                  >
                                    <Trash2 size={16} />
                                  </button>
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
                              <div key={`bundle-${key}`} style={{ marginTop: 12, border: `1px solid ${status?.intact ? "#BBF7D0" : "var(--bg-subtle)"}`, borderRadius: 6, overflow: "hidden" }}>
                                <div style={{ background: status?.intact ? "#F0FDF4" : "var(--bg-surface)", padding: "8px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                  <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                                    <Package size={14} /> {first.source_bundle_name || t("Bundle")}
                                  </div>
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <div style={{ fontSize: 12, color: status?.intact ? "var(--success)" : "var(--warning)", fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
                                      {status?.intact ? (
                                        <>
                                          <CheckCircle2 size={13} /> {t("Bundle Discount Applied")}
                                        </>
                                      ) : (
                                        <>
                                          <AlertTriangle size={13} /> {t("Modified")}
                                        </>
                                      )} · ${bundleTotal.toFixed(2)}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveItem(first.index)}
                                      title={t("Remove")}
                                      aria-label={t("Remove item")}
                                      style={{
                                        border: "none",
                                        background: "none",
                                        color: "var(--danger)",
                                        cursor: "pointer",
                                        padding: "2px",
                                        display: "flex",
                                        alignItems: "center",
                                      }}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </div>
                                <div style={{ padding: "8px 12px" }}>
                                  {groupItems.map(item => {
                                    const displayPrice = item.discounted_unit_price ?? item.unit_price ?? item.cost;
                                    const originalPrice = item.unit_price ?? item.cost;
                                    const hasDiscount = item.discounted_unit_price != null && Number(item.discounted_unit_price) < Number(originalPrice);
                                    return (
                                      <div key={`item-${item.index}`} className="mobile-grid-1" style={{ display: "grid", gridTemplateColumns: "2fr 1fr auto", gap: 8, marginTop: 8, alignItems: "center" }}>
                                        <div style={{ fontSize: 13 }}>
                                          {item.procedure_name || item.template_name || t("Procedure")}
                                          {hasDiscount && (
                                            <span style={{ fontSize: 11, color: "var(--text-muted)", marginInlineStart: 6, textDecoration: "line-through" }}>
                                              ${Number(originalPrice).toFixed(2)}
                                            </span>
                                          )}
                                        </div>
                                        <input
                                          type="number"
                                          value={item.discounted_unit_price ?? item.unit_price ?? item.cost ?? ""}
                                          style={iStyle}
                                          onChange={(e) => {
                                            const val = e.target.value === "" ? 0 : Number(e.target.value);
                                            const newItems = form.items.map((it, idx) => {
                                              if (idx === item.index) {
                                                return {
                                                  ...it,
                                                  unit_price: val,
                                                  cost: val,
                                                  discounted_unit_price: val,
                                                  manual_price_override: true,
                                                  manual_override: true,
                                                };
                                              }
                                              return it;
                                            });
                                            const calculation = calculateProcedurePricing({ items: newItems, catalog, bundles, taxRate: 0 });
                                            setForm(f => ({ ...f, items: calculation.items, total_cost: calculation.totals.total }));
                                          }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveItem(item.index)}
                                          title={t("Remove")}
                                          aria-label={t("Remove item")}
                                          style={{
                                            border: "none",
                                            background: "none",
                                            color: "var(--danger)",
                                            cursor: "pointer",
                                            padding: "4px",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                          }}
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          });
                        })()}
                        <div style={{ textAlign: "end", marginTop: 10, fontWeight: 700 }}>
                          {t("Total:")} ${Number(form.total_cost || 0).toFixed(2)}
                        </div>
                      </>
                    )}
                    <Input
                      label={t("Treatment Type (Custom)")}
                      value={form.treatment_type}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          treatment_type: e.target.value,
                          template_id: "",
                        }))
                      }
                      placeholder={t("e.g. Cleaning, Root Canal, Filling...")}
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <Input
                      label={t("Notes")}
                      value={form.notes}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, notes: e.target.value }))
                      }
                      placeholder={t("Any special notes...")}
                    />
                  </div>
                </div>
                {formError && (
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
                    {formError}
                  </div>
                )}
                <div className="flex flex-col md:flex-row gap-3 mt-5">
                  <Button variant="secondary" onClick={() => setShowForm(false)} style={{ flex: 1 }}>
                    {t("Cancel")}
                  </Button>
                  <Button type="submit" disabled={saving} style={{ flex: 2 }}>
                    {saving ? t("Saving...") : t("Book Appointment")}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Insufficient Materials Warning Modal */}
        <InsufficientMaterialsModal
          isOpen={showMaterialWarning}
          shortages={materialShortages}
          loading={saving}
          onContinue={() => {
            setShowMaterialWarning(false);
            handleSave(null, true);
          }}
          onCancel={() => {
            setShowMaterialWarning(false);
            setMaterialShortages([]);
          }}
        />

        {/* Appointment Cancellation Supply Triage Modal */}
        <AppointmentSupplyTriageModal
          isOpen={triageModalOpen}
          appointment={triageAppt}
          loading={triageLoading}
          onConfirm={handleConfirmTriage}
          onCancel={() => {
            setTriageModalOpen(false);
            setTriageAppt(null);
          }}
        />

        {/* View Appointment Details Modal */}
        {viewModalOpen && selectedAppt && (
          <div
            className="mobile-bottom-sheet"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 110,
              padding: 20,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderRadius: 14,
                width: "100%",
                maxWidth: 580,
                maxHeight: "90vh",
                overflowY: "auto",
                boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)",
              }}
            >
              {/* Header */}
              <div
                style={{
                  padding: "18px 24px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  backgroundColor: "var(--bg-app)",
                }}
              >
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", display: "flex", alignItems: "center", gap: 8 }}>
                    <Calendar size={18} /> {t("Appointment")} #{selectedAppt.id}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    {t("Created")}: {new Date(selectedAppt.created_at || Date.now()).toLocaleDateString(locale)}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <StatusPickerPill
                    currentStatus={selectedAppt.status}
                    onSelectStatus={(newStatus) => {
                      updateStatus(selectedAppt.id, newStatus);
                    }}
                  />
                  <button
                    onClick={() => setViewModalOpen(false)}
                    style={{
                      border: "none",
                      background: "none",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      color: "var(--text-muted)",
                      padding: 4,
                    }}
                    title={t("Close")}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div style={{ padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16 }}>
                
                {/* Patient Card */}
                <div style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 10,
                  padding: "14px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", display: "flex", alignItems: "center", gap: 6 }}>
                      <User size={16} /> {selectedAppt.patient_name}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4, display: "flex", flexWrap: "wrap", gap: 12 }}>
                      <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <FileText size={13} /> {t("File:")} <strong>{selectedAppt.file_number}</strong>
                      </span>
                      {selectedAppt.patient_phone && (
                        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <Phone size={13} /> {selectedAppt.patient_phone}
                        </span>
                      )}
                    </div>
                  </div>
                  <a
                    href={`/patients/${selectedAppt.patient_id}`}
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--primary)",
                      textDecoration: "none",
                      padding: "6px 12px",
                      borderRadius: 6,
                      border: "1px solid var(--primary-border)",
                      backgroundColor: "var(--primary-bg)",
                    }}
                  >
                    {t("View Profile")} ↗
                  </a>
                </div>

                {/* Appointment Schedule & Duration */}
                <div style={{
                  backgroundColor: "var(--bg-app)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 10,
                  padding: "14px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-secondary)" }}>
                    {t("Schedule & Duration")}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t("Date & Time")}</div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-main)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                        <Calendar size={14} /> {new Date(selectedAppt.scheduled_at).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 500, color: "var(--primary)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                        <Clock size={14} /> {formatTime(selectedAppt.scheduled_at, locale)}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t("Duration")}</div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text-main)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                        <Clock size={14} /> {selectedAppt.duration_minutes || 30} {t("minutes")}
                      </div>
                    </div>
                  </div>

                  {/* Quick Duration Adjustment Buttons */}
                  <div style={{ borderTop: "1px solid var(--bg-subtle)", paddingTop: 10, marginTop: 4 }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6 }}>{t("Quick Adjust Duration:")}</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {[15, 30, 45, 60, 90, 120].map(mins => (
                        <button
                          key={mins}
                          onClick={() => handleQuickDurationChange(mins)}
                          style={{
                            fontSize: 11,
                            fontWeight: (selectedAppt.duration_minutes || 30) === mins ? 700 : 500,
                            padding: "3px 8px",
                            borderRadius: 6,
                            border: `1px solid ${(selectedAppt.duration_minutes || 30) === mins ? "var(--primary)" : "var(--border-color)"}`,
                            backgroundColor: (selectedAppt.duration_minutes || 30) === mins ? "var(--primary-bg)" : "var(--bg-surface)",
                            color: (selectedAppt.duration_minutes || 30) === mins ? "var(--primary)" : "var(--text-main)",
                            cursor: "pointer",
                          }}
                        >
                          {mins}m
                        </button>
                      ))}
                      <button
                        onClick={() => handleQuickDurationChange((selectedAppt.duration_minutes || 30) + 15)}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: 6,
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--success)",
                          cursor: "pointer",
                        }}
                      >
                        +15m
                      </button>
                      <button
                        onClick={() => handleQuickDurationChange(Math.max(5, (selectedAppt.duration_minutes || 30) - 15))}
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: "3px 8px",
                          borderRadius: 6,
                          border: "1px solid var(--border-color)",
                          backgroundColor: "var(--bg-surface)",
                          color: "var(--danger)",
                          cursor: "pointer",
                        }}
                      >
                        -15m
                      </button>
                    </div>
                  </div>
                </div>

                {/* Staff & Chair */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div style={{ backgroundColor: "var(--bg-app)", border: "1px solid var(--border-color)", borderRadius: 10, padding: "12px 14px" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t("Assigned Dentist")}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                      <UserCog size={14} /> {selectedAppt.dentist_name || t("Not assigned")}
                    </div>
                  </div>
                  <div style={{ backgroundColor: "var(--bg-app)", border: "1px solid var(--border-color)", borderRadius: 10, padding: "12px 14px" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{t("Chair / Room")}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                      <Armchair size={14} /> {selectedAppt.chair_name || t("Not assigned")}{selectedAppt.chair_room ? ` (${selectedAppt.chair_room})` : ""}
                    </div>
                  </div>
                </div>

                {/* Procedures & Items */}
                <div style={{ backgroundColor: "var(--bg-app)", border: "1px solid var(--border-color)", borderRadius: 10, padding: "14px 16px" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-secondary)", marginBottom: 8 }}>
                    {t("Treatment & Procedures")} ({selectedAppt.procedures?.length || 0})
                  </div>
                  {selectedAppt.procedures && selectedAppt.procedures.length > 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {selectedAppt.procedures.map((proc, pIdx) => (
                        <div
                          key={pIdx}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "8px 10px",
                            backgroundColor: "var(--bg-surface)",
                            borderRadius: 6,
                            border: "1px solid var(--bg-subtle)",
                            fontSize: 13,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <CustomToothIcon size={14} />
                            <span style={{ fontWeight: 600, color: "var(--text-main)" }}>{proc.template_name || proc.procedure_name || t("Procedure")}</span>
                            {proc.source_bundle_name && (
                              <span style={{ fontSize: 11, color: "var(--text-muted)", display: "inline-flex", alignItems: "center", gap: 3 }}>
                                (<Package size={11} /> {proc.source_bundle_name})
                              </span>
                            )}
                          </div>
                          <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                            {(proc.cost != null || proc.cost_override != null || proc.default_cost != null)
                              ? format(proc.cost || proc.cost_override || proc.default_cost || 0)
                              : "-"}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: "var(--text-secondary)", fontStyle: "italic" }}>
                      {selectedAppt.treatment_type || t("General Procedure")}
                    </div>
                  )}
                </div>

                {/* Linked Lab Orders */}
                {selectedAppt.lab_orders && selectedAppt.lab_orders.length > 0 && (
                  <div style={{ backgroundColor: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.3)", borderRadius: 10, padding: "14px 16px" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#10B981", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                      <TestTube size={15} /> {t("Linked Lab Restorations")} ({selectedAppt.lab_orders.length})
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {selectedAppt.lab_orders.map((lo, lIdx) => (
                        <div
                          key={lIdx}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "8px 10px",
                            backgroundColor: "var(--bg-surface)",
                            borderRadius: 6,
                            border: "1px solid var(--border-color)",
                            fontSize: 13,
                          }}
                        >
                          <div>
                            <span style={{ fontWeight: 600, color: "var(--text-main)" }}>{lo.item_name}</span>
                            <span style={{ fontSize: 11, color: "var(--text-muted)", marginInlineStart: 6 }}>({lo.lab_name})</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                              {t("Fee")}: {lo.patient_fee != null ? format(lo.patient_fee) : "-"}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: 6,
                                backgroundColor: lo.status === "received" ? "#D1FAE5" : lo.status === "delivered" ? "#EEF2FF" : "#FEF3C7",
                                color: lo.status === "received" ? "#047857" : lo.status === "delivered" ? "#4338CA" : "#D97706",
                                border: `1px solid ${lo.status === "received" ? "#A7F3D0" : lo.status === "delivered" ? "#C7D2FE" : "#FDE68A"}`,
                                textTransform: "capitalize",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              {lo.status === "received" || lo.status === "delivered" ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                              {lo.status === "received" ? t("Received") : lo.status === "delivered" ? t("Delivered") : lo.status === "sent" ? t("Sent") : lo.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes */}
                {selectedAppt.notes && (
                  <div style={{ backgroundColor: "var(--bg-app)", border: "1px solid var(--border-color)", borderRadius: 10, padding: "12px 14px" }}>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>{t("Notes")}</div>
                    <div style={{ fontSize: 13, color: "var(--text-main)", fontStyle: "italic", display: "flex", alignItems: "flex-start", gap: 6 }}>
                      <FileText size={14} style={{ marginTop: 2, flexShrink: 0 }} />
                      <span>{selectedAppt.notes}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div
                style={{
                  padding: "16px 24px",
                  borderTop: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  backgroundColor: "var(--bg-app)",
                }}
              >
                <div style={{ display: "flex", gap: 8 }}>
                  <Button
                    variant="secondary"
                    onClick={() => handleOpenEdit(selectedAppt)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <Pencil size={14} /> {t("Edit Appointment")}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => routerNavigate(selectedAppt?.patient_id ? `/financial?patient_id=${selectedAppt.patient_id}&new=true` : `/financial`)}
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <CircleDollarSign size={14} /> {t("Create Invoice")}
                  </Button>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => {
                      setViewModalOpen(false);
                      deleteAppointment(selectedAppt.id);
                    }}
                    style={{
                      padding: "8px 14px",
                      borderRadius: 8,
                      border: "1px solid var(--danger-border)",
                      backgroundColor: "var(--danger-bg)",
                      color: "var(--danger)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Trash2 size={14} /> {t("Delete")}
                  </button>
                  <Button variant="secondary" onClick={() => setViewModalOpen(false)}>
                    {t("Close")}
                  </Button>
                </div>
              </div>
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
  fontWeight: 500,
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
