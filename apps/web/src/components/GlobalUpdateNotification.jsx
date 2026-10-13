"use client";
import React from "react";
import {
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Terminal,
  X,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Pause,
  Play,
} from "lucide-react";
import { useUpdateStatus } from "@/hooks/useUpdateStatus";
import { useLanguage } from "@/utils/useLanguage";

function formatBytes(bytes) {
  if (!bytes || bytes <= 0 || Number.isNaN(bytes)) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.max(1, Math.round(kb))} KB`;
}

function formatSpeed(bytesPerSec) {
  if (!bytesPerSec || bytesPerSec <= 0) return null;
  const mbps = bytesPerSec / (1024 * 1024);
  if (mbps >= 1) return `${mbps.toFixed(1)} MB/s`;
  const kbps = bytesPerSec / 1024;
  return `${Math.round(kbps)} KB/s`;
}

export default function GlobalUpdateNotification() {
  const {
    status,
    notificationDismissed,
    logsExpanded,
    pauseDownload,
    resumeDownload,
    applyUpdate,
    retryUpdate,
    dismissNotification,
    toggleLogsExpanded,
  } = useUpdateStatus();
  const { t } = useLanguage();

  if (!status || notificationDismissed) return null;

  const {
    state,
    currentVersion = "1.2.0",
    availableUpdate,
    stagedUpdate,
    progress,
    error,
    errorDetails,
    stageMessage,
    logs = [],
    notificationVisible,
  } = status;

  // Never show the update operation notification merely because an update is being checked or is available
  if (
    state === "idle" ||
    state === "no_update" ||
    state === "checking" ||
    state === "available" ||
    state === "skipped"
  ) {
    return null;
  }

  const isFailed = state === "failed" || state === "download_failed";
  const isStaged = state === "staged";
  const isCompleted = state === "completed";
  const isDownloading = state === "downloading" || state === "download_paused";
  const isPaused = state === "download_paused" || Boolean(progress?.isPaused);
  const isVerifyingOrStaging = state === "verifying" || state === "verified" || state === "preparing";
  const isInstallingOrRestarting =
    state === "installing" ||
    state === "restarting" ||
    state === "backing_up" ||
    state === "health_check" ||
    state === "health_checking";

  const isOperationActive =
    isDownloading ||
    isVerifyingOrStaging ||
    isInstallingOrRestarting ||
    isStaged ||
    isFailed ||
    isCompleted;

  if (!notificationVisible || !isOperationActive) return null;

  const targetVersion =
    stagedUpdate?.version || availableUpdate?.version || "";
  const totalBytes = progress?.totalBytes || availableUpdate?.size || 0;
  const bytesDownloaded = progress?.bytesDownloaded || 0;
  const hasKnownTotal = totalBytes > 0;
  const safePercent = hasKnownTotal
    ? Math.min(100, Math.max(0, Math.round(progress?.percentage ?? (bytesDownloaded / totalBytes) * 100)))
    : 0;
  const speedText = formatSpeed(progress?.speedBytesPerSec);

  let headerTitle = "Updating DreamDental";
  let headerBadgeColor = "#0D9488";
  let HeaderIcon = RefreshCw;
  let spinIcon = false;

  if (isFailed) {
    headerTitle = "Update Failed";
    headerBadgeColor = "#EF4444";
    HeaderIcon = AlertTriangle;
    spinIcon = false;
  } else if (isStaged) {
    headerTitle = "Update Ready";
    headerBadgeColor = "#10B981";
    HeaderIcon = ShieldCheck;
    spinIcon = false;
  } else if (isCompleted) {
    headerTitle = "Update Complete";
    headerBadgeColor = "#10B981";
    HeaderIcon = CheckCircle2;
    spinIcon = false;
  } else if (isDownloading) {
    headerTitle = isPaused ? "Update Download Paused" : "Updating DreamDental";
    headerBadgeColor = "#0D9488";
    HeaderIcon = Download;
    spinIcon = false;
  } else {
    headerTitle = "Updating DreamDental";
    headerBadgeColor = "#0D9488";
    HeaderIcon = RefreshCw;
    spinIcon = true;
  }

  const displayStage =
    stageMessage && stageMessage !== "Idle"
      ? stageMessage
      : isFailed
      ? `Update failed: ${error || "Unknown error"}`
      : isStaged
      ? status.mode === "immediate"
        ? "Waiting for confirmation..."
        : "Update ready"
      : isDownloading
      ? hasKnownTotal
        ? `Downloading... ${safePercent}%`
        : `Downloading... (${formatBytes(bytesDownloaded)} downloaded)`
      : isVerifyingOrStaging
      ? status.mode === "immediate"
        ? "Verifying package..."
        : "Verifying SHA-256..."
      : isInstallingOrRestarting
      ? `Installing DreamDental ${targetVersion || ""}...`
      : "Starting update...";

  return (
    <aside
      data-testid="global-update-notification"
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        top: "16px",
        insetInlineEnd: "16px",
        zIndex: 99999,
        width: "380px",
        maxWidth: "calc(100vw - 32px)",
        backgroundColor: "#111827",
        color: "#F9FAFB",
        borderRadius: "14px",
        border: `1px solid ${
          isFailed
            ? "rgba(239, 68, 68, 0.45)"
            : isStaged
            ? "rgba(16, 185, 129, 0.45)"
            : "rgba(255, 255, 255, 0.14)"
        }`,
        boxShadow: "0 20px 40px -12px rgba(0, 0, 0, 0.5)",
        fontFamily: '"Inter", sans-serif',
        overflow: "hidden",
        pointerEvents: "auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 14px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "rgba(255, 255, 255, 0.02)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <div
            style={{
              width: "28px",
              height: "28px",
              borderRadius: "8px",
              backgroundColor: `${headerBadgeColor}22`,
              color: headerBadgeColor,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <HeaderIcon
              size={16}
              style={
                spinIcon
                  ? { animation: "otaSpin 1.2s linear infinite" }
                  : undefined
              }
            />
          </div>
          <div style={{ minWidth: 0 }}>
            <div
              data-testid="notification-header-title"
              style={{
                fontSize: "13px",
                fontWeight: 600,
                color: "#F9FAFB",
                lineHeight: 1.2,
              }}
            >
              {headerTitle}
            </div>
            <div
              style={{
                fontSize: "11px",
                color: "#9CA3AF",
                marginTop: "2px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {targetVersion
                ? `DreamDental v${currentVersion} to v${targetVersion}`
                : `DreamDental v${currentVersion}`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissNotification}
          aria-label={t("Dismiss update notification")}
          title={t("Dismiss")}
          style={{
            background: "transparent",
            border: "none",
            color: "#9CA3AF",
            cursor: "pointer",
            padding: "4px",
            borderRadius: "6px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <X size={15} />
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: "14px", display: "flex", flexDirection: "column", gap: "10px" }}>
        {/* Current Stage Line */}
        <div
          data-testid="notification-stage-message"
          style={{
            fontSize: "12px",
            fontWeight: 500,
            color: isFailed ? "#FCA5A5" : "#E5E7EB",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <span>{displayStage}</span>
          {isDownloading && hasKnownTotal && (
            <span style={{ fontWeight: 700, color: "#5EEAD4", flexShrink: 0 }}>
              {safePercent}%
            </span>
          )}
        </div>

        {/* Download Progress Bar & Metrics */}
        {(isDownloading || isVerifyingOrStaging) && (
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <div
              data-testid="ota-progress-bar"
              style={{
                height: "6px",
                width: "100%",
                backgroundColor: "rgba(255, 255, 255, 0.1)",
                borderRadius: "9999px",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: isVerifyingOrStaging
                    ? "100%"
                    : hasKnownTotal
                    ? `${safePercent}%`
                    : "45%",
                  backgroundColor: isPaused ? "#F59E0B" : "#14B8A6",
                  transition: "width 250ms ease",
                }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                fontSize: "11px",
                color: "#9CA3AF",
              }}
            >
              <span data-testid="ota-downloaded-bytes">
                {hasKnownTotal
                  ? `Downloaded: ${formatBytes(bytesDownloaded)} / ${formatBytes(totalBytes)}`
                  : `${formatBytes(bytesDownloaded)} downloaded`}
              </span>
              {speedText && <span>{speedText}</span>}
            </div>

            <div
              style={{
                fontSize: "11px",
                color: "#9CA3AF",
                backgroundColor: "rgba(255, 255, 255, 0.03)",
                padding: "6px 8px",
                borderRadius: "6px",
                border: "1px solid rgba(255, 255, 255, 0.06)",
              }}
            >
              DreamDental remains fully usable while the update prepares.
            </div>
          </div>
        )}

        {/* Staged Ready State */}
        {isStaged && (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "12px", color: "#D1D5DB", lineHeight: 1.4 }}>
              DreamDental <strong>v{targetVersion}</strong> is ready to install.
              <div style={{ fontSize: "11px", color: "#9CA3AF", marginTop: "2px" }}>
                Downloaded and verified (SHA-256)
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "2px" }}>
              <button
                type="button"
                data-testid="notification-install-now-btn"
                onClick={() => applyUpdate()}
                style={{
                  flex: 1,
                  padding: "7px 12px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#10B981",
                  color: "#FFFFFF",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Install Now
              </button>
              <button
                type="button"
                data-testid="notification-later-btn"
                onClick={() => dismissNotification()}
                style={{
                  padding: "7px 12px",
                  borderRadius: "8px",
                  border: "1px solid rgba(255, 255, 255, 0.16)",
                  backgroundColor: "rgba(255, 255, 255, 0.06)",
                  color: "#E5E7EB",
                  fontSize: "12px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                Later
              </button>
            </div>
          </div>
        )}

        {/* Explicit Failure Reporting */}
        {isFailed && (
          <div
            data-testid="notification-failure-box"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              backgroundColor: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              borderRadius: "8px",
              padding: "10px",
            }}
          >
            <div
              data-testid="safe-running-message"
              style={{
                fontSize: "11px",
                fontWeight: 600,
                color: "#ECFDF5",
                backgroundColor: "rgba(16, 185, 129, 0.16)",
                border: "1px solid rgba(16, 185, 129, 0.35)",
                padding: "6px 8px",
                borderRadius: "6px",
              }}
            >
              DreamDental {currentVersion} is still running. The current installation was not modified.
            </div>

            <div style={{ fontSize: "11px", color: "#FCA5A5", lineHeight: 1.4 }}>
              <strong>{t("Reason:")}</strong> {errorDetails?.reason ? t(errorDetails.reason) : (error ? t(error) : t("Update operation failed."))}
            </div>

            {errorDetails?.expected && errorDetails?.received && (
              <div
                style={{
                  fontSize: "10px",
                  fontFamily: "monospace",
                  color: "#FECACA",
                  backgroundColor: "rgba(0, 0, 0, 0.25)",
                  padding: "6px",
                  borderRadius: "6px",
                }}
              >
                <div>Expected: {errorDetails.expected.slice(0, 16)}...</div>
                <div>Received: {errorDetails.received.slice(0, 16)}...</div>
              </div>
            )}
          </div>
        )}

        {/* Footer Controls: Pause/Resume, Retry, View Logs */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: "4px",
            borderTop: "1px solid rgba(255, 255, 255, 0.07)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {isDownloading && (
              <button
                type="button"
                onClick={() => (isPaused ? resumeDownload() : pauseDownload())}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "4px 8px",
                  borderRadius: "6px",
                  border: "1px solid rgba(255, 255, 255, 0.14)",
                  backgroundColor: "rgba(255, 255, 255, 0.05)",
                  color: "#E5E7EB",
                  fontSize: "11px",
                  fontWeight: 500,
                  cursor: "pointer",
                }}
              >
                {isPaused ? <Play size={11} /> : <Pause size={11} />}
                {isPaused ? "Resume" : "Pause"}
              </button>
            )}

            {isFailed && (
              <button
                type="button"
                data-testid="notification-retry-btn"
                onClick={() => retryUpdate()}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "5px 10px",
                  borderRadius: "6px",
                  border: "none",
                  backgroundColor: "#EF4444",
                  color: "#FFFFFF",
                  fontSize: "11px",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <RotateCcw size={12} />
                Retry
              </button>
            )}
          </div>

          <button
            type="button"
            data-testid="notification-toggle-logs-btn"
            onClick={toggleLogsExpanded}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 8px",
              borderRadius: "6px",
              border: "none",
              background: "transparent",
              color: "#9CA3AF",
              fontSize: "11px",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            <Terminal size={12} />
            {logsExpanded ? "Hide logs" : "View logs"}
            {logsExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>

        {/* Expandable Activity Logs Panel */}
        {logsExpanded && (
          <div
            data-testid="ota-activity-logs"
            style={{
              marginTop: "4px",
              maxHeight: "170px",
              overflowY: "auto",
              backgroundColor: "#0B0F19",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              borderRadius: "8px",
              padding: "8px 10px",
              fontFamily: "monospace",
              fontSize: "11px",
              lineHeight: 1.5,
              color: "#D1D5DB",
            }}
          >
            {logs.length === 0 ? (
              <div style={{ color: "#6B7280" }}>{t("No update log entries recorded yet.")}</div>
            ) : (
              logs.map((entry, idx) => (
                <div
                  key={`${entry.timestamp}-${idx}`}
                  style={{
                    color:
                      entry.level === "error"
                        ? "#FCA5A5"
                        : entry.level === "warn"
                        ? "#FCD34D"
                        : "#D1D5DB",
                    wordBreak: "break-word",
                  }}
                >
                  {entry.timestamp} — {entry.message}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <style>{`
        @keyframes otaSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </aside>
  );
}
