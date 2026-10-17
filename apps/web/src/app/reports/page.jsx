"use client";
import { useState, useEffect, useCallback, Suspense } from "react";
import { TestTube, CircleUser, AlertTriangle, CheckCircle2, TrendingUp, CreditCard, Calendar, Package } from "lucide-react";
import { useSearchParams, useNavigate } from "react-router";
import AppLayout from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

export default function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const [tab, setTab] = useState(tabParam || "summary");
  const navigate = useNavigate();
  const { todayDate, formatDate } = useTime();

  const [summaryMonth, setSummaryMonth] = useState(() => parseInt(todayDate.split('-')[1], 10) || 8);
  const [summaryYear, setSummaryYear] = useState(() => parseInt(todayDate.split('-')[0], 10) || 2026);
  const [summaryData, setSummaryData] = useState({ totalRevenue: 0 });

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [start, setStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [end, setEnd] = useState(() => todayDate || "2026-08-17");
  const money = useCurrency();
  const { t, isRTL } = useLanguage();

  useEffect(() => {
    if (tabParam && tabParam !== tab) {
      setTab(tabParam);
    }
  }, [tabParam]);

  const handleTabChange = (v) => {
    setTab(v);
    setSearchParams({ tab: v }, { replace: true });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      if (tab === "summary") {
        const res = await fetch(`/api/financial/summary?month=${summaryMonth}&year=${summaryYear}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error("Failed to load financial summary");
        const summaryJson = await res.json();
        setSummaryData(summaryJson.summary || { totalRevenue: 0 });
      } else if (tab === "payroll") {
        const res = await fetch(`/api/payroll?month=${summaryMonth}&year=${summaryYear}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) throw new Error("Failed to load payroll report");
        setData(await res.json());
      } else {
        const res = await fetch(
          `/api/reports?type=${tab}&start=${start}&end=${end}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!res.ok) throw new Error("Failed to load report");
        setData(await res.json());
      }
    } catch (e) {
      setError(e.message || "Failed to load report");
    } finally {
      setLoading(false);
    }
  }, [tab, summaryMonth, summaryYear, start, end]);

  useEffect(() => {
    load();
  }, [load]);

  const fmt = (n) => money.format(n, { digits: 0 });

  return (
    <AppLayout>
      <div
        className="p-4 md:p-8"
        style={{
          minHeight: "100vh",
          fontFamily: "Inter, sans-serif",
        }}
      >
        <div style={{ marginBottom: 24 }}>
          <h1
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: "var(--text-main)",
              margin: 0,
            }}
          >
            Reports & Financials
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
            Financial summary, insights, and performance metrics
          </p>
        </div>

        {/* Tabs + Date/Month Filter */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div className="mobile-scroll-x" style={{ borderBottom: "1px solid var(--border-color)", display: "flex" }}>
            {[
              ["summary", "Financial Summary", TrendingUp],
              ["payroll", "Payroll & Commissions", CreditCard],
              ["appointments", "Appointments", Calendar],
              ["inventory", "Inventory", Package],
            ].map(([v, l, Icon]) => (
              <button
                key={v}
                onClick={() => handleTabChange(v)}
                style={{
                  padding: "10px 18px",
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
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Icon className="h-4 w-4" />
                {t(l)}
              </button>
            ))}
          </div>

          {tab === "summary" ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select
                value={summaryMonth}
                onChange={(e) => setSummaryMonth(parseInt(e.target.value))}
                style={{
                  padding: "7px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2000, m - 1).toLocaleString("default", { month: "long" })}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={summaryYear}
                onChange={(e) => setSummaryYear(parseInt(e.target.value))}
                style={{
                  width: 90,
                  padding: "7px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
          ) : tab !== "inventory" && (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                style={{
                  padding: "7px 10px",
                  border: "1px solid var(--border-color)",
                  borderRadius: 8,
                  fontSize: 13,
                  color: "var(--text-main)",
                  outline: "none",
                }}
              />
              <span style={{ color: "var(--text-muted)", fontSize: 13 }}>to</span>
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                style={{
                  padding: "7px 10px",
                  border: "1px solid var(--border-color)",
                  borderRadius: 8,
                  fontSize: 13,
                  color: "var(--text-main)",
                  outline: "none",
                }}
              />
            </div>
          )}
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
        {loading && (
          <div style={{ textAlign: "center", padding: 60, color: "var(--text-muted)" }}>
            Generating report...
          </div>
        )}

        {!loading && tab === "summary" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
                gap: 20,
              }}
            >
              <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>{t("Total Revenue")}</div>
                <div style={{ fontSize: 32, fontWeight: 700, color: "var(--success)" }}>{money.format(summaryData.totalRevenue ?? 0)}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>{t("From paid invoices & patient lab fees")}</div>
              </div>

              <div style={{ border: "1px solid rgba(16, 185, 129, 0.3)", borderRadius: 12, padding: 24, backgroundColor: "rgba(16, 185, 129, 0.04)" }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#10B981", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center", gap: 6 }}>
                  <TestTube className="h-4 w-4" /> {t("Lab Patient Fees (+)")}
                </div>
                <div style={{ fontSize: 32, fontWeight: 700, color: "#10B981" }}>{summaryData.labPatientFees !== undefined ? money.format(summaryData.labPatientFees) : "-"}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>{t("Income billed from lab restorations")}</div>
              </div>

              <div style={{ border: "1px solid var(--danger-border)", borderRadius: 12, padding: 24, backgroundColor: "rgba(239, 68, 68, 0.04)" }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--danger)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em", display: "flex", alignItems: "center", gap: 6 }}>
                  <TestTube className="h-4 w-4" /> {t("Lab Vendor Costs (-)")}
                </div>
                <div style={{ fontSize: 32, fontWeight: 700, color: "var(--danger)" }}>{summaryData.labCosts !== undefined ? money.format(summaryData.labCosts) : "-"}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>{t("Direct expenses paid to dental labs")}</div>
              </div>
              
              <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>{t("Payroll & Expenses")}</div>
                <div style={{ fontSize: 32, fontWeight: 700, color: "var(--danger)" }}>{summaryData.totalPayroll !== undefined || summaryData.totalExpenses !== undefined ? money.format((summaryData.totalPayroll || 0) + (summaryData.totalExpenses || 0)) : "-"}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>{t("Approved payrolls & overheads")}</div>
              </div>

              <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--primary)", borderRadius: 12, padding: 24 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--primary)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.05em" }}>{t("Net Profit")}</div>
                <div style={{ fontSize: 32, fontWeight: 700, color: "var(--primary)" }}>{summaryData.netProfit !== undefined ? money.format(summaryData.netProfit) : "-"}</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 8 }}>{t("Total Revenue - Payroll - Expenses - Lab Costs")}</div>
              </div>
            </div>

            {/* Additional Financial Breakdown & Shortcuts */}
            {summaryData.totalPayroll !== undefined && (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 12,
                padding: 24,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 16,
              }}
            >
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", margin: 0 }}>{t("Detailed Financial Reports")}</h3>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: "4px 0 0" }}>
                  {t("Analyze daily revenue streams, payment methods, and staff commissions.")}
                </p>
              </div>
              <div style={{ display: "flex", gap: 12 }}>
                <button
                  onClick={() => navigate("/payroll")}
                  style={{
                    padding: "9px 16px",
                    borderRadius: 8,
                    border: "none",
                    backgroundColor: "var(--primary)",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("Manage Payroll")} {isRTL ? "←" : "→"}
                </button>
              </div>
            </div>
            )}
          </div>
        )}

        {/* Payroll & Commissions Tab View */}
        {!loading && tab === "payroll" && data && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 16,
              }}
            >
              <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6, textTransform: "uppercase" }}>{t("Base Salaries")}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-main)" }}>
                  <bdi>{fmt((data.payrolls || []).reduce((sum, p) => sum + (parseFloat(p.base_salary) || 0), 0))}</bdi>
                </div>
              </div>

              <div style={{ border: "1px solid rgba(139, 92, 246, 0.3)", borderRadius: 12, padding: 20, backgroundColor: "rgba(139, 92, 246, 0.04)" }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "#8B5CF6", marginBottom: 6, textTransform: "uppercase" }}>{t("Doctor Commissions")}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: "#8B5CF6" }}>
                  <bdi>{fmt((data.payrolls || []).reduce((sum, p) => sum + (parseFloat(p.commissions) || 0), 0))}</bdi>
                </div>
              </div>

              <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--danger)", marginBottom: 6, textTransform: "uppercase" }}>{t("Late Deductions")}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: "var(--danger)" }}>
                  <bdi>{fmt((data.payrolls || []).reduce((sum, p) => sum + (parseFloat(p.late_deductions) || 0), 0))}</bdi>
                </div>
              </div>

              <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--primary)", borderRadius: 12, padding: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--primary)", marginBottom: 6, textTransform: "uppercase" }}>{t("Total Net Payout")}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: "var(--primary)" }}>
                  <bdi>{fmt((data.payrolls || []).reduce((sum, p) => sum + (parseFloat(p.net_payout) || 0), 0))}</bdi>
                </div>
              </div>
            </div>

            {/* Employee Payroll Breakdown Table */}
            <div style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, overflow: "hidden" }}>
              <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-main)", margin: 0 }}>Staff Payroll & Doctor Commissions</h3>
                <button
                  onClick={() => navigate("/payroll")}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    border: "none",
                    backgroundColor: "var(--primary)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {t("Manage Payroll & Payouts")} {isRTL ? "←" : "→"}
                </button>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ backgroundColor: "var(--bg-app)", textAlign: "start", borderBottom: "1px solid var(--border-color)" }}>
                      <th style={{ padding: "10px 16px", textAlign: "start" }}>{t("Employee")}</th>
                      <th style={{ padding: "10px 16px", textAlign: "start" }}>{t("Role")}</th>
                      <th style={{ padding: "10px 16px", textAlign: "end" }}>{t("Base Salary")}</th>
                      <th style={{ padding: "10px 16px", textAlign: "end" }}>{t("Commissions")}</th>
                      <th style={{ padding: "10px 16px", textAlign: "end" }}>{t("Deductions")}</th>
                      <th style={{ padding: "10px 16px", textAlign: "end" }}>{t("Net Payout")}</th>
                      <th style={{ padding: "10px 16px", textAlign: "start" }}>{t("Status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.payrolls || []).map((p, idx) => (
                      <tr key={idx} style={{ borderBottom: "1px solid var(--bg-subtle)" }}>
                        <td style={{ padding: "12px 16px", fontWeight: 600, color: "var(--text-main)", textAlign: "start" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <CircleUser className="h-4 w-4 text-muted-foreground" /> {p.employee_name}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px", color: "var(--text-secondary)", textAlign: "start" }}>{p.role_name || t("Staff")}</td>
                        <td style={{ padding: "12px 16px", textAlign: "end" }}><bdi>{fmt(p.base_salary || 0)}</bdi></td>
                        <td style={{ padding: "12px 16px", color: "#8B5CF6", fontWeight: 600, textAlign: "end" }}><bdi>{fmt(p.commissions || 0)}</bdi></td>
                        <td style={{ padding: "12px 16px", color: "var(--danger)", textAlign: "end" }}><bdi>-{fmt(p.late_deductions || 0)}</bdi></td>
                        <td style={{ padding: "12px 16px", fontWeight: 700, color: "var(--text-main)", textAlign: "end" }}><bdi>{fmt(p.net_payout || 0)}</bdi></td>
                        <td style={{ padding: "12px 16px", textAlign: "start" }}>
                          <span style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 6,
                            backgroundColor: p.status === "paid" ? "#D1FAE5" : p.status === "approved" ? "#DBEAFE" : "var(--bg-app)",
                            color: p.status === "paid" ? "#047857" : p.status === "approved" ? "#1E40AF" : "var(--text-secondary)",
                            textTransform: "capitalize",
                          }}>
                            {p.status || "draft"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {!loading && data && tab === "appointments" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* By Status */}
            {data.by_status && (
              <div
                className="mobile-grid-1"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
                  gap: 12,
                }}
              >
                {data.by_status.map((s) => (
                  <div
                    key={s.status}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      borderRadius: 10,
                      padding: "14px 18px",
                      textAlign: "center",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 26,
                        fontWeight: 700,
                        color: "var(--text-main)",
                      }}
                    >
                      {s.count}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--text-secondary)",
                        marginTop: 4,
                        textTransform: "capitalize",
                      }}
                    >
                      {s.status.replace("_", " ")}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* By Day Chart */}
            {data.by_day && data.by_day.length > 0 && (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 12,
                  padding: 24,
                }}
              >
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    marginBottom: 20,
                    marginTop: 0,
                  }}
                >
                  {t("Daily Appointments")}
                </h3>
                <div style={{ height: 240, width: "100%" }}>
                  <Suspense fallback={<div>{t("Loading chart...")}</div>}>
                    <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.by_day}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-subtle)" />
                      <XAxis
                        dataKey="date"
                        reversed={isRTL}
                        tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                        tickFormatter={(v) => v?.slice(5)}
                      />
                      <YAxis
                        orientation={isRTL ? "right" : "left"}
                        tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                        allowDecimals={false}
                      />
                      <Tooltip contentStyle={{ textAlign: isRTL ? "right" : "left", direction: isRTL ? "rtl" : "ltr" }} />
                      <Line
                        type="monotone"
                        dataKey="count"
                        stroke="var(--primary)"
                        strokeWidth={2}
                        dot={false}
                        name="Appointments"
                      />
                    </LineChart>
                    </ResponsiveContainer>
                  </Suspense>
                </div>
              </div>
            )}

            {/* By Dentist */}
            {data.by_dentist && data.by_dentist.length > 0 && (
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 12,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    padding: "16px 20px",
                    borderBottom: "1px solid var(--border-color)",
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      margin: 0,
                    }}
                  >
                    By Dentist
                  </h3>
                </div>
                <div className="mobile-scroll-x" style={{ overflowX: "auto" }}>
                  <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 14,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        backgroundColor: "var(--bg-app)",
                        borderBottom: "1px solid var(--border-color)",
                      }}
                    >
                      {["Dentist", "Total", "Completed", "Completion Rate"].map(
                        (h) => (
                          <th
                            key={h}
                            style={{
                              padding: "10px 16px",
                              textAlign: "start",
                              fontSize: 12,
                              fontWeight: 600,
                              color: "var(--text-secondary)",
                            }}
                          >
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {data.by_dentist.map((d, i) => {
                      const rate =
                        d.total > 0
                          ? Math.round((d.completed / d.total) * 100)
                          : 0;
                      return (
                        <tr
                          key={i}
                          style={{ borderBottom: "1px solid var(--bg-subtle)" }}
                        >
                          <td
                            style={{
                              padding: "10px 16px",
                              fontWeight: 600,
                              color: "var(--text-main)",
                            }}
                          >
                            Dr. {d.dentist}
                          </td>
                          <td
                            style={{ padding: "10px 16px", color: "var(--text-secondary)" }}
                          >
                            {d.total}
                          </td>
                          <td
                            style={{
                              padding: "10px 16px",
                              color: "var(--success)",
                              fontWeight: 500,
                            }}
                          >
                            {d.completed}
                          </td>
                          <td style={{ padding: "10px 16px" }}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <div
                                style={{
                                  height: 6,
                                  flex: 1,
                                  backgroundColor: "var(--bg-subtle)",
                                  borderRadius: 3,
                                }}
                              >
                                <div
                                  style={{
                                    height: "100%",
                                    width: `${rate}%`,
                                    backgroundColor: "var(--success)",
                                    borderRadius: 3,
                                  }}
                                />
                              </div>
                              <span
                                style={{
                                  fontSize: 12,
                                  fontWeight: 600,
                                  color: "var(--text-main)",
                                  minWidth: 36,
                                }}
                              >
                                {rate}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </div>
            )}
          </div>
        )}

        {!loading && data && tab === "inventory" && data.items && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 12,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid var(--border-color)",
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <h3
                style={{
                  fontSize: 15,
                  fontWeight: 600,
                  color: "var(--text-main)",
                  margin: 0,
                }}
              >
                Inventory Status
              </h3>
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                <span style={{ color: "var(--danger)", fontWeight: 600 }}>
                  {data.items.filter((i) => i.is_low_stock).length}
                </span>{" "}
                low stock items
              </div>
            </div>
            <div className="mobile-scroll-x" style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 14,
                }}
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor: "var(--bg-app)",
                      borderBottom: "1px solid var(--border-color)",
                    }}
                  >
                    {[
                      { key: "Item", align: "start" },
                      { key: "Category", align: "start" },
                      { key: "Cabinet", align: "start" },
                      { key: "Quantity", align: "end" },
                      { key: "Min Stock", align: "end" },
                      { key: "Status", align: "start" },
                    ].map((h) => (
                      <th
                        key={h.key}
                        style={{
                          padding: "10px 16px",
                          textAlign: h.align,
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--text-secondary)",
                        }}
                      >
                        {h.key}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item, i) => (
                    <tr
                      key={i}
                      style={{
                        borderBottom: "1px solid var(--bg-subtle)",
                        backgroundColor: item.is_low_stock
                          ? "var(--bg-surface)BEB"
                          : "transparent",
                      }}
                    >
                      <td
                        style={{
                          padding: "10px 16px",
                          fontWeight: 600,
                          color: "var(--text-main)",
                          textAlign: "start",
                        }}
                      >
                        {item.name}
                      </td>
                      <td
                        style={{
                          padding: "10px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                          textAlign: "start",
                        }}
                      >
                        {item.category_name || "—"}
                      </td>
                      <td style={{ padding: "10px 16px", textAlign: "start" }}>
                        {item.cabinet_label && (
                          <span
                            style={{
                              backgroundColor: "var(--bg-subtle)",
                              color: "var(--text-main)",
                              fontSize: 11,
                              padding: "2px 6px",
                              borderRadius: 4,
                              fontFamily: "monospace",
                            }}
                          >
                            <bdi dir="ltr">{item.cabinet_label}</bdi>
                          </span>
                        )}
                      </td>
                      <td
                        style={{
                          padding: "10px 16px",
                          fontWeight: 700,
                          color: item.is_low_stock ? "var(--danger)" : "var(--text-main)",
                          textAlign: "end",
                        }}
                      >
                        <bdi>{item.quantity} {item.unit}</bdi>
                      </td>
                      <td
                        style={{
                          padding: "10px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                          textAlign: "end",
                        }}
                      >
                        <bdi>{item.min_quantity} {item.unit}</bdi>
                      </td>
                      <td style={{ padding: "10px 16px", textAlign: "start" }}>
                        {item.is_low_stock ? (
                          <span
                            style={{
                              backgroundColor: "var(--danger-bg)",
                              color: "var(--danger)",
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "2px 8px",
                              borderRadius: 999,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <AlertTriangle className="h-3.5 w-3.5" /> LOW STOCK
                          </span>
                        ) : (
                          <span
                            style={{
                              backgroundColor: "#F0FDF4",
                              color: "#059669",
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "2px 8px",
                              borderRadius: 999,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
