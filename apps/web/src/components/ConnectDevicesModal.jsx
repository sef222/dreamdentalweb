import { RefreshCw } from "lucide-react";
"use client";
import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useLanguage } from "../utils/useLanguage";

export default function ConnectDevicesModal({ isOpen, onClose }) {
  const { t } = useLanguage();
  const [networkInfo, setNetworkInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      return;
    }
    
    setLoading(true);
    fetch("/api/system/network-info")
      .then((res) => res.json())
      .then((data) => {
        setNetworkInfo(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch network info", err);
        setLoading(false);
      });
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = () => {
    if (networkInfo?.lanUrl) {
      navigator.clipboard.writeText(networkInfo.lanUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0, 0, 0, 0.4)",
          backdropFilter: "blur(4px)",
          zIndex: 9998,
        }}
        onClick={onClose}
      />
      
      {/* Modal */}
      <div 
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          backgroundColor: "var(--bg-card)",
          borderRadius: "16px",
          width: "90%",
          maxWidth: "480px",
          zIndex: 9999,
          boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
          border: "1px solid var(--border-color)",
          overflow: "hidden"
        }}
      >
        <div style={{ padding: "24px 24px 16px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700, color: "var(--text-main)" }}>{t("Connect Devices")}</h2>
            <p style={{ margin: "4px 0 0", fontSize: "14px", color: "var(--text-secondary)" }}>{t("Access Dream Dental on your phone or tablet")}</p>
          </div>
          <button 
            onClick={onClose}
            aria-label={t("Close modal")}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: "4px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "4px"
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div style={{ padding: "24px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "40px 0" }}>
              <div className="animate-spin" style={{ fontSize: 32, display: "inline-block" }}><RefreshCw className="h-5 w-5 inline-block" /></div>
              <div style={{ marginTop: 16, color: "var(--text-muted)" }}>{t("Detecting local network...")}</div>
            </div>
          ) : networkInfo ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
              
              {/* QR Code Section */}
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", background: "#FFFFFF", padding: "24px", borderRadius: "12px", border: "1px solid #E2E8F0" }}>
                <QRCodeSVG 
                  value={networkInfo.lanUrl} 
                  size={200}
                  level={"M"}
                  includeMargin={false}
                />
                <div style={{ marginTop: "16px", color: "#64748B", fontSize: "13px", textAlign: "center" }}>
                  {t("Scan with your device's camera")}
                </div>
              </div>

              {/* Mobile & Tablets */}
              <div>
                <h3 style={{ margin: "0 0 8px 0", fontSize: "15px", fontWeight: 600, color: "var(--text-main)" }}>{t("Mobile & Tablets (Recommended)")}</h3>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <code style={{ flex: 1, padding: "10px 12px", background: "var(--bg-surface)", borderRadius: "8px", fontSize: "14px", color: "var(--text-main)", border: "1px solid var(--border-color)", overflowX: "auto", whiteSpace: "nowrap" }}>
                    {networkInfo.lanUrl}
                  </code>
                  <button 
                    onClick={handleCopy}
                    style={{
                      padding: "10px 16px",
                      background: copied ? "var(--primary)" : "var(--primary)",
                      opacity: copied ? 0.8 : 1,
                      color: "#FFFFFF",
                      border: "none",
                      borderRadius: "8px",
                      fontSize: "14px",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.2s",
                      whiteSpace: "nowrap"
                    }}
                  >
                    {copied ? t("Copied!") : t("Copy Link")}
                  </button>
                </div>
              </div>

              {/* Secondary Computers */}
              <div>
                <h3 style={{ margin: "0 0 8px 0", fontSize: "15px", fontWeight: 600, color: "var(--text-main)" }}>{t("Secondary Computers (PC / Mac)")}</h3>
                <p style={{ margin: 0, fontSize: "14px", color: "var(--text-secondary)", lineHeight: "1.5" }}>
                  {t("For browsers that support mDNS (like Safari or Edge), you can also connect easily using:")} <br/>
                  <code style={{ display: "inline-block", marginTop: "8px", padding: "6px 10px", background: "var(--bg-surface)", borderRadius: "6px", color: "var(--text-main)", border: "1px solid var(--border-color)", fontSize: "13px" }}>
                    {networkInfo.mdnsUrl}
                  </code>
                </p>
              </div>
              
            </div>
          ) : (
            <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "20px 0" }}>
              {t("Could not retrieve network information.")}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
