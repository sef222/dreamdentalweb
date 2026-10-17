"use client";
import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router";
import AppLayout from "@/components/AppLayout";
import { Card, Skeleton } from "@/components/ui";
import { useCurrency } from "@/utils/currency";
import { cachedFetch } from "@/utils/cache";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { CustomToothIcon } from "../../components/CustomToothIcon";
import { Hand, Calendar, CircleDollarSign, Coffee, BarChart3, Armchair, FileText, Package } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const COLORS = ["#2F6F6A", "#059669", "#D97706", "#8B5CF6", "#DC2626"];

const MetricCard = React.memo(function MetricCard({ label, value, sub, icon, color = "var(--primary)", trend }) {
  return (
    <Card style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: 14 }}>
      <div style={{
        width: 46, height: 46, borderRadius: "var(--radius-md)", flexShrink: 0,
        backgroundColor: color + "18", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22,
      }}>
        {React.isValidElement(icon) ? icon : (typeof icon === 'function' || (icon && typeof icon === 'object')) ? React.createElement(icon, { className: "h-5 w-5" }) : icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {label}
        </div>
        <div style={{ fontSize: 26, fontWeight: 800, color: "var(--text-main)", letterSpacing: "-0.03em", lineHeight: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          <bdi>{value}</bdi>
        </div>
        {sub && (
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 5, display: "flex", alignItems: "center", gap: 4 }}>
            {trend && <span style={{ color: trend === "up" ? "var(--success)" : "var(--danger)", fontWeight: 600 }}>{trend === "up" ? "↑" : "↓"}</span>}
            {sub}
          </div>
        )}
      </div>
    </Card>
  );
});

const STATUS_COLORS = {
  scheduled: "#2F6F6A",
  confirmed: "#8B5CF6",
  arrived: "#D97706",
  in_treatment: "#DC2626",
  completed: "#059669",
  cancelled: "#9CA3AF",
  "no-show": "#DC2626",
};

const STATUS_BG = {
  scheduled: "#EFF6FF",
  confirmed: "#F5F3FF",
  arrived: "#FFFBEB",
  in_treatment: "#FEF2F2",
  completed: "#F0FDF4",
  cancelled: "#F9FAFB",
  "no-show": "#FEF2F2",
};

export function getDashboardGreeting({ currentHour, user, t, isRTL }) {
  const timeGreeting =
    currentHour < 12
      ? t("Good morning")
      : currentHour < 17
      ? t("Good afternoon")
      : t("Good evening");
  const displayName =
    user?.first_name ||
    (user?.role_name ? t(user.role_name) : t("Doctor"));
  const separator = isRTL ? "، " : ", ";
  return `${timeGreeting}${separator}${displayName}`;
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const money = useCurrency();
  const { t, language, isRTL } = useLanguage();
  const { currentTime, currentHour, formatDate, formatTime } = useTime();
  const locale = language === "ar" ? "ar-EG" : "en-US";

  useEffect(() => {
    const u = sessionStorage.getItem("dental_user");
    if (u) setUser(JSON.parse(u));
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const d = await cachedFetch("/api/reports?type=dashboard", 60_000);
      setData(d);
    } catch (e) {
      setError(t("Failed to load dashboard"));
    } finally {
      setLoading(false);
    }
  };

  const today = useMemo(
    () => formatDate(currentTime, { weekday: "long", month: "long", day: "numeric" }),
    [formatDate, currentTime]
  );

  const chartData = useMemo(() => {
    if (data?.monthly_revenue && data.monthly_revenue.length > 0 && data.monthly_revenue.some((r) => Number(r.revenue || 0) > 0)) {
      return data.monthly_revenue.map((r) => ({
        name: formatDate(r.month, { month: "short" }),
        revenue: Number(r.revenue || 0),
      }));
    }
    if (data?.revenueData && data.revenueData.some((d) => d.revenue > 0)) {
      return data.revenueData;
    }
    return [];
  }, [data, formatDate]);

  const hasRevenueData = chartData.some((d) => d.revenue > 0);

  const greeting = useMemo(
    () => getDashboardGreeting({ currentHour, user, t, isRTL }),
    [currentHour, user, t, isRTL]
  );

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen">

        {/* Header */}
        <div style={{ marginBottom: 28 }} className="slide-up">
          <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0, letterSpacing: "-0.03em", color: "var(--text-main)" }}>
            {greeting} <Hand className="h-5 w-5 inline-block" />
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 14, margin: "5px 0 0", fontWeight: 400 }}>
            {today} · {t("Here's your clinic at a glance")}
          </p>
        </div>

        {error && (
          <div style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)", padding: "12px 16px", borderRadius: "var(--radius-md)", marginBottom: 24, fontSize: 14 }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1,2,3,4].map(i => <Skeleton key={i} height="96px" borderRadius="var(--radius-lg)" />)}
            </div>
            <Skeleton height="320px" borderRadius="var(--radius-lg)" />
          </div>
        ) : data && (
          <div className="fade-in">

            {/* ── Top metrics ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <MetricCard
                label={t("Appointments Today")}
                value={data.stats?.appointments?.today ?? 0}
                sub={`${data.stats?.appointments?.completed ?? 0} ${t("completed")}`}
                icon={<Calendar className="h-5 w-5" />} color="#2F6F6A" trend="up"
              />
              <MetricCard
                label={t("Waiting / In Chair")}
                value={data.today_appointments?.filter(a => ["arrived","in_treatment"].includes(a.status)).length ?? 0}
                sub={t("Patients in clinic now")}
                icon={<Armchair className="h-5 w-5" />} color="#D97706"
              />
              {data.can_view_financial ? (
                <MetricCard
                  label={t("Revenue Today")}
                  value={money.format(data.stats?.revenue?.today || 0, { digits: 0 })}
                  sub={t("Collected today")}
                  icon={<CircleDollarSign className="h-5 w-5" />} color="#059669" trend="up"
                />
              ) : (
                <MetricCard
                  label={t("Low Stock Items")}
                  value={data.stats?.inventory?.low_stock ?? 0}
                  sub={`${data.stats?.inventory?.expiring ?? 0} ${t("expiring soon")}`}
                  icon={<Package className="h-5 w-5" />} color="#059669"
                />
              )}
              <MetricCard
                label={t("Treatments In Progress")}
                value={data.today_appointments?.filter(a => a.status === "in_treatment").length ?? 0}
                sub={`${data.stats?.patients?.total ?? 0} ${t("total patients")}`}
                icon={<CustomToothIcon className="h-5 w-5" />} color="#8B5CF6"
              />
            </div>

            {/* ── Hero: Today's Schedule (full-width) ── */}
            <Card style={{ marginBottom: 24, overflow: "hidden" }}>
              <div className="mobile-stack" style={{ padding: "18px 24px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                <div>
                  <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Today's Schedule")}</h2>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
                    {data.today_appointments?.length || 0} {t("appointments")} · {data.today_appointments?.filter(a => a.status === "completed").length || 0} {t("done")}
                  </div>
                </div>
                <Link to="/appointments" style={{ fontSize: 13, color: "var(--primary)", textDecoration: "none", fontWeight: 600, padding: "6px 14px", borderRadius: "var(--radius-md)", backgroundColor: "var(--primary-bg)", whiteSpace: "nowrap", flexShrink: 0 }}>
                  {t("Open Calendar")} {isRTL ? "←" : "→"}
                </Link>
              </div>
              {data.today_appointments?.length === 0 ? (
                <div style={{ padding: "48px 24px", textAlign: "center", color: "var(--text-muted)" }}>
                  <div style={{ fontSize: 36, marginBottom: 8 }}><Coffee className="h-5 w-5 inline-block" /></div>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{t("No appointments today")}</div>
                  <div style={{ fontSize: 13, marginTop: 4 }}>{t("Time to catch up on records.")}</div>
                </div>
              ) : (
                <div>
                  {data.today_appointments.slice(0, 8).map((appt, idx) => {
                    const statusColor = STATUS_COLORS[appt.status] || "#6B7280";
                    const statusBg = STATUS_BG[appt.status] || "var(--bg-surface)";
                    return (
                      <div
                        key={appt.id}
                        className="mobile-grid-1"
                        style={{
                          display: "grid", gridTemplateColumns: "72px 1fr auto",
                          alignItems: "center", gap: 16,
                          padding: "14px 24px",
                          borderBottom: idx < data.today_appointments.slice(0,8).length - 1 ? "1px solid var(--border-color)" : "none",
                          transition: "background 0.15s",
                        }}
                        onMouseEnter={e => e.currentTarget.style.backgroundColor = "var(--bg-surface)"}
                        onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}
                      >
                        {/* Time + Patient row on mobile */}
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-main)" }}>{formatTime(appt.scheduled_at)}</div>
                          <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{appt.duration_minutes}{t("min")}</div>
                        </div>
                        {/* Patient + treatment */}
                        <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                          <div style={{ width: 36, height: 36, borderRadius: "50%", backgroundColor: "var(--primary-bg)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, color: "var(--primary)", fontWeight: 700, flexShrink: 0 }}>
                            {appt.patient_name?.[0] || "?"}
                          </div>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <Link to={`/patients/${appt.patient_id}`} style={{ fontSize: 14, fontWeight: 600, color: "var(--text-main)", textDecoration: "none", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {appt.patient_name}
                            </Link>
                            <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {appt.treatment_type || t("General")}{appt.chair_name ? ` · ${appt.chair_name.toLowerCase().startsWith("chair") || appt.chair_name.includes("كرسي") ? appt.chair_name : `${t("Chair")} ${appt.chair_name}`}` : ""}{appt.dentist_name ? ` · ${t("Dr.")} ${appt.dentist_name}` : ""}
                            </div>
                          </div>
                        </div>
                        {/* Status badge */}
                        <div style={{ padding: "4px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, backgroundColor: statusBg, color: statusColor, whiteSpace: "nowrap", letterSpacing: "0.03em", textTransform: "capitalize", flexShrink: 0 }}>
                          {t(appt.status.replace("_", " "))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* ── Bottom row: Revenue chart + Procedures + Activity ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">

              {/* Revenue chart — only if user has financial permission */}
              {data.can_view_financial ? (
                <Card className="col-span-1 md:col-span-2 lg:col-span-6" style={{ padding: 22 }}>
                  <div className="mobile-stack" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, gap: 8 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Revenue (Last 6 months)")}</h3>
                    <div style={{ fontSize: 20, fontWeight: 800, color: "var(--primary)", flexShrink: 0 }}>
                      <bdi>{money.format(data.stats?.revenue?.today || 0, { digits: 0 })}</bdi>
                      <span style={{ fontSize: 11, fontWeight: 400, color: "var(--text-muted)", marginInlineStart: 4 }}>{t("today")}</span>
                    </div>
                  </div>
                  {hasRevenueData ? (
                    <div style={{ height: 180, width: "100%", minHeight: 180 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData} margin={isRTL ? { top: 5, right: -20, left: 5, bottom: 0 } : { top: 5, right: 5, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#2F6F6A" stopOpacity={0.25} />
                              <stop offset="95%" stopColor="#2F6F6A" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                          <XAxis dataKey="name" reversed={isRTL} axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} dy={8} />
                          <YAxis orientation={isRTL ? "right" : "left"} axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} tickFormatter={v => `${v}`} />
                          <RechartsTooltip contentStyle={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-color)", borderRadius: 8, fontSize: 12, textAlign: isRTL ? "right" : "left", direction: isRTL ? "rtl" : "ltr" }} />
                          <Area type="monotone" dataKey="revenue" stroke="#2F6F6A" strokeWidth={2.5} fillOpacity={1} fill="url(#revGrad)" dot={false} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div style={{ height: 180, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
                      <div style={{ fontSize: 32, marginBottom: 8 }}><BarChart3 className="h-5 w-5 inline-block" /></div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{t("Revenue tracking starts here")}</div>
                      <div style={{ fontSize: 12, marginTop: 4 }}>{t("Create invoices to see revenue data")}</div>
                      <Link to="/financial" style={{ marginTop: 12, color: "var(--primary)", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>{t("Go to Financial")} {isRTL ? "←" : "→"}</Link>
                    </div>
                  )}
                </Card>
              ) : (
                <Card className="col-span-1 md:col-span-2 lg:col-span-6" style={{ padding: 22 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Today's Overview")}</h3>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{t("Clinical Summary")}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div style={{ padding: "14px 16px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 600 }}>{t("Scheduled")}</div>
                      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--primary)", marginTop: 4 }}>
                        {data.today_appointments?.filter(a => a.status === "scheduled").length ?? 0}
                      </div>
                    </div>
                    <div style={{ padding: "14px 16px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 600 }}>{t("In Treatment")}</div>
                      <div style={{ fontSize: 22, fontWeight: 800, color: "#8B5CF6", marginTop: 4 }}>
                        {data.today_appointments?.filter(a => a.status === "in_treatment").length ?? 0}
                      </div>
                    </div>
                    <div style={{ padding: "14px 16px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 600 }}>{t("Completed")}</div>
                      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--success)", marginTop: 4 }}>
                        {data.today_appointments?.filter(a => a.status === "completed").length ?? 0}
                      </div>
                    </div>
                  </div>
                  <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
                    <Link to="/appointments" style={{ fontSize: 12, color: "var(--primary)", fontWeight: 600, textDecoration: "none", padding: "6px 12px", backgroundColor: "var(--primary-bg)", borderRadius: "var(--radius-sm)" }}>
                      {t("View Calendar")} {isRTL ? "←" : "→"}
                    </Link>
                    <Link to="/patients" style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 600, textDecoration: "none", padding: "6px 12px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-sm)" }}>
                      {t("View Patients")} {isRTL ? "←" : "→"}
                    </Link>
                  </div>
                </Card>
              )}

              {/* Procedures breakdown */}
              <Card className="col-span-1 lg:col-span-3" style={{ padding: 22 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 16px", color: "var(--text-main)" }}>{t("Procedures")}</h3>
                {data.procedureData?.length > 0 ? (
                  <>
                    <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
                      <PieChart width={140} height={140}>
                        <Pie data={data.procedureData} cx="50%" cy="50%" innerRadius={42} outerRadius={60} paddingAngle={3} dataKey="value">
                          {data.procedureData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <RechartsTooltip contentStyle={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-color)", borderRadius: 8, fontSize: 12, textAlign: isRTL ? "right" : "left", direction: isRTL ? "rtl" : "ltr" }} />
                      </PieChart>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {data.procedureData.slice(0, 4).map((entry, i) => {
                        const parts = entry.name ? entry.name.split(",").map(s => s.trim()).filter(Boolean) : [];
                        const mainLabel = parts.length > 0 ? parts[0] : entry.name;
                        const extraCount = parts.length > 1 ? parts.length - 1 : 0;
                        
                        return (
                          <div key={entry.name} className="flex items-center justify-between gap-2 w-full overflow-hidden text-xs">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                              <span 
                                title={entry.name}
                                className="truncate whitespace-nowrap overflow-hidden text-ellipsis flex-1"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {mainLabel}
                              </span>
                              {extraCount > 0 && (
                                <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full" style={{ backgroundColor: "var(--bg-surface)", color: "var(--text-muted)" }}>
                                  +{extraCount}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 font-semibold" style={{ color: "var(--text-main)" }}>{entry.value}</span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div style={{ textAlign: "center", color: "var(--text-muted)", paddingTop: 24 }}>
                    <div style={{ fontSize: 28, marginBottom: 8 }}><CustomToothIcon className="h-5 w-5 inline-block" /></div>
                    <div style={{ fontSize: 13 }}>{t("No procedures logged yet")}</div>
                  </div>
                )}
              </Card>

              {/* Recent Activity */}
              <Card className="col-span-1 lg:col-span-3" style={{ padding: 22 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 14px", color: "var(--text-main)" }}>{t("Recent Activity")}</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {data.recent_activity?.length > 0 ? data.recent_activity.slice(0, 6).map((act, i) => (
                    <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                      <div style={{ fontSize: 14, padding: "5px 6px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-sm)", flexShrink: 0, lineHeight: 1 }}>
                        {act.icon === "📝" || act.icon === "patient" || act.type === "patient" ? <FileText className="h-4 w-4" /> :
                         act.icon === "💰" || act.icon === "payment" || act.type === "payment" ? <CircleDollarSign className="h-4 w-4" /> :
                         act.icon === "📅" || act.icon === "appointment" || act.type === "appointment" ? <Calendar className="h-4 w-4" /> :
                         typeof act.icon === 'function' || (act.icon && typeof act.icon === 'object') ? <act.icon className="h-4 w-4" /> :
                         <FileText className="h-4 w-4" />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <a href={act.link} style={{ fontSize: 12, color: "var(--text-main)", fontWeight: 500, textDecoration: "none", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {act.text}
                        </a>
                        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                          {formatTime(act.time)}
                        </div>
                      </div>
                    </div>
                  )) : (
                    <div style={{ color: "var(--text-muted)", fontSize: 13, paddingTop: 8 }}>{t("No recent activity.")}</div>
                  )}
                </div>
              </Card>

            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
