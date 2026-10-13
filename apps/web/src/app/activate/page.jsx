"use client";
import { useState, useEffect } from "react";
import { CheckCircle2, Lock } from "lucide-react";

export default function ActivatePage() {
  const [status, setStatus] = useState("checking"); // checking | activate | activating | success | error
  const [code, setCode] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [message, setMessage] = useState("");
  const [dots, setDots] = useState("");

  // Animate dots while checking
  useEffect(() => {
    if (status !== "checking") return;
    const i = setInterval(() => setDots((d) => (d.length >= 3 ? "" : d + ".")), 500);
    return () => clearInterval(i);
  }, [status]);

  // On mount, check if license is already valid
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/license/check");
        const d = await res.json();
        if (d.valid) {
          setStatus("success");
          setMessage(`Welcome back${d.clinic_name ? ", " + d.clinic_name : ""}!`);
          setTimeout(() => {
            window.location.href = "/";
          }, 1500);
        } else {
          setStatus("activate");
        }
      } catch {
        setStatus("activate");
      }
    })();
  }, []);

  const handleActivate = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setStatus("activating");
    setMessage("");
    try {
      const res = await fetch("/api/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim(), clinic_name: clinicName.trim() || null }),
      });
      const d = await res.json();
      if (d.success) {
        const checkRes = await fetch("/api/license/check");
        const checkData = await checkRes.json();
        if (checkData.valid) {
          setStatus("success");
          setMessage("License activated! Loading Dream Dental…");
          setTimeout(() => { window.location.href = "/"; }, 2000);
        } else {
          setStatus("error");
          setMessage("Activated but cookie failed. Please reload.");
        }
      } else {
        setStatus("error");
        setMessage(d.error || "Activation failed.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  };

  const formatCode = (val) => {
    const raw = val.toUpperCase().replace(/[^A-Z0-9]/g, "");
    let parts = [];
    if (raw.startsWith("DREAM")) {
      parts.push("DREAM");
      const rest = raw.slice(5);
      for (let i = 0; i < rest.length && parts.length < 4; i += 4) {
        parts.push(rest.slice(i, i + 4));
      }
    } else {
      for (let i = 0; i < raw.length && parts.length < 4; i += 4) {
        parts.push(raw.slice(i, i + 4));
      }
    }
    return parts.join("-");
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(135deg, #0F171A 0%, #18252B 55%, #214F4B 100%)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      padding: 24,
    }}>
      <div style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
        <div style={{
          position: "absolute", width: 600, height: 600, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(47,111,106,0.22) 0%, transparent 70%)",
          top: "-200px", left: "-200px", animation: "pulse 4s ease-in-out infinite",
        }} />
        <div style={{
          position: "absolute", width: 500, height: 500, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(217,121,91,0.18) 0%, transparent 70%)",
          bottom: "-150px", right: "-150px", animation: "pulse 5s ease-in-out infinite 1s",
        }} />
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
        @keyframes pulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.1);opacity:0.7} }
        @keyframes fadeIn { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        .act-input:focus { outline:none; border-color:#2F6F6A !important; box-shadow:0 0 0 3px rgba(47,111,106,0.25) !important; }
        .act-btn:hover:not(:disabled) { transform:translateY(-1px); box-shadow:0 8px 32px rgba(47,111,106,0.4) !important; }
        .act-btn:active:not(:disabled) { transform:translateY(0); }
        .act-btn:disabled { opacity:0.6; cursor:not-allowed; }
      `}</style>

      <div style={{
        width: "100%",
        maxWidth: 480,
        animation: "fadeIn 0.6s ease forwards",
      }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <img
            src="/dreamdental-wordmark-dark.svg"
            alt="Dream Dental"
            style={{ height: 42, width: "auto", margin: "0 auto 10px", display: "block" }}
          />
          <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 14, margin: 0 }}>
            Practice Management System
          </p>
        </div>

        <div style={{
          background: "rgba(255,255,255,0.05)",
          backdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 20,
          padding: "36px 40px",
          boxShadow: "0 32px 80px rgba(0,0,0,0.4)",
        }}>
          {status === "checking" && (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <div style={{
                width: 40, height: 40, border: "3px solid rgba(47,111,106,0.3)",
                borderTop: "3px solid #2F6F6A", borderRadius: "50%",
                margin: "0 auto 20px", animation: "spin 0.8s linear infinite",
              }} />
              <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 15 }}>
                Verifying license{dots}
              </p>
            </div>
          )}

          {status === "success" && (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <div style={{ fontSize: 56, marginBottom: 16 }}>
                <CheckCircle2 className="h-12 w-12 inline-block" style={{ color: "#10B981" }} />
              </div>
              <h2 style={{ color: "#fff", fontSize: 20, fontWeight: 700, margin: "0 0 8px" }}>
                License Verified
              </h2>
              <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 14 }}>{message}</p>
            </div>
          )}

          {status === "error" && (
            <div>
              <div style={{
                background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)",
                borderRadius: 10, padding: "12px 16px", marginBottom: 20,
                color: "#fca5a5", fontSize: 14, textAlign: "center",
              }}>
                {message}
              </div>
              <form onSubmit={handleActivate}>
                {renderForm()}
              </form>
            </div>
          )}

          {status === "activate" && (
            <form onSubmit={handleActivate}>
              {renderForm()}
            </form>
          )}

          {status === "activating" && (
            <div style={{ textAlign: "center", padding: "30px 0" }}>
              <div style={{
                width: 48, height: 48, border: "3px solid rgba(47,111,106,0.3)",
                borderTop: "3px solid #2F6F6A", borderRadius: "50%",
                margin: "0 auto 20px", animation: "spin 0.8s linear infinite",
              }} />
              <h3 style={{ color: "#fff", fontSize: 18, fontWeight: 700, margin: "0 0 8px" }}>
                Activating Dream Dental…
              </h3>
              <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, margin: 0 }}>
                Binding license to this machine
              </p>
            </div>
          )}
        </div>

        <p style={{ textAlign: "center", color: "rgba(255,255,255,0.25)", fontSize: 12, marginTop: 24 }}>
          © 2026 Dream Dental. All rights reserved.
        </p>
      </div>
    </div>
  );

  function renderForm() {
    return (
      <>
        <div style={{ marginBottom: 8 }}>
          <h2 style={{ color: "#fff", fontSize: 20, fontWeight: 700, margin: "0 0 6px" }}>
            Activate Your License
          </h2>
          <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 13, margin: 0 }}>
            Enter the license code provided with your purchase.
          </p>
        </div>

        <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "20px 0" }} />

        <div style={{ marginBottom: 16 }}>
          <label style={{
            display: "block", fontSize: 12, fontWeight: 600,
            color: "rgba(255,255,255,0.6)", marginBottom: 6,
            textTransform: "uppercase", letterSpacing: "0.06em",
          }}>
            Clinic Name <span style={{ color: "rgba(255,255,255,0.3)", fontWeight: 400, textTransform:"none" }}>(optional)</span>
          </label>
          <input
            className="act-input"
            type="text"
            placeholder="Dr. Smith Dental Clinic"
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
            style={{
              width: "100%", boxSizing: "border-box",
              background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 10, padding: "12px 14px", color: "#fff",
              fontSize: 14, transition: "all 0.2s",
            }}
          />
        </div>

        <div style={{ marginBottom: 24 }}>
          <label style={{
            display: "block", fontSize: 12, fontWeight: 600,
            color: "rgba(255,255,255,0.6)", marginBottom: 6,
            textTransform: "uppercase", letterSpacing: "0.06em",
          }}>
            License Code *
          </label>
          <input
            className="act-input"
            type="text"
            placeholder="DREAM-XXXX-XXXX-XXXX"
            value={code}
            onChange={(e) => setCode(formatCode(e.target.value))}
            maxLength={20}
            required
            autoComplete="off"
            spellCheck={false}
            style={{
              width: "100%", boxSizing: "border-box",
              background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: 10, padding: "14px 16px", color: "#fff",
              fontSize: 18, letterSpacing: "0.1em", fontFamily: "monospace",
              fontWeight: 600, transition: "all 0.2s", textAlign: "center", direction: "ltr",
            }}
          />
          <p style={{ color: "rgba(255,255,255,0.3)", fontSize: 11, margin: "6px 0 0", textAlign: "center" }}>
            Format: DREAM-XXXX-XXXX-XXXX
          </p>
        </div>

        <button
          type="submit"
          className="act-btn"
          disabled={status === "activating" || code.length < 19}
          style={{
            width: "100%", padding: "14px",
            background: "linear-gradient(135deg, #2F6F6A, #214F4B)",
            border: "none", borderRadius: 10, color: "#fff",
            fontSize: 15, fontWeight: 700, cursor: "pointer",
            transition: "all 0.2s",
            boxShadow: "0 4px 16px rgba(47,111,106,0.35)",
          }}
        >
          Activate Dream Dental
        </button>

        <div style={{
          marginTop: 20, padding: "12px 16px",
          background: "rgba(47,111,106,0.12)", borderRadius: 8,
          border: "1px solid rgba(47,111,106,0.25)",
        }}>
          <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 12, margin: 0, lineHeight: 1.6 }}>
            <Lock className="h-4 w-4 inline-block" style={{ verticalAlign: "-2px", marginRight: 6 }} />
            Your license is bound to this machine. Contact support if you need to transfer your license to a new computer.
          </p>
        </div>
      </>
    );
  }
}
