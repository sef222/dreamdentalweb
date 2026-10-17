"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { cachedFetch, invalidateCache, prefetchCached } from "@/utils/cache";
import { calculateProcedurePricing, normalizeProcedureCatalog, applyPricingRuleToItems } from "@/utils/pricing-engine";
import { CheckCircle2, Hourglass, ClipboardList, Search, X, CircleDollarSign, FileText } from "lucide-react";
import { toast } from "sonner";

const STATUS_COLORS = {
  draft: "var(--text-secondary)",
  pending: "var(--warning)",
  partial: "var(--primary)",
  paid: "var(--success)",
  cancelled: "var(--danger)",
  overdue: "var(--danger)",
};
const STATUS_BG = {
  draft: "var(--bg-surface)",
  pending: "var(--warning-bg)",
  partial: "var(--primary-bg)",
  paid: "var(--success-bg)",
  cancelled: "var(--danger-bg)",
  overdue: "var(--danger-bg)",
};

export default function FinancialPage() {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { formatDate, formatTime } = useTime();
  const money = useCurrency();
  const [tab, setTab] = useState("invoices");
  const [invoices, setInvoices] = useState([]);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState("all");
  const [payments, setPayments] = useState([]);
  const [stats, setStats] = useState(null);

  const displayInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (invoiceStatusFilter !== "all" && inv.status !== invoiceStatusFilter) {
        return false;
      }
      if (!invoiceSearch.trim()) return true;
      const q = invoiceSearch.toLowerCase().trim();
      const numStr = (inv.invoice_number || `INV-${String(inv.id).padStart(6, "0")}`).toLowerCase();
      const patName = (inv.patient_name || "").toLowerCase();
      const fileNum = (inv.file_number || "").toLowerCase();
      const idStr = String(inv.id);
      return (
        numStr.includes(q) ||
        patName.includes(q) ||
        fileNum.includes(q) ||
        idStr === q
      );
    });
  }, [invoices, invoiceSearch, invoiceStatusFilter]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [syncWarning, setSyncWarning] = useState("");
  const [showInvForm, setShowInvForm] = useState(false);
  const [showPayForm, setShowPayForm] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [payPatientSearch, setPayPatientSearch] = useState("");
  const [payPatients, setPayPatients] = useState([]);
  const [selectedPayPatient, setSelectedPayPatient] = useState(null);
  const [patientSearch, setPatientSearch] = useState("");
  const [patients, setPatients] = useState([]);
  const [procedureCatalog, setProcedureCatalog] = useState(() => normalizeProcedureCatalog());
  const [bundles, setBundles] = useState([]);
  const [pricingData, setPricingData] = useState([]); // raw pricing rows from catalog
  const [saving, setSaving] = useState(false);
  const [loadingUnbilled, setLoadingUnbilled] = useState(false);
  const [invForm, setInvForm] = useState({
    patient_id: "",
    items: [{ description: "", quantity: 1, unit_price: 0, selected: true }],
    discount: 0,
    discount_type: "fixed",
    tax_rate: 0,
    notes: "",
    pricing_rule_id: "",
    pricing_rule_name: "",
  });
  const [defaultTaxRate, setDefaultTaxRate] = useState(0);
  const [payForm, setPayForm] = useState({
    invoice_id: "",
    patient_id: "",
    amount: "",
    method: "cash",
    reference_number: "",
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [invData, payData] = await Promise.all([
        cachedFetch("/api/financial/invoices", 30 * 1000),
        cachedFetch("/api/financial/payments", 30 * 1000),
      ]);
      setInvoices(invData.invoices || []);
      setStats(invData.stats);
      setPayments(payData.payments || []);
    } catch (e) {
      setError("Failed to load financial data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    prefetchCached("/api/patients?limit=8", 2 * 60 * 1000);
    prefetchCached("/api/procedures?limit=200", 5 * 60 * 1000);
    cachedFetch("/api/procedures/catalog?active_only=true", 60 * 1000)
      .then((data) => {
        setBundles(data.bundles || []);
        setPricingData(data.pricing || []);
        setProcedureCatalog(normalizeProcedureCatalog(data.templates || [], data.bundles || [], data.pricing || []));
      })
      .catch(() => {});
    cachedFetch("/api/settings", 5 * 60 * 1000)
      .then((data) => {
        const rate = parseFloat(data?.settings?.tax_rate ?? 0);
        setDefaultTaxRate(rate);
        setInvForm((f) => ({ ...f, tax_rate: rate }));
      })
      .catch(() => {});
  }, []);

  const searchPatients = async (q) => {
    if (!q) {
      setPatients([]);
      return;
    }
    try {
      const d = await cachedFetch(
        `/api/patients?search=${encodeURIComponent(q)}&limit=8`,
        2 * 60 * 1000,
      );
      setPatients(d.patients || []);
    } catch {
      setPatients([]);
    }
  };

  const searchPayPatients = async (q) => {
    setPayPatientSearch(q);
    if (!q) {
      setPayPatients([]);
      return;
    }
    try {
      const d = await cachedFetch(
        `/api/patients?search=${encodeURIComponent(q)}&limit=8`,
        2 * 60 * 1000,
      );
      setPayPatients(d.patients || []);
    } catch {
      setPayPatients([]);
    }
  };

  const loadPatientUnbilled = async (patientId) => {
    setLoadingUnbilled(true);
    try {
      const d = await cachedFetch(`/api/patients/${patientId}/unbilled`, 15 * 1000);
      if (d.items && d.items.length > 0) {
        setInvForm((f) => {
          // Apply current pricing rule to the freshly loaded items
          const rawItems = d.items.map((item) => ({ ...item, selected: true }));
          const pricedItems = f.pricing_rule_id
            ? applyPricingRuleToItems(rawItems, procedureCatalog, f.pricing_rule_id)
            : rawItems;
          return { ...f, items: pricedItems };
        });
      } else {
        setInvForm((f) => ({
          ...f,
          items: [{ description: "", quantity: 1, unit_price: 0, selected: true }],
        }));
      }
    } catch (e) {
      console.error("Failed to load unbilled items", e);
    } finally {
      setLoadingUnbilled(false);
    }
  };

  const addItem = () =>
    setInvForm((f) => ({
      ...f,
      items: [...f.items, { description: "", quantity: 1, unit_price: 0, selected: true }],
    }));
  const removeItem = (i) =>
    setInvForm((f) => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }));
  const updateItem = (i, key, val) =>
    setInvForm((f) => ({
      ...f,
      items: f.items.map((it, idx) => (idx === i ? { ...it, [key]: val } : it)),
    }));

  const groupedInvoiceItems = useMemo(() => {
    const groups = new Map();
    invForm.items.forEach((item, index) => {
      const key =
        (item.bundle_instance_id && `${item.source_bundle_name || "Bundle"} #${item.bundle_instance_id}`) ||
        item.group_title ||
        (item.appointment_id ? `Appointment #${item.appointment_id}` : "Manual items");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ ...item, index });
    });
    return [...groups.entries()].map(([title, items]) => ({ title, items }));
  }, [invForm.items]);

  // Derive unique pricing rule options from loaded pricing data
  const pricingRuleOptions = useMemo(() => {
    const seen = new Set();
    const rules = [];
    for (const p of pricingData) {
      if (p.pricing_type && !seen.has(p.pricing_type)) {
        seen.add(p.pricing_type);
        rules.push({ value: p.pricing_type, label: p.label || p.pricing_type });
      }
    }
    return rules;
  }, [pricingData]);

  const totals = useMemo(() => {
    const calculation = calculateProcedurePricing({
      items: invForm.items,
      catalog: procedureCatalog,
      bundles,
      pricingRuleId: invForm.pricing_rule_id || "",
      invoiceDiscount: invForm.discount,
      invoiceDiscountType: invForm.discount_type,
      taxRate: invForm.tax_rate,
    });
    return {
      subtotal: calculation.totals.subtotal,
      discountAmt: calculation.totals.manualDiscount,
      bundleDiscount: calculation.totals.bundleDiscount,
      taxAmt: calculation.totals.taxAmount,
      total: calculation.totals.total,
    };
  }, [bundles, invForm.items, invForm.discount, invForm.discount_type, invForm.tax_rate, invForm.pricing_rule_id, procedureCatalog]);

  const { subtotal, discountAmt, bundleDiscount, taxAmt, total } = totals;

  // When the pricing rule changes, re-apply prices to all items live
  const handlePricingRuleChange = (newRuleId, newRuleName) => {
    setInvForm((f) => {
      const updatedItems = applyPricingRuleToItems(f.items, procedureCatalog, newRuleId);
      return {
        ...f,
        pricing_rule_id: newRuleId,
        pricing_rule_name: newRuleName,
        items: updatedItems,
      };
    });
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...invForm,
        pricing_rule_id: invForm.pricing_rule_id || null,
        pricing_rule_name: invForm.pricing_rule_name || null,
        items: invForm.items.filter(i => i.selected !== false)
      };
      if (payload.items.length === 0) {
        setError("Please select at least one item to invoice.");
        setSaving(false);
        return;
      }
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/financial/invoices", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error);
        setSaving(false);
        return;
      }
      invalidateCache("/api/financial/invoices");
      invalidateCache("/api/financial/payments");
      invalidateCache(`/api/patients/${invForm.patient_id}/unbilled`);
      setShowInvForm(false);
      setInvForm({
        patient_id: "",
        items: [{ description: "", quantity: 1, unit_price: 0, selected: true }],
        discount: 0,
        discount_type: "fixed",
        tax_rate: defaultTaxRate,
        notes: "",
        pricing_rule_id: "",
        pricing_rule_name: "",
      });
      setPatientSearch("");
      load();
      if (d.invoice) {
        openPayment(d.invoice);
      }
    } catch (e) {
      setError("Failed to create invoice");
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePayment = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSyncWarning("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/financial/payments", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error);
        setSaving(false);
        return;
      }
      if (d.commission_sync_warning) {
        const warnMsg = t("Payment recorded, but commission sync could not be completed automatically. Please run Sync Commissions in Payroll.");
        setSyncWarning(warnMsg);
        toast.warning(warnMsg);
      }
      invalidateCache("/api/financial/invoices");
      invalidateCache("/api/financial/payments");
      setShowPayForm(false);
      setSelectedInvoice(null);
      setSelectedPayPatient(null);
      setPayPatientSearch("");
      setPayPatients([]);
      setPayForm({
        invoice_id: "",
        patient_id: "",
        amount: "",
        method: "cash",
        reference_number: "",
        notes: "",
      });
      load();
    } catch (e) {
      setError("Failed to record payment");
    } finally {
      setSaving(false);
    }
  };

  const openPayment = (inv) => {
    setSelectedInvoice(inv);
    setSelectedPayPatient(null);
    setPayPatientSearch("");
    setPayPatients([]);
    const invOutstanding = inv.status === 'paid' || inv.status === 'cancelled'
      ? 0
      : (inv.outstanding !== undefined
          ? parseFloat(inv.outstanding || 0)
          : Math.max(0, parseFloat(inv.total || 0) - parseFloat(inv.paid_amount || 0)));
    setPayForm({
      invoice_id: inv.id,
      patient_id: inv.patient_id,
      amount: invOutstanding.toFixed(2),
      method: "cash",
      reference_number: "",
      notes: "",
    });
    setShowPayForm(true);
  };

  const openNewPayment = () => {
    setSelectedInvoice(null);
    setSelectedPayPatient(null);
    setPayPatientSearch("");
    setPayPatients([]);
    setPayForm({
      invoice_id: "",
      patient_id: "",
      amount: "",
      method: "cash",
      reference_number: "",
      notes: "",
    });
    setShowPayForm(true);
  };

  const handleCancelInvoice = async (invoiceId, invoiceNumber) => {
    if (!window.confirm(`Are you sure you want to void/cancel invoice ${invoiceNumber}? Linked procedures will be returned to unbilled.`)) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/financial/invoices", {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: invoiceId, action: "cancel" }),
      });
      const d = await res.json();
      if (!res.ok) {
        toast.error(d.error || t("Failed to cancel invoice"));
        return;
      }
      invalidateCache("/api/financial/invoices");
      load();
    } catch (e) {
      toast.error(t("Failed to cancel invoice"));
    }
  };

  const fmt = (n) => money.format(n);

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen" style={{ fontFamily: "Inter, sans-serif" }}>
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
                letterSpacing: "-0.02em",
              }}
            >
              {t("Financial / Invoicing")}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
              {t("Invoices, payments, and revenue")}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={openNewPayment}
              style={{
                padding: "9px 16px",
                backgroundColor: "var(--bg-surface)",
                color: "var(--primary)",
                border: "1px solid var(--primary-border)",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + {t("Payment")}
            </button>
            <button
              onClick={() => setShowInvForm(true)}
              style={{
                padding: "9px 16px",
                backgroundColor: "var(--primary)",
                color: "var(--bg-surface)",
                border: "none",
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              + {t("Invoice")}
            </button>
          </div>
        </div>

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
            {[
              {
                label: t("Total Invoiced"),
                value: fmt(stats.total_amount),
                icon: FileText,
                color: "var(--primary)",
              },
              {
                label: t("Total Collected"),
                value: fmt(stats.total_paid),
                icon: CheckCircle2,
                color: "var(--success)",
              },
              {
                label: t("Outstanding"),
                value: fmt(stats.total_outstanding),
                icon: Hourglass,
                color: "var(--danger)",
              },
              {
                label: t("Total Invoices"),
                value: parseInt(stats.total_count).toLocaleString(),
                icon: ClipboardList,
                color: "#8B5CF6",
              },
            ].map((s) => (
              <div
                key={s.label}
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 10,
                  padding: "16px 20px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 6,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      fontWeight: 500,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {s.label}
                  </div>
                  {s.icon && (
                    <div style={{ color: s.color }}>
                      {typeof s.icon === 'function' || (s.icon && typeof s.icon === 'object') ? <s.icon className="h-4 w-4" /> : s.icon}
                    </div>
                  )}
                </div>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: s.color,
                    letterSpacing: "-0.02em",
                  }}
                >
                  {s.value}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div
          className="mobile-scroll-x"
          style={{
            borderBottom: "1px solid var(--border-color)",
            marginBottom: 20,
            display: "flex",
            gap: 0,
          }}
        >
          {[
            ["invoices", "Invoices"],
            ["payments", "Payments"],
            ["payroll", "Payroll Management"],
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => {
                if (v === "payroll") navigate("/payroll");
                else setTab(v);
              }}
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

        {syncWarning && (
          <div
            role="status"
            style={{
              backgroundColor: "var(--warning-bg)",
              border: "1px solid var(--warning)",
              borderRadius: 8,
              padding: "10px 14px",
              color: "var(--warning)",
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {syncWarning}
          </div>
        )}

        {/* Invoices Table */}
        {tab === "invoices" && (
          <div>
            {/* Search & Status Filter Controls */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              {/* Status Filter Tabs */}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {[
                  { id: "all", label: "All Invoices" },
                  { id: "pending", label: "Pending" },
                  { id: "partial", label: "Partial" },
                  { id: "paid", label: "Paid" },
                  { id: "overdue", label: "Overdue" },
                  { id: "cancelled", label: "Cancelled" },
                ].map((sTab) => (
                  <button
                    key={sTab.id}
                    onClick={() => setInvoiceStatusFilter(sTab.id)}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor:
                        invoiceStatusFilter === sTab.id
                          ? "var(--primary)"
                          : "var(--bg-surface)",
                      color:
                        invoiceStatusFilter === sTab.id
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

              {/* Invoice & Patient Search Box */}
              <div style={{ position: "relative", minWidth: 260 }}>
                <input
                  type="text"
                  placeholder={t("Search invoice #, patient, file #...")}
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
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
                {invoiceSearch && (
                  <button
                    onClick={() => setInvoiceSearch("")}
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

            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 12,
                overflow: "hidden",
              }}
            >
              <div className="mobile-scroll-x" style={{ overflowX: "auto" }}>
                <table className="responsive-table w-full border-collapse text-sm">
                  <thead>
                    <tr
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderBottom: "1px solid var(--border-color)",
                      }}
                    >
                      {[
                        "Invoice #",
                        "Patient",
                        "Date",
                        "Total",
                        "Paid",
                        "Outstanding",
                        "Status",
                        "Actions",
                      ].map((h) => (
                        <th
                          key={h}
                          style={{
                            padding: "11px 14px",
                            textAlign: ["Total", "Paid", "Outstanding", "Actions"].includes(h) ? "end" : "start",
                            fontSize: 12,
                            fontWeight: 600,
                            color: "var(--text-secondary)",
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td
                          colSpan={8}
                          style={{
                            textAlign: "center",
                            padding: 40,
                            color: "var(--text-muted)",
                          }}
                        >
                          {t("Loading...")}
                        </td>
                      </tr>
                    ) : displayInvoices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          style={{
                            textAlign: "center",
                            padding: 40,
                            color: "var(--text-muted)",
                          }}
                        >
                          {invoiceSearch || invoiceStatusFilter !== "all"
                            ? "No matching invoices found"
                            : "No invoices yet"}
                        </td>
                      </tr>
                    ) : (
                      displayInvoices.map((inv, i) => {
                      const paid = inv.status === 'paid' ? parseFloat(inv.total || 0) : parseFloat(inv.paid_amount || 0);
                      const outstanding = inv.status === 'paid' || inv.status === 'cancelled' ? 0 : (inv.outstanding !== undefined ? parseFloat(inv.outstanding || 0) : Math.max(0, parseFloat(inv.total || 0) - paid));
                      return (
                        <tr
                          key={inv.id}
                          style={{
                            borderBottom:
                              i < invoices.length - 1
                                ? "1px solid var(--bg-subtle)"
                                : "none",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.backgroundColor =
                              "transparent")
                          }
                        >
                          <td data-label="Invoice #" style={{ padding: "11px 14px", textAlign: "start" }}>
                            <span
                              style={{
                                fontWeight: 600,
                                color: "var(--text-main)",
                                fontFamily: "monospace",
                                fontSize: 13,
                              }}
                            >
                              <bdi dir="ltr">{inv.invoice_number}</bdi>
                            </span>
                          </td>
                          <td data-label="Patient" style={{ padding: "11px 14px", textAlign: "start" }}>
                            <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                              {inv.patient_name}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              <bdi dir="ltr">{inv.file_number}</bdi>
                            </div>
                          </td>
                          <td
                            data-label="Date"
                            style={{
                              padding: "11px 14px",
                              color: "var(--text-secondary)",
                              fontSize: 13,
                              textAlign: "start",
                            }}
                          >
                            {formatDate(inv.created_at)}
                          </td>
                          <td
                            data-label="Total"
                            style={{
                              padding: "11px 14px",
                              fontWeight: 600,
                              color: "var(--text-main)",
                              textAlign: "end",
                            }}
                          >
                            {fmt(inv.total)}
                          </td>
                          <td
                            data-label="Paid"
                            style={{
                              padding: "11px 14px",
                              color: "var(--success)",
                              fontWeight: 500,
                              textAlign: "end",
                            }}
                          >
                            {fmt(paid)}
                          </td>
                          <td
                            data-label="Outstanding"
                            style={{
                              padding: "11px 14px",
                              color: outstanding > 0 ? "var(--danger)" : "var(--text-secondary)",
                              fontWeight: outstanding > 0 ? 600 : 400,
                              textAlign: "end",
                            }}
                          >
                            {fmt(outstanding)}
                          </td>
                          <td data-label="Status" style={{ padding: "11px 14px", textAlign: "start" }}>
                            <span
                              style={{
                                backgroundColor:
                                  STATUS_BG[inv.status] || "var(--bg-app)",
                                color: STATUS_COLORS[inv.status] || "var(--text-secondary)",
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "3px 8px",
                                borderRadius: 999,
                                border: "1px solid currentcolor",
                              }}
                            >
                              {inv.status.toUpperCase()}
                            </span>
                          </td>
                          <td data-label="Actions" style={{ padding: "11px 14px", textAlign: "end" }}>
                            {inv.status !== "paid" &&
                              inv.status !== "cancelled" && (
                                <div style={{ display: "flex", gap: 6 }}>
                                  <button
                                    onClick={() => openPayment(inv)}
                                    style={{
                                      color: "var(--success)",
                                      border: "1px solid #BBF7D0",
                                      backgroundColor: "#F0FDF4",
                                      borderRadius: 6,
                                      padding: "4px 10px",
                                      fontSize: 12,
                                      cursor: "pointer",
                                      fontWeight: 500,
                                    }}
                                  >
                                    Record Payment
                                  </button>
                                  <button
                                    onClick={() => handleCancelInvoice(inv.id, inv.invoice_number)}
                                    style={{
                                      color: "var(--danger)",
                                      border: "1px solid var(--danger-border, #FECACA)",
                                      backgroundColor: "var(--danger-bg, #FEF2F2)",
                                      borderRadius: 6,
                                      padding: "4px 8px",
                                      fontSize: 12,
                                      cursor: "pointer",
                                      fontWeight: 500,
                                    }}
                                    title={t("Void / Cancel Invoice")}
                                  >
                                    {t("Void")}
                                  </button>
                                </div>
                              )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )}

        {/* Payments Table */}
        {tab === "payments" && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <div className="mobile-scroll-x" style={{ overflowX: "auto" }}>
              <table className="responsive-table w-full border-collapse text-sm">
                <thead>
                  <tr
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderBottom: "1px solid var(--border-color)",
                    }}
                  >
                    {[
                      "Date & Time",
                      "Patient",
                      "Invoice #",
                      "Amount",
                      "Method",
                      "Received By",
                    ].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "11px 14px",
                          textAlign: h === "Amount" ? "end" : "start",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--text-secondary)",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}
                      >
                        {t(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          textAlign: "center",
                          padding: 40,
                          color: "var(--text-muted)",
                        }}
                      >
                        No payments recorded
                      </td>
                    </tr>
                  ) : (
                    payments.map((pay, i) => (
                      <tr
                        key={pay.id}
                        style={{
                          borderBottom:
                            i < payments.length - 1
                              ? "1px solid var(--bg-subtle)"
                              : "none",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.backgroundColor =
                            "transparent")
                        }
                      >
                        <td data-label="Date & Time"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontSize: 13,
                            textAlign: "start",
                          }}
                        >
                          <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                            {formatDate(pay.created_at)}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                            {formatTime(pay.created_at)}
                          </div>
                        </td>
                        <td data-label="Patient"
                          style={{
                            padding: "11px 14px",
                            fontWeight: 600,
                            color: "var(--text-main)",
                            textAlign: "start",
                          }}
                        >
                          {pay.patient_name}
                        </td>
                        <td data-label="Invoice #"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontFamily: "monospace",
                            fontSize: 13,
                            textAlign: "start",
                          }}
                        >
                          <bdi dir="ltr">{pay.invoice_number || "—"}</bdi>
                        </td>
                        <td data-label="Amount"
                          style={{
                            padding: "11px 14px",
                            fontWeight: 700,
                            color: "var(--success)",
                            textAlign: "end",
                          }}
                        >
                          {fmt(pay.amount)}
                        </td>
                        <td data-label="Method" style={{ padding: "11px 14px" }}>
                          <span
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              color: "var(--text-main)",
                              fontSize: 11,
                              fontWeight: 500,
                              padding: "2px 8px",
                              borderRadius: 999,
                              border: "1px solid var(--border-color)",
                              textTransform: "capitalize",
                            }}
                          >
                            {pay.method}
                          </span>
                        </td>
                        <td data-label="Received By"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontSize: 13,
                          }}
                        >
                          {pay.received_by_name || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Invoice Modal */}
        {showInvForm && (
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
                maxWidth: 640,
                maxHeight: "92vh",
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
                  Create Invoice
                </h2>
                <button
                  onClick={() => setShowInvForm(false)}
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
              <form onSubmit={handleCreateInvoice} style={{ padding: 24 }}>
                {/* Patient */}
                <div style={{ marginBottom: 16 }}>
                  <label style={fl}>{t("Patient")} *</label>
                  <input
                    style={fi}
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
                        position: "absolute",
                        zIndex: 10,
                        width: "100%",
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        marginTop: 4,
                        backgroundColor: "var(--bg-surface)",
                        maxHeight: 160,
                        overflowY: "auto",
                        boxShadow: "var(--shadow-md)"
                      }}
                    >
                      {patients.map((p) => (
                        <div
                          key={p.id}
                          onClick={async () => {
                            setInvForm((f) => ({ ...f, patient_id: p.id }));
                            setPatientSearch(
                              `${p.first_name} ${p.last_name} (${p.file_number})`,
                            );
                            setPatients([]);
                            loadPatientUnbilled(p.id);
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

                {/* Pricing Rule */}
                {pricingRuleOptions.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <label style={fl}>{t("Pricing Rule")}</label>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <select
                        value={invForm.pricing_rule_id || ""}
                        onChange={(e) => {
                          const selectedOption = pricingRuleOptions.find(r => r.value === e.target.value);
                          handlePricingRuleChange(e.target.value, selectedOption?.label || e.target.value);
                        }}
                        className="mobile-full"
                        style={{ ...fi, flex: 1, width: "100%" }}
                      >
                        <option value="">{t("— Default Price —")}</option>
                        {pricingRuleOptions.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                      {invForm.pricing_rule_id && (
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 12,
                            fontWeight: 600,
                            color: "var(--primary)",
                            backgroundColor: "var(--primary-bg)",
                            border: "1px solid var(--primary-border)",
                            borderRadius: 999,
                            padding: "3px 10px",
                          }}
                        >
                          <CircleDollarSign className="h-5 w-5 inline-block" /> {invForm.pricing_rule_name || invForm.pricing_rule_id} {t("pricing applied")}
                        </span>
                      )}
                    </div>
                    {invForm.pricing_rule_id && (
                      <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "4px 0 0" }}>
                        {t("Prices have been updated to the selected pricing tier. You can still manually edit any price below.")}
                      </p>
                    )}
                  </div>
                )}

                {/* Items */}
                <div style={{ marginBottom: 16 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 8,
                    }}
                  >
                    <label style={{ ...fl, margin: 0 }}>{t("Services / Items")}</label>
                    <button
                      type="button"
                      onClick={addItem}
                      style={{
                        fontSize: 12,
                        color: "var(--primary)",
                        border: "none",
                        background: "none",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                    >
                      + {t("Add Item")}
                    </button>
                  </div>
                  {loadingUnbilled ? (
                    <div className="skeleton-stack" style={{ marginBottom: 8 }}>
                      <div className="skeleton-line" />
                      <div className="skeleton-line short" />
                    </div>
                  ) : (
                    <>
                      {invForm.items.length > 0 && (
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "30px 1fr 80px 100px 30px",
                            gap: 8,
                            marginBottom: 4,
                            padding: "0 2px",
                            fontSize: 11,
                            fontWeight: 600,
                            color: "var(--text-secondary)",
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                          }}
                        >
                          <div></div>
                          <div>{t("Service / Description")}</div>
                          <div>{t("Qty")}</div>
                          <div>{t("Price")}</div>
                          <div></div>
                        </div>
                      )}
                      {invForm.items.map((item, index) => (
                        <div
                          key={index}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "30px 1fr 80px 100px 30px",
                            gap: 8,
                            marginBottom: 6,
                            alignItems: "center",
                            opacity: item.selected === false ? 0.5 : 1,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <input 
                              type="checkbox" 
                              checked={item.selected !== false}
                              onChange={(e) => updateItem(index, "selected", e.target.checked)}
                              style={{ width: 16, height: 16, cursor: "pointer", accentColor: "var(--primary)" }}
                            />
                          </div>

                          <input
                            value={item.description || item.name || item.procedure_name || ""}
                            onChange={(e) =>
                              updateItem(index, "description", e.target.value)
                            }
                            style={fi}
                            placeholder={t("Service description")}
                            required={item.selected !== false}
                          />

                          <input
                            type="number"
                            value={item.quantity ?? 1}
                            onChange={(e) =>
                              updateItem(index, "quantity", e.target.value)
                            }
                            style={fi}
                            placeholder={t("Qty")}
                            min={1}
                          />

                          <input
                            type="number"
                            value={item.unit_price ?? 0}
                            onChange={(e) =>
                              updateItem(index, "unit_price", e.target.value)
                            }
                            style={fi}
                            placeholder={t("Price")}
                            min={0}
                            step="0.01"
                          />

                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            style={{
                              border: "none",
                              background: "none",
                              color: "var(--danger)",
                              fontSize: 18,
                              fontWeight: "bold",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                            title={t("Remove item")}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>

                {/* Discount & Tax */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                  <div>
                    <label style={fl}>{t("Discount")}</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={invForm.discount}
                      onChange={(e) =>
                        setInvForm((f) => ({ ...f, discount: e.target.value }))
                      }
                      style={fi}
                    />
                  </div>
                  <div>
                    <label style={fl}>{t("Discount Type")}</label>
                    <select
                      value={invForm.discount_type}
                      onChange={(e) =>
                        setInvForm((f) => ({
                          ...f,
                          discount_type: e.target.value,
                        }))
                      }
                      style={fi}
                    >
                      <option value="fixed">{t("Fixed")} ({money.currency})</option>
                      <option value="percent">{t("Percent (%)")}</option>
                    </select>
                  </div>
                  <div>
                    <label style={fl}>{t("Tax Rate (%)")}</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={invForm.tax_rate}
                      onChange={(e) =>
                        setInvForm((f) => ({ ...f, tax_rate: e.target.value }))
                      }
                      style={fi}
                    />
                  </div>
                </div>

                {/* Totals */}
                <div
                  style={{
                    backgroundColor: "var(--bg-app)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 8,
                    padding: "14px 16px",
                    marginBottom: 16,
                  }}
                >
                  {[
                    [t("Subtotal"), subtotal],
                    [t("Bundle Discount"), -bundleDiscount],
                    [t("Discount"), -discountAmt],
                    [`${t("Tax")} (${invForm.tax_rate}%)`, taxAmt],
                  ].map(([l, v]) => (
                    <div
                      key={l}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 13,
                        color: "var(--text-secondary)",
                        marginBottom: 4,
                      }}
                    >
                      <span>{l}</span>
                      <span>{fmt(v)}</span>
                    </div>
                  ))}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 16,
                      fontWeight: 700,
                      color: "var(--text-main)",
                      marginTop: 8,
                      paddingTop: 8,
                      borderTop: "1px solid var(--border-color)",
                    }}
                  >
                    <span>{t("Total")}</span>
                    <span>{fmt(total)}</span>
                  </div>
                </div>

                <div style={{ marginBottom: 16 }}>
                  <label style={fl}>{t("Notes")}</label>
                  <textarea
                    value={invForm.notes}
                    onChange={(e) =>
                      setInvForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    rows={2}
                    style={{ ...fi, resize: "vertical" }}
                    placeholder={t("Invoice notes...")}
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
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => setShowInvForm(false)}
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
                    {saving ? t("Creating...") : t("Create Invoice")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Payment Modal */}
        {showPayForm && (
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
                maxWidth: 440,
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
                  Record Payment
                </h2>
                <button
                  onClick={() => {
                    setShowPayForm(false);
                    setSelectedInvoice(null);
                    setSelectedPayPatient(null);
                    setPayPatientSearch("");
                    setPayPatients([]);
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
              <form onSubmit={handleCreatePayment} style={{ padding: 24 }}>
                {selectedInvoice ? (() => {
                  const currentInvOutstanding = selectedInvoice.status === 'paid' || selectedInvoice.status === 'cancelled'
                    ? 0
                    : (selectedInvoice.outstanding !== undefined
                        ? parseFloat(selectedInvoice.outstanding || 0)
                        : Math.max(0, parseFloat(selectedInvoice.total || 0) - parseFloat(selectedInvoice.paid_amount || 0)));
                  const oldOutstanding = parseFloat(selectedInvoice.old_outstanding || 0);
                  const totalPatientOutstanding = currentInvOutstanding + oldOutstanding;

                  return (
                    <div
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        padding: "12px 14px",
                        marginBottom: 16,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: "var(--text-main)",
                          }}
                        >
                          Invoice {selectedInvoice.invoice_number || `INV-${selectedInvoice.id}`}
                          {selectedInvoice.patient_name ? ` — ${selectedInvoice.patient_name}` : ""}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedInvoice(null);
                            setPayForm((f) => ({ ...f, invoice_id: "", patient_id: "", amount: "" }));
                          }}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: "var(--primary)",
                            background: "none",
                            border: "1px solid var(--primary-border)",
                            borderRadius: 6,
                            padding: "2px 8px",
                            cursor: "pointer",
                          }}
                        >
                          {t("Change")}
                        </button>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8, fontSize: 13 }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span style={{ color: "var(--text-secondary)" }}>{t("Current Invoice Due:")}</span>
                          <span style={{ fontWeight: 600 }}>{fmt(currentInvOutstanding)}</span>
                        </div>
                        {oldOutstanding > 0 && (
                          <div style={{ display: "flex", justifyContent: "space-between" }}>
                            <span style={{ color: "#D97706" }}>{t("Old Outstanding (Prior Invoices):")}</span>
                            <span style={{ fontWeight: 600, color: "#D97706" }}>{fmt(oldOutstanding)}</span>
                          </div>
                        )}
                        <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 4, borderTop: "1px dashed var(--border-color)", fontWeight: 700 }}>
                          <span>{t("Total Outstanding:")}</span>
                          <span style={{ color: totalPatientOutstanding > 0 ? "var(--danger)" : "var(--success)" }}>{fmt(totalPatientOutstanding)}</span>
                        </div>
                      </div>
                      {oldOutstanding > 0 ? (
                        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                          <button
                            type="button"
                            onClick={() => setPayForm((f) => ({ ...f, amount: currentInvOutstanding.toFixed(2) }))}
                            style={{
                              flex: 1,
                              padding: "6px 8px",
                              fontSize: 11,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: "1px solid var(--border-color)",
                              backgroundColor: "var(--bg-surface)",
                              color: "var(--text-main)",
                              cursor: "pointer",
                            }}
                          >
                            {t("Pay Current Only")} ({fmt(currentInvOutstanding)})
                          </button>
                          <button
                            type="button"
                            onClick={() => setPayForm((f) => ({ ...f, amount: totalPatientOutstanding.toFixed(2) }))}
                            style={{
                              flex: 1,
                              padding: "6px 8px",
                              fontSize: 11,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: "1px solid var(--primary)",
                              color: "var(--primary)",
                              backgroundColor: "var(--bg-surface)",
                              cursor: "pointer",
                            }}
                          >
                            {t("Pay Total")} ({fmt(totalPatientOutstanding)})
                          </button>
                        </div>
                      ) : (
                        <div style={{ marginTop: 10 }}>
                          <button
                            type="button"
                            onClick={() => setPayForm((f) => ({ ...f, amount: currentInvOutstanding.toFixed(2) }))}
                            style={{
                              width: "100%",
                              padding: "6px 8px",
                              fontSize: 11,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: "1px solid var(--primary)",
                              color: "var(--primary)",
                              backgroundColor: "var(--bg-surface)",
                              cursor: "pointer",
                            }}
                          >
                            {t("Pay Full Balance")} ({fmt(currentInvOutstanding)})
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })() : selectedPayPatient ? (() => {
                  const patInvoices = invoices.filter(
                    (i) => Number(i.patient_id) === Number(selectedPayPatient.id) && i.status !== "paid" && i.status !== "cancelled"
                  );
                  const patTotalDue = patInvoices.reduce((sum, inv) => {
                    const out = inv.outstanding !== undefined
                      ? parseFloat(inv.outstanding || 0)
                      : Math.max(0, parseFloat(inv.total || 0) - parseFloat(inv.paid_amount || 0));
                    return sum + out;
                  }, 0);

                  return (
                    <div
                      style={{
                        backgroundColor: "var(--bg-app)",
                        border: "1px solid var(--border-color)",
                        borderRadius: 8,
                        padding: "12px 14px",
                        marginBottom: 16,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-main)" }}>
                          {selectedPayPatient.first_name} {selectedPayPatient.last_name} ({selectedPayPatient.file_number})
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPayPatient(null);
                            setPayPatientSearch("");
                            setPayForm((f) => ({ ...f, patient_id: "", amount: "" }));
                          }}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: "var(--primary)",
                            background: "none",
                            border: "1px solid var(--primary-border)",
                            borderRadius: 6,
                            padding: "2px 8px",
                            cursor: "pointer",
                          }}
                        >
                          {t("Change")}
                        </button>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13 }}>
                        <span style={{ color: "var(--text-secondary)" }}>{t("Total Outstanding Due:")}</span>
                        <span style={{ fontWeight: 700, color: patTotalDue > 0 ? "var(--danger)" : "var(--success)" }}>
                          {fmt(patTotalDue)}
                        </span>
                      </div>
                      {patTotalDue > 0 && (
                        <div style={{ marginTop: 10 }}>
                          <button
                            type="button"
                            onClick={() => setPayForm((f) => ({ ...f, amount: patTotalDue.toFixed(2) }))}
                            style={{
                              width: "100%",
                              padding: "6px 8px",
                              fontSize: 11,
                              fontWeight: 600,
                              borderRadius: 6,
                              border: "1px solid var(--primary)",
                              color: "var(--primary)",
                              backgroundColor: "var(--bg-surface)",
                              cursor: "pointer",
                            }}
                          >
                            {t("Pay Full Patient Balance")} ({fmt(patTotalDue)})
                          </button>
                        </div>
                      )}
                      {patInvoices.length > 0 && (
                        <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px dashed var(--border-color)" }}>
                          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 6, fontWeight: 600 }}>
                            {t("Open Invoices")} ({patInvoices.length}) — {t("Click to Link:")}
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            {patInvoices.map((inv) => {
                              const out = inv.outstanding !== undefined
                                ? parseFloat(inv.outstanding || 0)
                                : Math.max(0, parseFloat(inv.total || 0) - parseFloat(inv.paid_amount || 0));
                              return (
                                <div
                                  key={inv.id}
                                  onClick={() => openPayment(inv)}
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    padding: "6px 10px",
                                    backgroundColor: "var(--bg-surface)",
                                    border: "1px solid var(--border-color)",
                                    borderRadius: 6,
                                    fontSize: 12,
                                    cursor: "pointer",
                                  }}
                                  onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--primary)")}
                                  onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--border-color)")}
                                >
                                  <span>{inv.invoice_number || `INV-${inv.id}`}</span>
                                  <span style={{ fontWeight: 700, color: "var(--primary)" }}>{fmt(out)}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })() : (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ marginBottom: 12 }}>
                      <label style={fl}>{t("Select Invoice (Direct Payment)")}</label>
                      <select
                        value={payForm.invoice_id || ""}
                        onChange={(e) => {
                          const id = e.target.value;
                          if (!id) {
                            setSelectedInvoice(null);
                            setPayForm((f) => ({ ...f, invoice_id: "", amount: "" }));
                            return;
                          }
                          const inv = invoices.find((i) => String(i.id) === String(id));
                          if (inv) openPayment(inv);
                        }}
                        style={fi}
                      >
                        <option value="">-- {t("Choose an open invoice")} ({invoices.filter((i) => i.status !== "paid" && i.status !== "cancelled").length} {t("available")}) --</option>
                        {invoices
                          .filter((i) => i.status !== "paid" && i.status !== "cancelled")
                          .map((inv) => {
                            const out = inv.outstanding !== undefined
                              ? parseFloat(inv.outstanding || 0)
                              : Math.max(0, parseFloat(inv.total || 0) - parseFloat(inv.paid_amount || 0));
                            return (
                              <option key={inv.id} value={inv.id}>
                                {inv.invoice_number || `INV-${inv.id}`} — {inv.patient_name || t("Patient")} ({fmt(out)} {t("due")})
                              </option>
                            );
                          })}
                      </select>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "12px 0" }}>
                      <div style={{ flex: 1, height: 1, backgroundColor: "var(--border-color)" }} />
                      <span style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase" }}>{t("OR")}</span>
                      <div style={{ flex: 1, height: 1, backgroundColor: "var(--border-color)" }} />
                    </div>

                    <div style={{ position: "relative" }}>
                      <label style={fl}>{t("Search Patient (Account Payment)")}</label>
                      <input
                        value={payPatientSearch}
                        onChange={(e) => searchPayPatients(e.target.value)}
                        style={fi}
                        placeholder={t("Search patient by name, phone or file #")}
                      />
                      {payPatients.length > 0 && (
                        <div
                          style={{
                            position: "absolute",
                            top: "100%",
                            left: 0,
                            right: 0,
                            zIndex: 10,
                            backgroundColor: "var(--bg-surface)",
                            border: "1px solid var(--border-color)",
                            borderRadius: 8,
                            marginTop: 4,
                            maxHeight: 180,
                            overflowY: "auto",
                            boxShadow: "0 10px 25px -5px rgba(0,0,0,0.2)",
                          }}
                        >
                          {payPatients.map((p) => (
                            <div
                              key={p.id}
                              onClick={() => {
                                setSelectedPayPatient(p);
                                setPayForm((f) => ({ ...f, patient_id: p.id, invoice_id: "" }));
                                setPayPatients([]);
                                setPayPatientSearch(`${p.first_name} ${p.last_name} (${p.file_number})`);
                              }}
                              style={{
                                padding: "8px 12px",
                                cursor: "pointer",
                                fontSize: 13,
                                borderBottom: "1px solid var(--bg-subtle)",
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = "var(--bg-app)")}
                              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
                            >
                              <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                                {p.first_name} {p.last_name}
                              </span>
                              <span style={{ color: "var(--text-muted)" }}>{p.file_number}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div style={{ marginBottom: 14 }}>
                  <label style={fl}>{t("Amount")} ({money.currency}) *</label>
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    value={payForm.amount}
                    onChange={(e) =>
                      setPayForm((f) => ({ ...f, amount: e.target.value }))
                    }
                    style={fi}
                    placeholder="0.00"
                  />
                </div>
                <div style={{ marginBottom: 14 }}>
                  <label style={fl}>{t("Payment Method")}</label>
                  <select
                    value={payForm.method}
                    onChange={(e) =>
                      setPayForm((f) => ({ ...f, method: e.target.value }))
                    }
                    style={fi}
                  >
                    {[
                      "cash",
                      "card",
                      "bank_transfer",
                      "insurance",
                      "cheque",
                      "online",
                    ].map((m) => (
                      <option key={m} value={m}>
                        {t(m.replace("_", " ").toUpperCase())}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: 14 }}>
                  <label style={fl}>{t("Reference Number")}</label>
                  <input
                    value={payForm.reference_number}
                    onChange={(e) =>
                      setPayForm((f) => ({
                        ...f,
                        reference_number: e.target.value,
                      }))
                    }
                    style={fi}
                    placeholder={t("e.g. transaction ID, cheque number")}
                  />
                </div>
                <div style={{ marginBottom: 16 }}>
                  <label style={fl}>{t("Notes")}</label>
                  <input
                    value={payForm.notes}
                    onChange={(e) =>
                      setPayForm((f) => ({ ...f, notes: e.target.value }))
                    }
                    style={fi}
                    placeholder={t("Optional notes")}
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
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPayForm(false);
                      setSelectedInvoice(null);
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
                      backgroundColor: "var(--success)",
                      color: "var(--bg-surface)",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {saving ? t("Saving...") : t("Record Payment")}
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
const fl = {
  display: "block",
  fontSize: 13,
  fontWeight: 500,
  color: "var(--text-main)",
  marginBottom: 6,
};
const fi = {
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
