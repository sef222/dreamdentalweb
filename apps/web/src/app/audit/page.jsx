"use client";
import { useState, useEffect, useCallback } from "react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui";
import { useTime } from "@/utils/useTime";
import { useLanguage } from "@/utils/useLanguage";

const ACTION_THEME = {
  LOGIN: { color: "var(--primary)", bg: "var(--primary-bg)" },
  CREATE_PATIENT: { color: "var(--success)", bg: "var(--success-bg)" },
  UPDATE_PATIENT: { color: "var(--warning)", bg: "var(--warning-bg)" },
  DELETE_PATIENT: { color: "var(--danger)", bg: "var(--danger-bg)" },
  CREATE_APPOINTMENT: { color: "var(--success)", bg: "var(--success-bg)" },
  UPDATE_APPOINTMENT: { color: "var(--warning)", bg: "var(--warning-bg)" },
  DELETE_APPOINTMENT: { color: "var(--danger)", bg: "var(--danger-bg)" },
  CREATE_INVOICE: { color: "var(--success)", bg: "var(--success-bg)" },
  CREATE_PAYMENT: { color: "var(--success)", bg: "var(--success-bg)" },
  UPDATE_SETTINGS: { color: "#8B5CF6", bg: "rgba(139, 92, 246, 0.15)" },
  CREATE_USER: { color: "var(--success)", bg: "var(--success-bg)" },
  UPDATE_USER: { color: "var(--warning)", bg: "var(--warning-bg)" },
  DELETE_USER: { color: "var(--danger)", bg: "var(--danger-bg)" },
};

export default function AuditPage() {
  const { formatDateTime } = useTime();
  const { t, isRTL } = useLanguage();
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const params = new URLSearchParams({
        page,
        limit: 50,
        ...(actionFilter ? { action: actionFilter } : {}),
      });
      const res = await fetch(`/api/audit?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error();
      const d = await res.json();
      setLogs(d.logs || []);
      setTotal(d.total || 0);
    } catch (e) {
      setError("Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.ceil(total / 50);

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen" style={{ fontFamily: "Inter, sans-serif" }}>
        <div style={{ marginBottom: 24 }}>
          <h1
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: "var(--text-main)",
              margin: 0,
            }}
          >
            {t("Audit Logs")}
          </h1>
          <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
            {total.toLocaleString()} total records
          </p>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 mb-5">
          <input
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            placeholder={t("Filter by action (e.g. LOGIN, CREATE_PATIENT)...")}
            style={{
              flex: 1,
              padding: "9px 14px",
              border: "1px solid var(--border-color)",
              borderRadius: 8,
              fontSize: 14,
              color: "var(--text-main)",
              backgroundColor: "var(--bg-app)",
              outline: "none",
              fontFamily: "Inter, sans-serif",
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setActionFilter("");
              setPage(1);
            }}
          >
            {t("Clear")}
          </Button>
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
                  {["Timestamp", "User", "Action", "Entity", "IP Address"].map(
                    (h) => (
                      <th
                        key={h}
                        style={{
                          padding: "11px 16px",
                          textAlign: "start",
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--text-secondary)",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {t(h)}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={5}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      {t("Loading...")}
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      {t("No audit logs found")}
                    </td>
                  </tr>
                ) : (
                  logs.map((log, i) => (
                    <tr
                      key={log.id}
                      style={{
                        borderBottom:
                          i < logs.length - 1 ? "1px solid var(--bg-subtle)" : "none",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.backgroundColor = "transparent")
                      }
                    >
                      <td data-label="Timestamp"
                        style={{
                          padding: "10px 16px",
                          color: "var(--text-secondary)",
                          whiteSpace: "nowrap",
                          fontFamily: "monospace",
                          fontSize: 12,
                        }}
                      >
                        <bdi dir="ltr">{formatDateTime(log.created_at)}</bdi>
                      </td>
                      <td data-label="User" style={{ padding: "10px 16px" }}>
                        <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                          {log.user_name || "System"}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          <bdi dir="ltr">{log.email}</bdi>
                        </div>
                      </td>
                      <td data-label="Action" style={{ padding: "10px 16px" }}>
                        <span
                          style={{
                            backgroundColor: ACTION_THEME[log.action]?.bg || "var(--bg-app)",
                            color: ACTION_THEME[log.action]?.color || "var(--text-secondary)",
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "3px 8px",
                            borderRadius: 6,
                            fontFamily: "monospace",
                          }}
                        >
                          {log.action}
                        </span>
                      </td>
                      <td data-label="Entity"
                        style={{
                          padding: "10px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 12,
                        }}
                      >
                        {log.entity_type && (
                          <span>
                            {log.entity_type} <bdi dir="ltr">#{log.entity_id}</bdi>
                          </span>
                        )}
                      </td>
                      <td data-label="IP Address"
                        style={{
                          padding: "10px 16px",
                          color: "var(--text-muted)",
                          fontFamily: "monospace",
                          fontSize: 12,
                        }}
                      >
                        <bdi dir="ltr">{log.ip_address || "—"}</bdi>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 p-4 md:p-5 border-t border-color bg-surface">
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                Page {page} of {totalPages} ({total.toLocaleString()} total)
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  style={{
                    padding: "5px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: page === 1 ? "default" : "pointer",
                    color: page === 1 ? "#D1D5DB" : "var(--text-main)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {isRTL ? "→" : "←"} {t("Prev")}
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  style={{
                    padding: "5px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: page === totalPages ? "default" : "pointer",
                    color: page === totalPages ? "#D1D5DB" : "var(--text-main)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {t("Next")} {isRTL ? "←" : "→"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
