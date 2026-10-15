"use client";
import { useEffect } from "react";
import { CustomToothIcon } from "@/components/CustomToothIcon";
import { useLanguage } from "@/utils/useLanguage";

export default function HomePage() {
  const { t } = useLanguage();
  useEffect(() => {
    (async () => {
      try {
        const token = sessionStorage.getItem("dental_token");
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await fetch("/api/auth/me", { headers });
        if (res.ok) {
          const data = await res.json();
          if (data.token && !sessionStorage.getItem("dental_token")) {
            sessionStorage.setItem("dental_token", data.token);
          }
          if (data.user) {
            sessionStorage.setItem("dental_user", JSON.stringify(data.user));
          }
          window.location.href = "/dashboard";
        } else {
          window.location.href = "/login";
        }
      } catch (e) {
        window.location.href = "/login";
      }
    })();
  }, []);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        fontFamily: "Inter, sans-serif",
        backgroundColor: "var(--bg-app)",
      }}
    >
      <div style={{ textAlign: "center" }}>
        <div className="animate-spin" style={{ marginBottom: 16, display: "inline-block" }}>
          <img src="/dreamdental-symbol-sparkle.png" alt="Dream Dental" style={{ width: 44, height: 44, objectFit: "contain" }} />
        </div>
        <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>
          {t("Loading Dream Dental...")}
        </div>
      </div>
    </div>
  );
}
