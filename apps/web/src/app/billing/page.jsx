"use client";
import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router";

export default function BillingRedirectPage() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    navigate(`/financial${location.search || ""}`, { replace: true });
  }, [navigate, location]);

  return (
    <div style={{ padding: 32, textAlign: "center", color: "var(--text-muted)", fontSize: 14 }}>
      Redirecting to Financial...
    </div>
  );
}
