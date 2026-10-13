"use client";
import React, { useEffect, useState } from "react";
import {
  Download,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  X,
  XCircle,
  ShieldCheck,
  Clock,
  RefreshCw,
  ArrowUpCircle,
  Pause,
  Play,
} from "lucide-react";
import { useLanguage } from "@/utils/useLanguage";

export default function UpdateModal({
  status,
  isOpen,
  onClose,
  onUpdate,
  onDownloadBackground,
  onApply,
  onRetry,
  onSkip,
  onCancel,
  onPause,
  onResume,
}) {
  const { isRTL, language, t } = useLanguage();
  const isArabic = language === "ar";
  const [dismissed, setDismissed] = useState(false);
  const [confirmingRestart, setConfirmingRestart] = useState(false);

  const manifest = status?.stagedUpdate || status?.availableUpdate;
  const isMandatory = manifest?.mandatory === true;
  const state = status?.state || "idle";

  useEffect(() => {
    if (isOpen) {
      setDismissed(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (state === "available") {
      setDismissed(false);
      setConfirmingRestart(false);
    } else if (state === "staged" && status?.mode === "immediate") {
      setDismissed(false);
      setConfirmingRestart(true);
    }
  }, [state, status?.mode]);

  if (!isOpen || dismissed || !manifest) return null;
  if (state === "skipped" && !isMandatory) return null;
  if (state === "idle" && !status?.error) return null;

  const formatSize = (bytes) => {
    if (!bytes || bytes <= 0) return "Unknown size";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  const handleSkip = () => {
    if (isMandatory) return;
    setDismissed(true);
    if (onSkip) onSkip(manifest.version);
  };

  const handleClose = () => {
    setDismissed(true);
    setConfirmingRestart(false);
    if (onClose) onClose();
  };

  const handleConfirmApply = () => {
    setConfirmingRestart(false);
    if (onApply) {
      onApply();
    } else if (onUpdate) {
      onUpdate();
    }
  };

  const notes = manifest.releaseNotes || {};
  const hasNotes =
    (notes.new && notes.new.length > 0) ||
    (notes.improved && notes.improved.length > 0) ||
    (notes.fixed && notes.fixed.length > 0) ||
    (notes.security && notes.security.length > 0);

  const isStaged = state === "staged" || state === "preparing";

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(24, 37, 43, 0.75)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        zIndex: 99998,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        direction: isRTL ? "rtl" : "ltr",
        padding: "16px",
      }}
      onClick={() => {
        if (!confirmingRestart) handleClose();
      }}
    >
      <div
        className="slide-up"
        style={{
          backgroundColor: "var(--bg-card, #ffffff)",
          borderRadius: "16px",
          padding: "28px",
          width: "100%",
          maxWidth: "520px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid var(--border-color, #e2e8f0)",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Restart Safety Confirmation View */}
        {confirmingRestart ? (
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: "10px",
                  backgroundColor: "rgba(245, 158, 11, 0.12)",
                  color: "#d97706",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <AlertTriangle size={24} />
              </div>
              <div>
                <h2
                  style={{
                    margin: 0,
                    fontSize: 18,
                    fontWeight: 700,
                    color: "var(--text-main, #0f172a)",
                  }}
                >
                  {isArabic ? "تأكيد التثبيت" : "Confirm Update Installation"}
                </h2>
                <p style={{ margin: "4px 0 0 0", fontSize: 13, color: "var(--text-secondary, #64748b)" }}>
                  {isArabic ? "يرجى حفظ العمل المفتوح قبل المتابعة" : "Please save open work before proceeding"}
                </p>
              </div>
            </div>

            <div
              style={{
                padding: "14px 16px",
                backgroundColor: "var(--bg-surface, #f8fafc)",
                borderRadius: "10px",
                border: "1px solid var(--border-color, #e2e8f0)",
                fontSize: 13,
                color: "var(--text-main, #1e293b)",
                lineHeight: 1.5,
                marginBottom: 24,
              }}
            >
              {isArabic
                ? "سيتم إغلاق DreamDental وتشغيل المثبت المستقل لتثبيت التحديث ثم إعادة فتح البرنامج تلقائياً."
                : "DreamDental will close and launch the standalone Updater to install the update and reopen automatically."}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12 }}>
              <button
                type="button"
                onClick={() => setConfirmingRestart(false)}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-color, #e2e8f0)",
                  backgroundColor: "transparent",
                  color: "var(--text-secondary, #64748b)",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {isArabic ? "إلغاء" : "Cancel"}
              </button>

              <button
                type="button"
                onClick={handleConfirmApply}
                style={{
                  padding: "10px 22px",
                  borderRadius: "8px",
                  border: "none",
                  backgroundColor: "#0d9488",
                  color: "#ffffff",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  boxShadow: "0 2px 4px rgba(13, 148, 136, 0.2)",
                }}
              >
                <RefreshCw size={16} />
                <span>{isArabic ? "تثبيت الآن" : "Install Now"}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "12px",
                    backgroundColor: "rgba(13, 148, 136, 0.12)",
                    color: "#0d9488",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <ArrowUpCircle size={26} />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h2
                      style={{
                        margin: 0,
                        fontSize: 20,
                        fontWeight: 700,
                        color: "var(--text-main, #0f172a)",
                        fontFamily: "Outfit, Inter, sans-serif",
                      }}
                    >
                      DreamDental {manifest.version}
                    </h2>
                    {isMandatory && (
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: "9999px",
                          fontSize: 11,
                          fontWeight: 700,
                          backgroundColor: "rgba(220, 38, 38, 0.12)",
                          color: "#dc2626",
                          border: "1px solid rgba(220, 38, 38, 0.2)",
                        }}
                      >
                        {isArabic ? "إلزامي" : "Mandatory"}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: "4px 0 0 0", fontSize: 13, color: "var(--text-secondary, #64748b)" }}>
                    {isStaged
                      ? isArabic
                        ? "التحديث تم تنزيله والتحقق منه في الخلفية وهو جاهز للتثبيت"
                        : "Update was downloaded and verified in background and is ready to install"
                      : isArabic
                        ? "يتوفر إصدار جديد للتحديث"
                        : "A new version is available for installation"}
                  </p>
                </div>
              </div>

              <button
                onClick={handleClose}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--text-secondary, #64748b)",
                  padding: 4,
                  borderRadius: "6px",
                }}
                aria-label={t("Close")}
              >
                <X size={20} />
              </button>
            </div>

            {/* Version metadata badge bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 14px",
                backgroundColor: "var(--bg-surface, #f8fafc)",
                borderRadius: "10px",
                border: "1px solid var(--border-color, #e2e8f0)",
                fontSize: 12,
                color: "var(--text-secondary, #64748b)",
                marginBottom: 20,
                flexWrap: "wrap",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontWeight: 500 }}>{isArabic ? "الإصدار الحالي:" : "Current:"}</span>
                <span style={{ fontWeight: 600, color: "var(--text-main, #0f172a)" }}>{status.currentVersion}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Clock size={13} />
                <span>{manifest.releaseDate}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Download size={13} />
                <span>{formatSize(manifest.size)}</span>
              </div>
            </div>

            {/* Changelog Content */}
            {hasNotes && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
                  <Sparkles size={16} color="#0d9488" />
                  <h3
                    style={{
                      margin: 0,
                      fontSize: 14,
                      fontWeight: 600,
                      color: "var(--text-main, #0f172a)",
                    }}
                  >
                    {isArabic ? "ما الجديد في هذا الإصدار" : "What is new in this release"}
                  </h3>
                </div>

                <div
                  style={{
                    backgroundColor: "var(--bg-surface, #f8fafc)",
                    borderRadius: "10px",
                    border: "1px solid var(--border-color, #e2e8f0)",
                    padding: "14px",
                    fontSize: 13,
                    maxHeight: "180px",
                    overflowY: "auto",
                    display: "flex",
                    flexDirection: "column",
                    gap: 12,
                  }}
                >
                  {notes.new && notes.new.length > 0 && (
                    <div>
                      <span style={{ fontWeight: 600, color: "#0d9488", fontSize: 12 }}>
                        {isArabic ? "جديد:" : "New:"}
                      </span>
                      <ul style={{ margin: "4px 0 0 0", paddingInlineStart: 18 }}>
                        {notes.new.map((item, idx) => (
                          <li key={idx} style={{ color: "var(--text-main, #334155)", margin: "2px 0" }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {notes.improved && notes.improved.length > 0 && (
                    <div>
                      <span style={{ fontWeight: 600, color: "#2563eb", fontSize: 12 }}>
                        {isArabic ? "تحسينات:" : "Improved:"}
                      </span>
                      <ul style={{ margin: "4px 0 0 0", paddingInlineStart: 18 }}>
                        {notes.improved.map((item, idx) => (
                          <li key={idx} style={{ color: "var(--text-main, #334155)", margin: "2px 0" }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {notes.fixed && notes.fixed.length > 0 && (
                    <div>
                      <span style={{ fontWeight: 600, color: "#d97706", fontSize: 12 }}>
                        {isArabic ? "إصلاحات:" : "Fixed:"}
                      </span>
                      <ul style={{ margin: "4px 0 0 0", paddingInlineStart: 18 }}>
                        {notes.fixed.map((item, idx) => (
                          <li key={idx} style={{ color: "var(--text-main, #334155)", margin: "2px 0" }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {notes.security && notes.security.length > 0 && (
                    <div>
                      <span style={{ fontWeight: 600, color: "#dc2626", fontSize: 12 }}>
                        {isArabic ? "أمان:" : "Security:"}
                      </span>
                      <ul style={{ margin: "4px 0 0 0", paddingInlineStart: 18 }}>
                        {notes.security.map((item, idx) => (
                          <li key={idx} style={{ color: "var(--text-main, #334155)", margin: "2px 0" }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* State: Downloading Progress Bar */}
            {state === "downloading" && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                  <span style={{ color: "var(--text-main, #0f172a)", fontWeight: 500 }}>
                    {isArabic ? "جاري تنزيل التحديث في الخلفية..." : "Downloading update in background..."}
                  </span>
                  <span style={{ fontWeight: 600, color: "#0d9488" }}>{status.progress.percentage}%</span>
                </div>
                <div
                  style={{
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: "var(--bg-surface, #e2e8f0)",
                    overflow: "hidden",
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${status.progress.percentage}%`,
                      backgroundColor: "#0d9488",
                      transition: "width 0.2s ease-in-out",
                    }}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--text-secondary, #64748b)", marginTop: 6 }}>
                  <span>{formatSize(status.progress.bytesDownloaded)}</span>
                  <span>{formatSize(status.progress.totalBytes)}</span>
                </div>
              </div>
            )}

            {/* State: Download Paused */}
            {state === "download_paused" && (
              <div
                style={{
                  padding: "12px 16px",
                  backgroundColor: "rgba(245, 158, 11, 0.08)",
                  borderRadius: "8px",
                  border: "1px solid rgba(245, 158, 11, 0.25)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: "#b45309",
                  marginBottom: 20,
                }}
              >
                <Pause size={18} />
                <span>{isArabic ? "التنزيل متوقف مؤقتاً." : "Download is paused."}</span>
              </div>
            )}

            {/* State: Verifying */}
            {state === "verifying" && (
              <div
                style={{
                  padding: "12px 16px",
                  backgroundColor: "rgba(13, 148, 136, 0.08)",
                  borderRadius: "8px",
                  border: "1px solid rgba(13, 148, 136, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: "#0f766e",
                  marginBottom: 20,
                }}
              >
                <ShieldCheck size={18} className="animate-spin" />
                <span>{isArabic ? "جاري التحقق من سلامة الحزمة وتشفير SHA-256..." : "Verifying package integrity and SHA-256 hash..."}</span>
              </div>
            )}

            {/* State: Staged / Preparing */}
            {isStaged && (
              <div
                style={{
                  padding: "12px 16px",
                  backgroundColor: "rgba(16, 185, 129, 0.08)",
                  borderRadius: "8px",
                  border: "1px solid rgba(16, 185, 129, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: "#047857",
                  marginBottom: 20,
                }}
              >
                <CheckCircle2 size={18} />
                <span>
                  {isArabic
                    ? "تم تنزيل الحزمة والتحقق من تشفير SHA-256. التحديث جاهز للتثبيت."
                    : "Package verified and staged. Click Install Now to launch the Updater and complete installation."}
                </span>
              </div>
            )}

            {/* State: Restarting / Installing */}
            {(state === "restarting" || state === "installing") && (
              <div
                style={{
                  padding: "12px 16px",
                  backgroundColor: "rgba(13, 148, 136, 0.08)",
                  borderRadius: "8px",
                  border: "1px solid rgba(13, 148, 136, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: "#0f766e",
                  marginBottom: 20,
                }}
              >
                <RefreshCw size={18} className="animate-spin" />
                <span>{isArabic ? "جار إغلاق البرنامج وتشغيل المثبت..." : "Closing DreamDental and launching Updater..."}</span>
              </div>
            )}

            {/* State: Error / Failed */}
            {status?.error && (
              <div
                style={{
                  padding: "12px 16px",
                  backgroundColor: "rgba(220, 38, 38, 0.08)",
                  borderRadius: "8px",
                  border: "1px solid rgba(220, 38, 38, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  color: "#dc2626",
                  marginBottom: 20,
                }}
              >
                <AlertTriangle size={18} />
                <span>{status.error}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginTop: 8,
                flexWrap: "wrap",
              }}
            >
              {state === "restarting" || state === "installing" ? (
                <div style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>
                  {isArabic ? "يرجى الانتظار..." : "Please wait..."}
                </div>
              ) : state === "downloading" ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, width: "100%" }}>
                  {onPause && (
                    <button
                      type="button"
                      onClick={onPause}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color, #e2e8f0)",
                        backgroundColor: "transparent",
                        color: "var(--text-secondary, #64748b)",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Pause size={14} />
                      <span>{isArabic ? "إيقاف مؤقت" : "Pause"}</span>
                    </button>
                  )}
                  {onCancel && (
                    <button
                      type="button"
                      onClick={onCancel}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color, #e2e8f0)",
                        backgroundColor: "transparent",
                        color: "var(--text-secondary, #64748b)",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {isArabic ? "إلغاء التنزيل" : "Cancel"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClose}
                    style={{
                      padding: "10px 18px",
                      borderRadius: "8px",
                      border: "none",
                      backgroundColor: "#0d9488",
                      color: "#ffffff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {isArabic ? "المتابعة في الخلفية" : "Continue in background"}
                  </button>
                </div>
              ) : state === "download_paused" ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, width: "100%" }}>
                  {onCancel && (
                    <button
                      type="button"
                      onClick={onCancel}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "8px",
                        border: "1px solid var(--border-color, #e2e8f0)",
                        backgroundColor: "transparent",
                        color: "var(--text-secondary, #64748b)",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {isArabic ? "إلغاء التنزيل" : "Cancel"}
                    </button>
                  )}
                  {onResume && (
                    <button
                      type="button"
                      onClick={onResume}
                      style={{
                        padding: "10px 18px",
                        borderRadius: "8px",
                        border: "none",
                        backgroundColor: "#0d9488",
                        color: "#ffffff",
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Play size={14} />
                      <span>{isArabic ? "استئناف التنزيل" : "Resume download"}</span>
                    </button>
                  )}
                </div>
              ) : isStaged ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, width: "100%" }}>
                  <button
                    type="button"
                    onClick={handleClose}
                    style={{
                      padding: "10px 16px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color, #e2e8f0)",
                      backgroundColor: "transparent",
                      color: "var(--text-secondary, #64748b)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    <span>{isArabic ? "لاحقاً" : "Later"}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="modal-restart-install-btn"
                    onClick={() => setConfirmingRestart(true)}
                    style={{
                      padding: "10px 22px",
                      borderRadius: "8px",
                      border: "none",
                      backgroundColor: "#0d9488",
                      color: "#ffffff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      boxShadow: "0 2px 4px rgba(13, 148, 136, 0.2)",
                    }}
                  >
                    <RefreshCw size={16} />
                    <span>{isArabic ? "التثبيت الآن" : "Install Now"}</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Tertiary / Quiet Action: Skip this version */}
                  <div>
                    {!isMandatory && (
                      <button
                        type="button"
                        data-testid="modal-skip-btn"
                        onClick={handleSkip}
                        style={{
                          padding: "8px 12px",
                          borderRadius: "8px",
                          border: "none",
                          backgroundColor: "transparent",
                          color: "var(--text-secondary, #64748b)",
                          fontSize: 13,
                          fontWeight: 500,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <XCircle size={15} />
                        <span>{isArabic ? "تخطي هذا الإصدار" : "Skip this version"}</span>
                      </button>
                    )}
                  </div>

                  {/* Primary Action: Download in background (or Retry on error) */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    {status?.error && onRetry ? (
                      <button
                        type="button"
                        data-testid="modal-retry-btn"
                        onClick={onRetry}
                        style={{
                          padding: "10px 22px",
                          borderRadius: "8px",
                          border: "none",
                          backgroundColor: "#dc2626",
                          color: "#ffffff",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <RefreshCw size={16} />
                        <span>{isArabic ? "إعادة المحاولة" : "Retry"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="modal-download-background-btn"
                        onClick={onDownloadBackground || onUpdate}
                        disabled={state === "verifying"}
                        style={{
                          padding: "10px 22px",
                          borderRadius: "8px",
                          border: "none",
                          backgroundColor: "#0d9488",
                          color: "#ffffff",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: state === "verifying" ? "not-allowed" : "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          opacity: state === "verifying" ? 0.7 : 1,
                          boxShadow: "0 2px 6px rgba(13, 148, 136, 0.28)",
                        }}
                      >
                        <Download size={15} />
                        <span>{isArabic ? "التنزيل في الخلفية" : "Download in background"}</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
