"use client";
import { useState } from "react";
import { useLanguage } from "@/utils/useLanguage";

export default function LicenseActivationModal({ isLicensed, onActivated }) {
  const { t } = useLanguage();
  const [code, setCode] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (isLicensed) return null;

  const handleActivate = async (e) => {
    e.preventDefault();
    if (!code) {
      setError(t("Please enter a license key."));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, clinic_name: clinicName })
      });
      
      const data = await res.json();
      
      if (!data.success) {
        setError(data.error || t("Activation failed."));
      } else {
        onActivated();
      }
    } catch (err) {
      setError(t("Network error. Please ensure you are online."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      style={{
        position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: "var(--bg-app)",
        zIndex: 100000,
        display: "flex", alignItems: "center", justifyContent: "center",
        pointerEvents: "auto",
      }}
    >
      <div 
        className="fade-in"
        style={{
          backgroundColor: "var(--bg-card)",
          borderRadius: "16px",
          padding: "40px",
          width: "90%",
          maxWidth: "480px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.15)",
          border: "1px solid var(--border-color)",
        }}
      >
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ marginBottom: 16 }}>
            <img
              src="/dreamdental-symbol-sparkle.png"
              alt="Dream Dental"
              style={{ width: 44, height: 44, objectFit: "contain", margin: "0 auto", display: "block" }}
            />
          </div>
          <h1 style={{ margin: "0 0 8px 0", fontSize: 24, fontWeight: 700, color: "var(--text-main)", fontFamily: "'Outfit', 'Inter', sans-serif", letterSpacing: "-0.02em" }}>
            {t("Activate Dream Dental")}
          </h1>
          <p style={{ margin: 0, fontSize: 15, color: "var(--text-secondary)", lineHeight: 1.5 }}>
            {t("Please enter your license key to activate this installation.")}
          </p>
        </div>

        <form onSubmit={handleActivate}>
          {error && (
            <div style={{ padding: "12px 16px", backgroundColor: "var(--danger-bg)", color: "var(--danger)", border: "1px solid rgba(220, 38, 38, 0.2)", borderRadius: 8, marginBottom: 20, fontSize: 14, fontWeight: 500 }}>
              {error}
            </div>
          )}

          <div style={{ marginBottom: 20 }}>
            <label style={{ display: "block", marginBottom: 8, fontSize: 14, fontWeight: 600, color: "var(--text-main)" }}>
              {t("License Key")}
            </label>
            <input 
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. DD-XXXX-XXXX-XXXX"
              style={{
                width: "100%", padding: "12px 16px",
                borderRadius: "8px", border: "1px solid var(--input-border)",
                backgroundColor: "var(--bg-surface)", color: "var(--text-main)",
                fontSize: 15, outline: "none", fontFamily: "monospace"
              }}
            />
          </div>

          <div style={{ marginBottom: 32 }}>
            <label style={{ display: "block", marginBottom: 8, fontSize: 14, fontWeight: 600, color: "var(--text-main)" }}>
              {t("Clinic Name (Optional)")}
            </label>
            <input 
              type="text"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              placeholder="e.g. Dr. Smith Dental Clinic"
              style={{
                width: "100%", padding: "12px 16px",
                borderRadius: "8px", border: "1px solid var(--input-border)",
                backgroundColor: "var(--bg-surface)", color: "var(--text-main)",
                fontSize: 15, outline: "none"
              }}
            />
          </div>

          <button 
            type="submit"
            disabled={loading}
            style={{
              width: "100%", padding: "14px",
              backgroundColor: "var(--primary)", color: "#FFFFFF",
              border: "none", borderRadius: "8px",
              fontSize: 16, fontWeight: 600, cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.7 : 1,
              transition: "opacity 0.2s"
            }}
          >
            {loading ? t("Activating...") : t("Activate License")}
          </button>
        </form>
      </div>
    </div>
  );
}
