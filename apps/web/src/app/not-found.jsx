"use client";
import React from "react";
import { Link, useNavigate } from "react-router";
import { useLanguage } from "@/utils/useLanguage";
import { FileQuestion, LayoutDashboard, ArrowLeft } from "lucide-react";
import { Card, Button } from "@/components/ui";

export default function NotFoundPage() {
  const { t, isRTL, fontFamily } = useLanguage();
  const navigate = useNavigate();

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "var(--bg-app)",
        padding: "24px",
        fontFamily,
        direction: isRTL ? "rtl" : "ltr",
      }}
    >
      <Card
        className="fade-in"
        style={{
          maxWidth: "480px",
          width: "100%",
          textAlign: "center",
          padding: "48px 32px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--border-color)",
          borderRadius: "var(--radius-xl)",
          backgroundColor: "var(--bg-card)",
        }}
      >
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: "50%",
            backgroundColor: "var(--primary-bg)",
            color: "var(--primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 20,
          }}
        >
          <FileQuestion size={36} strokeWidth={1.75} />
        </div>

        <div
          style={{
            fontSize: "56px",
            fontWeight: 800,
            lineHeight: 1,
            color: "var(--primary)",
            letterSpacing: "-0.04em",
            marginBottom: 12,
          }}
        >
          404
        </div>

        <h1
          style={{
            fontSize: "20px",
            fontWeight: 700,
            color: "var(--text-main)",
            margin: "0 0 8px 0",
            letterSpacing: "-0.01em",
          }}
        >
          {t("Page Not Found")}
        </h1>

        <p
          style={{
            fontSize: "14px",
            color: "var(--text-muted)",
            margin: "0 0 28px 0",
            lineHeight: 1.5,
            maxWidth: "360px",
          }}
        >
          {t("The page you are looking for does not exist or has been moved.")}
        </p>

        <div
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            justifyContent: "center",
            width: "100%",
          }}
        >
          <button
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/dashboard");
              }
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 18px",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border-color)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-main)",
              fontSize: "13px",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.2s",
            }}
          >
            <ArrowLeft size={16} style={{ transform: isRTL ? "rotate(180deg)" : "none" }} />
            <span>{t("Go Back")}</span>
          </button>

          <Link
            to="/dashboard"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 20px",
              borderRadius: "var(--radius-md)",
              backgroundColor: "var(--primary)",
              color: "#ffffff",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "none",
              boxShadow: "var(--shadow-sm)",
              transition: "all 0.2s",
            }}
          >
            <LayoutDashboard size={16} />
            <span>{t("Back to Dashboard")}</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}
