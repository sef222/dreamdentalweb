"use client";
import { useEffect } from "react";

export default function LicenseLockModal({ isLocked, forceRetry }) {
  
  useEffect(() => {
    if (!isLocked) return;

    // Prevent scrolling
    document.body.style.overflow = 'hidden';
    
    // Prevent keyboard shortcuts (Ctrl+N, Esc, etc)
    const handleKeyDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
    };
  }, [isLocked]);

  if (!isLocked) return null;

  return (
    <div 
      style={{
        position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: "rgba(24, 37, 43, 0.85)", // Dream Dental Deep Ink with opacity
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        zIndex: 99999, // extremely high to cover everything
        display: "flex", alignItems: "center", justifyContent: "center",
        pointerEvents: "auto", // absorb clicks
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div 
        className="slide-up"
        style={{
          backgroundColor: "var(--bg-card)",
          borderRadius: "16px",
          padding: "32px",
          width: "90%",
          maxWidth: "440px",
          textAlign: "center",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          border: "1px solid var(--border-color)",
          display: "flex", flexDirection: "column", alignItems: "center"
        }}
      >
        <div style={{ 
          width: 64, height: 64, borderRadius: "50%", 
          backgroundColor: "rgba(217, 121, 91, 0.15)", color: "#D9795B",
          display: "flex", alignItems: "center", justifyContent: "center",
          marginBottom: 20
        }}>
          {/* Lock Icon */}
          <svg width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0110 0v4"></path>
          </svg>
        </div>
        
        <h2 style={{ margin: "0 0 12px 0", fontSize: 22, fontWeight: 700, color: "var(--text-main)", fontFamily: "'Outfit', 'Inter', sans-serif", letterSpacing: "-0.02em" }}>
          License Connection Paused
        </h2>
        
        <p style={{ margin: "0 0 24px 0", fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.5 }}>
          Dream Dental requires an active internet connection to verify your clinic license. 
          All local patient records and unsaved edits are safely cached on this machine.
        </p>

        <div style={{ 
          display: "flex", alignItems: "center", gap: 12, 
          padding: "14px 16px", backgroundColor: "var(--bg-surface)", 
          borderRadius: "8px", border: "1px solid var(--border-color)",
          marginBottom: 24, width: "100%"
        }}>
          <div className="animate-pulse" style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#F59E0B", flexShrink: 0 }} />
          <span style={{ fontSize: 13, color: "var(--text-main)", fontWeight: 500, textAlign: "start" }}>
            Attempting to reconnect to license server...
          </span>
        </div>

        <button 
          onClick={forceRetry}
          style={{
            width: "100%", padding: "12px",
            backgroundColor: "var(--primary)", color: "#FFFFFF",
            border: "none", borderRadius: "8px",
            fontSize: 14, fontWeight: 600, cursor: "pointer",
            transition: "opacity 0.2s"
          }}
          onMouseEnter={(e) => e.currentTarget.style.opacity = 0.9}
          onMouseLeave={(e) => e.currentTarget.style.opacity = 1}
        >
          Retry Connection
        </button>
      </div>
    </div>
  );
}
