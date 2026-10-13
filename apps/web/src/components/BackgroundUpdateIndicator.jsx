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

  if (state === "available") {
    return (
      <div
        data-testid="background-update-available"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 12px",
          borderRadius: "20px",
          backgroundColor: "rgba(13, 148, 136, 0.12)",
          border: "1px solid rgba(13, 148, 136, 0.30)",
          color: "#0d9488",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
        }}
        onClick={onOpenModal}
        title={isArabic ? "يتوفر تحديث جديد" : "Update Available"}
      >
        <Sparkles size={14} />
        <span>
          {isArabic
            ? `تحديث متاح${targetVersion ? ` v${targetVersion}` : ""}`
            : `Update Available${targetVersion ? ` v${targetVersion}` : ""}`}
        </span>
      </div>
    );
  }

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
            aria-label={isArabic ? "إيقاف مؤقت" : "Pause download"}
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
            aria-label={isArabic ? "استئناف" : "Resume download"}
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
        <span>{isArabic ? "جاري التحقق..." : "Verifying..."}</span>
      </div>
    );
  }

  if (state === "staged" || state === "preparing") {
    return (
      <div
        data-testid="background-update-staged"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "4px 12px",
          borderRadius: "20px",
          backgroundColor: "rgba(16, 185, 129, 0.12)",
          border: "1px solid rgba(16, 185, 129, 0.3)",
          color: "#047857",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
          direction: isRTL ? "rtl" : "ltr",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
        }}
        onClick={onOpenModal}
        title={isArabic ? "التحديث جاهز للتثبيت" : "Update ready to install"}
      >
        <Sparkles size={14} color="#047857" />
        <span>
          {isArabic
            ? `تثبيت v${targetVersion || ""} (جاهز)`
            : targetVersion
              ? `Install v${targetVersion} (Update Ready)`
              : "Update Ready"}
        </span>
      </div>
    );
  }

  if (state === "installing" || state === "restarting" || state === "health_checking") {
    return (
      <div
        data-testid="background-update-installing"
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
        <span>{isArabic ? "جاري الإغلاق للتحديث..." : "Closing for update..."}</span>
      </div>
    );
  }

  if (state === "download_failed" || state === "failed") {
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
        title={status.error || (isArabic ? "فشل التحديث. انقر للمحاولة مرة أخرى" : "Update failed. Click to retry")}
      >
        <AlertCircle size={14} />
        <span>{isArabic ? "فشل التحديث" : "Update Failed"}</span>
      </div>
    );
  }

  return null;
}
