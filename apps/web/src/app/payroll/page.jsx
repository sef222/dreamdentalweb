"use client";
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

export default function PayrollPage() {
  const navigate = useNavigate();
  const { format } = useCurrency();
  const { t } = useLanguage();
  const { todayDate } = useTime();
  const [payrolls, setPayrolls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  const [month, setMonth] = useState(() => parseInt(todayDate.split('-')[1], 10) || 8);
  const [year, setYear] = useState(() => parseInt(todayDate.split('-')[0], 10) || 2026);

  const [editPayroll, setEditPayroll] = useState(null);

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
      toast.success(`Successfully synced ${data.count} new commission(s)!`);
      loadPayrolls();
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to sync commissions");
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

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Payroll & Commissions")}</h1>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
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
                <option key={m} value={m}>{new Date(2000, m - 1).toLocaleString('default', { month: 'long' })}</option>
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
                payrolls.map((p, i) => (
                  <tr key={p.user_id} style={{ borderBottom: i < payrolls.length - 1 ? "1px solid var(--bg-subtle)" : "none" }}>
                    <td data-label="Employee" style={{ padding: "12px 16px", textAlign: "start" }}>
                      <div style={{ fontWeight: 600 }}>{p.employee_name}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{p.role_name}</div>
                      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>{t("Total Hours:")} {Number(p.total_hours).toFixed(1)}h</div>
                    </td>
                    <td data-label="Base Salary" style={{ padding: "12px 16px", fontWeight: 500, textAlign: "end" }}>{format(p.base_salary)}</td>
                    <td data-label="Commissions" style={{ padding: "12px 16px", fontWeight: 500, color: "var(--success)", textAlign: "end" }}><bdi dir="ltr">+{format(p.commissions || 0)}</bdi></td>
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
                        {p.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "end" }}>
                      <button 
                        onClick={() => setEditPayroll(p)}
                        style={{ color: "var(--primary)", border: "1px solid var(--primary-border)", backgroundColor: "var(--primary-bg)", borderRadius: 6, padding: "6px 12px", fontSize: 12, cursor: "pointer", fontWeight: 500 }}
                      >
                        {t("Edit / Pay")}
                      </button>
                    </td>
                  </tr>
                ))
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
