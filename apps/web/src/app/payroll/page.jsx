"use client";
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { RefreshCw, ChevronDown, ChevronUp, PieChart } from "lucide-react";
import { toast } from "sonner";
import { Fragment } from "react";

export default function PayrollPage() {
  const navigate = useNavigate();
  const { format } = useCurrency();
  const { t, language } = useLanguage();
  const { todayDate } = useTime();
  const [payrolls, setPayrolls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  const [month, setMonth] = useState(() => parseInt(todayDate.split('-')[1], 10) || 8);
  const [year, setYear] = useState(() => parseInt(todayDate.split('-')[0], 10) || 2026);

  const [editPayroll, setEditPayroll] = useState(null);
  const [showSplitSummary, setShowSplitSummary] = useState(false);
  const [expandedUserIds, setExpandedUserIds] = useState({});

  const toggleExpandUser = (userId) => {
    setExpandedUserIds((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  const loadPayrolls = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/payroll?month=${month}&year=${year}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to load payroll");
      }
      const d = await res.json();
      setPayrolls(d.payrolls || []);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    loadPayrolls();
  }, [loadPayrolls]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editPayroll) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/payroll", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(editPayroll)
      });
      if (res.ok) {
        setEditPayroll(null);
        loadPayrolls();
      } else {
        const d = await res.json();
        setError(d.error || "Failed to save payroll");
      }
    } catch (err) {
      console.error(err);
      setError("Failed to save payroll");
    }
  };

  const [syncing, setSyncing] = useState(false);
  const handleSyncCommissions = async () => {
    setSyncing(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/commissions/sync", { 
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ month, year }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(t("Successfully synced {count} new commission(s)!").replace("{count}", String(data.count ?? 0)));
      loadPayrolls();
    } catch (err) {
      console.error(err);
      setError(t(err.message || "Failed to sync commissions"));
    } finally {
      setSyncing(false);
    }
  };

  const handleRecalculateNet = (p) => {
    const net = (parseFloat(p.base_salary) || 0) 
              + (parseFloat(p.commissions) || 0) 
              + (parseFloat(p.overtime_bonus) || 0) 
              - (parseFloat(p.late_deductions) || 0);
    return { ...p, net_payout: net };
  };

  const totalClinicCommissions = payrolls.reduce(
    (sum, p) => sum + (parseFloat(p.commissions) || 0),
    0
  );

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Payroll & Commissions")}</h1>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setShowSplitSummary((prev) => !prev)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                backgroundColor: showSplitSummary ? "var(--primary-bg)" : "var(--bg-surface)",
                color: showSplitSummary ? "var(--primary)" : "var(--text-main)",
                border: `1px solid ${showSplitSummary ? "var(--primary-border)" : "var(--border-color)"}`,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <PieChart className="h-4 w-4" />
              {t("Employee Commission Split")}
            </button>
            <button 
              onClick={handleSyncCommissions}
              disabled={syncing}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                backgroundColor: "var(--primary)",
                color: "white",
                border: "none",
                fontWeight: 600,
                cursor: syncing ? "not-allowed" : "pointer",
                opacity: syncing ? 0.7 : 1,
                display: "flex",
                alignItems: "center",
                gap: 6
              }}
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? t("Loading...") : t("Sync Commissions")}
            </button>
            <div className="hidden sm:block" style={{ width: 1, height: 24, backgroundColor: "var(--border-color)", margin: "0 2px" }} />
            <select value={month} onChange={(e) => setMonth(parseInt(e.target.value))} style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", fontSize: 14 }}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>{new Date(2000, m - 1).toLocaleString(language === "ar" ? "ar-SA" : "en-US", { month: "long" })}</option>
              ))}
            </select>
            <input 
              type="number" 
              value={year} 
              onChange={(e) => setYear(parseInt(e.target.value))}
              style={{ width: 85, minWidth: 75, padding: "8px 6px", textAlign: "center", borderRadius: 8, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)", fontSize: 14, fontWeight: 600 }}
            />
          </div>
        </div>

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
            ["invoices", t("Invoices")],
            ["payments", t("Payments")],
            ["payroll", t("Payroll & Commissions")],
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => {
                if (v === "invoices") navigate("/financial");
                else if (v === "payments") navigate("/financial");
                else navigate("/payroll");
              }}
              style={{
                padding: "12px 20px",
                border: "none",
                borderBottom:
                  v === "payroll" ? "2px solid var(--primary)" : "2px solid transparent",
                backgroundColor: "transparent",
                color: v === "payroll" ? "var(--text-main)" : "var(--text-secondary)",
                fontSize: 14,
                fontWeight: v === "payroll" ? 600 : 400,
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
          <div style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)", padding: 12, borderRadius: 8, marginBottom: 20 }}>
            {error}
          </div>
        )}

        {showSplitSummary && (
          <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 16, marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
              <div>
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
                  {t("Employee Commission Split")} ({month}/{year})
                </h2>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                  {t("Traceable commission accruals, waterfall allocations, voids, and reversals for the selected payroll period.")}
                </div>
              </div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--primary)" }}>
                {t("Total Payable Commissions")}: <bdi dir="ltr">{format(totalClinicCommissions)}</bdi>
              </div>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-color)" }}>
                    <th style={{ padding: "8px 12px", textAlign: "start", color: "var(--text-secondary)" }}>{t("Employee")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Entries")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Gross Accrued")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Reversals")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Voided (Excluded)")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Payable Commission")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Period Share")}</th>
                    <th style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-secondary)" }}>{t("Details")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payrolls.map((p) => {
                    const summary = p.commission_summary || {
                      payable_total: parseFloat(p.commissions) || 0,
                      accrued_gross: parseFloat(p.commissions) || 0,
                      reversals_total: 0,
                      voided_total: 0,
                      entry_count: (p.commission_breakdown || []).length,
                    };
                    const sharePct =
                      totalClinicCommissions > 0
                        ? ((parseFloat(p.commissions || 0) / totalClinicCommissions) * 100).toFixed(1)
                        : "0.0";
                    return (
                      <tr key={`split-${p.user_id}`} style={{ borderBottom: "1px solid var(--bg-subtle)" }}>
                        <td style={{ padding: "8px 12px", fontWeight: 600 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <span>{p.employee_name}</span>
                            {p.is_active === false && (
                              <span style={{ fontSize: 10, fontWeight: 600, padding: "1px 6px", borderRadius: 999, backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}>
                                {t("Inactive")}
                              </span>
                            )}
                          </span>
                        </td>
                        <td style={{ padding: "8px 12px", textAlign: "end" }}>{summary.entry_count}</td>
                        <td style={{ padding: "8px 12px", textAlign: "end", color: "var(--success)" }}><bdi dir="ltr">{format(summary.accrued_gross)}</bdi></td>
                        <td style={{ padding: "8px 12px", textAlign: "end", color: summary.reversals_total < 0 ? "var(--danger)" : "var(--text-muted)" }}><bdi dir="ltr">{format(summary.reversals_total)}</bdi></td>
                        <td style={{ padding: "8px 12px", textAlign: "end", color: "var(--text-muted)" }}><bdi dir="ltr">{format(summary.voided_total)}</bdi></td>
                        <td style={{ padding: "8px 12px", textAlign: "end", fontWeight: 700, color: "var(--primary)" }}><bdi dir="ltr">{format(p.commissions || 0)}</bdi></td>
                        <td style={{ padding: "8px 12px", textAlign: "end" }}><bdi dir="ltr">{sharePct}%</bdi></td>
                        <td style={{ padding: "8px 12px", textAlign: "end" }}>
                          <button
                            type="button"
                            onClick={() => toggleExpandUser(p.user_id)}
                            style={{ border: "1px solid var(--border-color)", background: "var(--bg-app)", borderRadius: 6, padding: "4px 8px", fontSize: 11, cursor: "pointer" }}
                          >
                            {expandedUserIds[p.user_id] ? t("Hide Breakdown") : t("View Breakdown")}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, overflow: "hidden" }}>
          <table className="responsive-table w-full border-collapse text-sm">
            <thead>
              <tr style={{ backgroundColor: "var(--bg-app)", borderBottom: "1px solid var(--border-color)" }}>
                <th style={{ padding: "12px 16px", textAlign: "start", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Employee")}</th>
                <th style={{ padding: "12px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Base Salary")}</th>
                <th style={{ padding: "12px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Commissions")}</th>
                <th style={{ padding: "12px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Late Deductions")}</th>
                <th style={{ padding: "12px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Overtime Bonus")}</th>
                <th style={{ padding: "12px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Net Payout")}</th>
                <th style={{ padding: "12px 16px", textAlign: "start", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Status")}</th>
                <th style={{ padding: "12px 16px", textAlign: "end", fontWeight: 600, color: "var(--text-secondary)" }}>{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>{t("Loading...")}</td></tr>
              ) : payrolls.length === 0 ? (
                <tr><td colSpan={8} style={{ padding: 40, textAlign: "center", color: "var(--text-muted)" }}>{t("No active employees found.")}</td></tr>
              ) : (
                payrolls.map((p, i) => {
                  const breakdown = p.commission_breakdown || [];
                  const isExpanded = Boolean(expandedUserIds[p.user_id]);
                  const reconciledPayable = breakdown.reduce(
                    (sum, entry) => sum + (parseFloat(entry.payable_amount) || 0),
                    0
                  );
                  return (
                    <Fragment key={p.user_id}>
                      <tr style={{ borderBottom: i < payrolls.length - 1 && !isExpanded ? "1px solid var(--bg-subtle)" : "none" }}>
                        <td data-label="Employee" style={{ padding: "12px 16px", textAlign: "start" }}>
                          <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            <span>{p.employee_name}</span>
                            {p.is_active === false && (
                              <span style={{ fontSize: 10, fontWeight: 600, padding: "1px 6px", borderRadius: 999, backgroundColor: "var(--danger-bg)", color: "var(--danger)" }}>
                                {t("Inactive")}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{t(p.role_name)}</div>
                          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{t("Total Hours:")} <bdi dir="ltr">{Number(p.total_hours).toFixed(1)}h</bdi></div>
                        </td>
                        <td data-label="Base Salary" style={{ padding: "12px 16px", fontWeight: 500, textAlign: "end" }}>{format(p.base_salary)}</td>
                        <td data-label="Commissions" style={{ padding: "12px 16px", fontWeight: 500, color: "var(--success)", textAlign: "end" }}>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <bdi dir="ltr">+{format(p.commissions || 0)}</bdi>
                            <button
                              type="button"
                              onClick={() => toggleExpandUser(p.user_id)}
                              title={t("Commission Breakdown")}
                              aria-label={t("Commission Breakdown")}
                              style={{
                                border: "1px solid var(--border-color)",
                                background: isExpanded ? "var(--primary-bg)" : "var(--bg-app)",
                                color: isExpanded ? "var(--primary)" : "var(--text-secondary)",
                                borderRadius: 6,
                                padding: "2px 6px",
                                fontSize: 11,
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              <bdi dir="ltr">({breakdown.length})</bdi>
                              {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                            </button>
                          </div>
                        </td>
                        <td data-label="Late Deductions" style={{ padding: "12px 16px", fontWeight: 500, color: "var(--danger)", textAlign: "end" }}><bdi dir="ltr">-{format(p.late_deductions)}</bdi></td>
                        <td data-label="Overtime Bonus" style={{ padding: "12px 16px", fontWeight: 500, color: "var(--success)", textAlign: "end" }}><bdi dir="ltr">+{format(p.overtime_bonus)}</bdi></td>
                        <td data-label="Net Payout" style={{ padding: "12px 16px", fontWeight: 700, color: "var(--primary)", textAlign: "end" }}>{format(p.net_payout)}</td>
                        <td data-label="Status" style={{ padding: "12px 16px", textAlign: "start" }}>
                          <span style={{ 
                            padding: "4px 8px", borderRadius: 999, fontSize: 11, fontWeight: 600,
                            backgroundColor: p.status === 'paid' ? "var(--success-bg)" : "var(--warning-bg)",
                            color: p.status === 'paid' ? "var(--success)" : "var(--warning)",
                            border: `1px solid ${p.status === 'paid' ? "var(--success-border)" : "var(--warning-border)"}`
                          }}>
                            {t(p.status ? p.status.charAt(0).toUpperCase() + p.status.slice(1) : "Draft")}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "end" }}>
                          <div style={{ display: "inline-flex", gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => toggleExpandUser(p.user_id)}
                              style={{ color: "var(--text-secondary)", border: "1px solid var(--border-color)", backgroundColor: "var(--bg-app)", borderRadius: 6, padding: "6px 10px", fontSize: 12, cursor: "pointer", fontWeight: 500 }}
                            >
                              {isExpanded ? t("Hide Breakdown") : t("Breakdown")}
                            </button>
                            <button 
                              onClick={() => setEditPayroll(p)}
                              style={{ color: "var(--primary)", border: "1px solid var(--primary-border)", backgroundColor: "var(--primary-bg)", borderRadius: 6, padding: "6px 12px", fontSize: 12, cursor: "pointer", fontWeight: 500 }}
                            >
                              {t("Edit / Pay")}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr style={{ backgroundColor: "var(--bg-app)", borderBottom: i < payrolls.length - 1 ? "1px solid var(--border-color)" : "none" }}>
                          <td colSpan={8} style={{ padding: "14px 20px" }}>
                            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: "var(--text-main)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                              <span>{t("Commission Breakdown")} — {p.employee_name}</span>
                              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                                {t("Reconciled Payable Total")}: <strong style={{ color: "var(--primary)" }}><bdi dir="ltr">{format(breakdown.length > 0 ? reconciledPayable : p.commissions || 0)}</bdi></strong>
                              </span>
                            </div>
                            {breakdown.length === 0 ? (
                              <div style={{ fontSize: 12, color: "var(--text-muted)", padding: "8px 0" }}>
                                {t("No commission entries recorded for this period.")}
                              </div>
                            ) : (
                              <div style={{ overflowX: "auto", border: "1px solid var(--border-color)", borderRadius: 8, backgroundColor: "var(--bg-surface)" }}>
                                <table className="w-full border-collapse text-xs">
                                  <thead>
                                    <tr style={{ borderBottom: "1px solid var(--border-color)", backgroundColor: "var(--bg-subtle)" }}>
                                      <th style={{ padding: "8px 10px", textAlign: "start" }}>{t("Source")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "start" }}>{t("Invoice / Payment Context")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "end" }}>{t("Gross Item")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "end" }}>{t("Lab Cost Deduction")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "end" }}>{t("Commissionable Base")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "end" }}>{t("Applied Rate")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "end" }}>{t("Waterfall Allocation")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "end" }}>{t("Commission Amount")}</th>
                                      <th style={{ padding: "8px 10px", textAlign: "start" }}>{t("Status")}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {breakdown.map((entry) => {
                                      const isVoid = entry.status === "voided" || entry.status === "cancelled";
                                      const isRev = entry.status === "reversed" || entry.commission_amount < 0;
                                      return (
                                        <tr key={entry.id} style={{ borderBottom: "1px solid var(--bg-subtle)", opacity: isVoid ? 0.6 : 1 }}>
                                          <td style={{ padding: "8px 10px", textAlign: "start" }}>
                                            <div style={{ fontWeight: 600 }}>{entry.description}</div>
                                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                              {t(entry.source_type || "procedure")} {entry.source_id ? <bdi dir="ltr">#{entry.source_id}</bdi> : null}
                                            </div>
                                          </td>
                                          <td style={{ padding: "8px 10px", textAlign: "start" }}>
                                            <div style={{ fontWeight: 600 }}>
                                              <bdi dir="ltr">{entry.invoice_number || `INV-${entry.invoice_id || "-"}`}</bdi>
                                              {entry.invoice_status ? ` (${t(entry.invoice_status)})` : ""}
                                            </div>
                                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                              {t("Paid")}: <bdi dir="ltr">{format(entry.invoice_paid_amount || 0)}</bdi> / <bdi dir="ltr">{format(entry.invoice_total || 0)}</bdi>
                                            </div>
                                          </td>
                                          <td style={{ padding: "8px 10px", textAlign: "end" }}><bdi dir="ltr">{format(entry.gross_item_amount || 0)}</bdi></td>
                                          <td style={{ padding: "8px 10px", textAlign: "end", color: entry.lab_cost_deduction > 0 ? "var(--danger)" : "var(--text-muted)" }}>
                                            <bdi dir="ltr">{entry.lab_cost_deduction > 0 ? `-${format(entry.lab_cost_deduction)}` : format(0)}</bdi>
                                          </td>
                                          <td style={{ padding: "8px 10px", textAlign: "end", fontWeight: 600 }}><bdi dir="ltr">{format(entry.commissionable_base || 0)}</bdi></td>
                                          <td style={{ padding: "8px 10px", textAlign: "end" }}><bdi dir="ltr">{Number(entry.commission_rate || 0).toFixed(2)}%</bdi></td>
                                          <td style={{ padding: "8px 10px", textAlign: "end" }}>
                                            <bdi dir="ltr">{((entry.waterfall_collection_ratio ?? 1) * 100).toFixed(1)}%</bdi>
                                          </td>
                                          <td style={{ padding: "8px 10px", textAlign: "end", fontWeight: 700, color: isVoid ? "var(--text-muted)" : isRev ? "var(--danger)" : "var(--success)", textDecoration: isVoid ? "line-through" : "none" }}>
                                            <bdi dir="ltr">{format(entry.commission_amount || 0)}</bdi>
                                          </td>
                                          <td style={{ padding: "8px 10px", textAlign: "start" }}>
                                            <span style={{
                                              padding: "2px 6px",
                                              borderRadius: 999,
                                              fontSize: 10,
                                              fontWeight: 600,
                                              backgroundColor: isVoid ? "var(--bg-subtle)" : isRev ? "var(--danger-bg)" : entry.status === "paid" ? "var(--success-bg)" : "var(--warning-bg)",
                                              color: isVoid ? "var(--text-muted)" : isRev ? "var(--danger)" : entry.status === "paid" ? "var(--success)" : "var(--warning)",
                                            }}>
                                              {t(entry.status || "pending")}
                                            </span>
                                            {entry.void_reason && (
                                              <div style={{ fontSize: 10, color: "var(--text-muted)", marginTop: 2 }}>
                                                {t(entry.void_reason)}
                                              </div>
                                            )}
                                            {entry.reversal_of_id && (
                                              <div style={{ fontSize: 10, color: "var(--danger)", marginTop: 2 }}>
                                                {t("Reversal of")} <bdi dir="ltr">#{entry.reversal_of_id}</bdi>
                                              </div>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editPayroll && (
        <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20 }}>
          <div style={{ backgroundColor: "var(--bg-surface)", borderRadius: 12, width: "100%", maxWidth: 500, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>{t("Review Payroll")}: {editPayroll.employee_name}</h2>
              <button onClick={() => setEditPayroll(null)} style={{ border: "none", background: "none", cursor: "pointer", fontSize: 20, color: "var(--text-muted)" }}>×</button>
            </div>
            <form onSubmit={handleSave} style={{ padding: 24 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
                <div>
                  <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "var(--text-secondary)" }}>{t("Base Salary")}</label>
                  <input type="number" value={editPayroll.base_salary} onChange={e => setEditPayroll(handleRecalculateNet({...editPayroll, base_salary: e.target.value}))} style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)" }} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "var(--text-secondary)" }}>{t("Commissions (Auto)")}</label>
                  <input type="number" value={editPayroll.commissions || 0} disabled style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-subtle)", color: "var(--text-muted)" }} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "var(--text-secondary)" }}>{t("Late Deductions")}</label>
                  <input type="number" value={editPayroll.late_deductions} onChange={e => setEditPayroll(handleRecalculateNet({...editPayroll, late_deductions: e.target.value}))} style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)" }} />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "var(--text-secondary)" }}>{t("Overtime Bonus")}</label>
                  <input type="number" value={editPayroll.overtime_bonus} onChange={e => setEditPayroll(handleRecalculateNet({...editPayroll, overtime_bonus: e.target.value}))} style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)" }} />
                </div>
              </div>

              <div style={{ padding: 16, backgroundColor: "var(--bg-app)", borderRadius: 8, border: "1px solid var(--border-color)", marginBottom: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <span style={{ fontWeight: 600 }}>{t("Total Net Payout:")}</span>
                  <span style={{ fontSize: 20, fontWeight: 700, color: "var(--primary)" }}>{format(editPayroll.net_payout)}</span>
                </div>
                <div>
                  <label style={{ display: "block", fontSize: 13, marginBottom: 6, color: "var(--text-secondary)" }}>{t("Status")}</label>
                  <select value={editPayroll.status} onChange={e => setEditPayroll({...editPayroll, status: e.target.value})} style={{ width: "100%", padding: "8px 12px", borderRadius: 6, border: "1px solid var(--border-color)", background: "var(--bg-surface)", color: "var(--text-main)" }}>
                    <option value="draft">{t("Draft")}</option>
                    <option value="approved">{t("Approved")}</option>
                    <option value="paid">{t("Paid")}</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
                <button type="button" onClick={() => setEditPayroll(null)} style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid var(--border-color)", backgroundColor: "var(--bg-surface)", cursor: "pointer" }}>{t("Cancel")}</button>
                <button type="submit" style={{ padding: "8px 16px", borderRadius: 6, border: "none", backgroundColor: "var(--primary)", color: "var(--bg-surface)", fontWeight: 600, cursor: "pointer" }}>{t("Save Payroll")}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
