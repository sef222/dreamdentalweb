"use client";
import React from "react";
import {
  Download,
  Sparkles,
  Pause,
  Play,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { useLanguage } from "@/utils/useLanguage";

export default function BackgroundUpdateIndicator({
  status,
  onOpenModal,
  onPause,
  onResume,
}) {
  const { isRTL, language } = useLanguage();
  const isArabic = language === "ar";

  if (!status) return null;

  const state = status.state;
  const progress = status.progress || { percentage: 0, bytesDownloaded: 0, totalBytes: 0 };
  const staged = status.stagedUpdate;
  const available = status.availableUpdate;
  const targetVersion = staged?.version || available?.version;

  // Format bytes for display
  const formatSpeed = (bytes) => {
    if (!bytes || bytes <= 0) return "";
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1)} MB`;
  };

  if (state === "downloading") {
    return (
      <div
        data-testid="background-update-downloading"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 10px",
          borderRadius: "20px",
          backgroundColor: "rgba(13, 148, 136, 0.10)",
          border: "1px solid rgba(13, 148, 136, 0.25)",
          color: "#0d9488",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
        }}
        onClick={onOpenModal}
        title={isArabic ? "انقر لعرض تفاصيل التحديث" : "Click to view update details"}
      >
        <Download size={14} className="animate-bounce" />
        <span>
          {isArabic ? "تنزيل" : "Downloading"}{" "}
          {targetVersion ? `v${targetVersion}` : ""}: {progress.percentage}%
        </span>

        {onPause && (
          <button
            type="button"
            data-testid="pause-download-button"
            onClick={(e) => {
              e.stopPropagation();
              onPause();
            }}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: 2,
              display: "flex",
              alignItems: "center",
              color: "#0d9488",
            }}
            aria-label="Pause download"
            title={isArabic ? "إيقاف مؤقت" : "Pause download"}
          >
            <Pause size={12} />
          </button>
        )}
      </div>
    );
  }

  if (state === "download_paused") {
    return (
      <div
        data-testid="background-update-paused"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 10px",
          borderRadius: "20px",
          backgroundColor: "rgba(245, 158, 11, 0.10)",
          border: "1px solid rgba(245, 158, 11, 0.3)",
          color: "#b45309",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
        }}
        onClick={onOpenModal}
        title={isArabic ? "التنزيل متوقف مؤقتاً" : "Download paused"}
      >
        <Pause size={14} />
        <span>{isArabic ? "متوقف مؤقتاً" : "Download paused"}</span>

        {onResume && (
          <button
            type="button"
            data-testid="resume-download-button"
            onClick={(e) => {
              e.stopPropagation();
              onResume();
            }}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: 2,
              display: "flex",
              alignItems: "center",
              color: "#b45309",
            }}
            aria-label="Resume download"
            title={isArabic ? "استئناف" : "Resume download"}
          >
            <Play size={12} />
          </button>
        )}
      </div>
    );
  }

  if (state === "verifying") {
    return (
      <div
        data-testid="background-update-verifying"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 10px",
          borderRadius: "20px",
          backgroundColor: "rgba(13, 148, 136, 0.10)",
          border: "1px solid rgba(13, 148, 136, 0.25)",
          color: "#0d9488",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
        }}
        onClick={onOpenModal}
      >
        <RefreshCw size={13} className="animate-spin" />
        <span>{isArabic ? "جاري التحقق من التحديث..." : "Verifying update..."}</span>
      </div>
    );
  }

  if (state === "staged" || state === "waiting_for_install" || state === "preparing") {
    const isInstallOnRestart = staged?.installOnRestart || state === "waiting_for_install";

    return (
      <div
        data-testid="background-update-staged"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 12px",
          borderRadius: "20px",
          backgroundColor: isInstallOnRestart
            ? "rgba(59, 130, 246, 0.10)"
            : "rgba(16, 185, 129, 0.12)",
          border: isInstallOnRestart
            ? "1px solid rgba(59, 130, 246, 0.3)"
            : "1px solid rgba(16, 185, 129, 0.3)",
          color: isInstallOnRestart ? "#1d4ed8" : "#047857",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        }}
        onClick={onOpenModal}
        title={
          isInstallOnRestart
            ? isArabic
              ? "سيتم تثبيت التحديث عند إعادة التشغيل القادمة"
              : "Update will install on next restart"
            : isArabic
              ? "التحديث جاهز للتثبيت"
              : "Update ready to install"
        }
      >
        {isInstallOnRestart ? (
          <CheckCircle2 size={14} color="#1d4ed8" />
        ) : (
          <Sparkles size={14} color="#047857" />
        )}
        <span>
          {isInstallOnRestart
            ? isArabic
              ? `تحديث v${targetVersion || ""} عند إعادة التشغيل`
              : `Update v${targetVersion || ""} on restart`
            : isArabic
              ? `تحديث v${targetVersion || ""} جاهز`
              : `Update v${targetVersion || ""} ready`}
        </span>
      </div>
    );
  }

  if (state === "download_failed") {
    return (
      <div
        data-testid="background-update-failed"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 10px",
          borderRadius: "20px",
          backgroundColor: "rgba(220, 38, 38, 0.10)",
          border: "1px solid rgba(220, 38, 38, 0.25)",
          color: "#dc2626",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
        }}
        onClick={onOpenModal}
        title={isArabic ? "فشل التنزيل. انقر للمحاولة مرة أخرى" : "Download failed. Click to retry"}
      >
        <AlertCircle size={14} />
        <span>{isArabic ? "فشل التنزيل" : "Download failed"}</span>
      </div>
    );
  }

  return null;
}
