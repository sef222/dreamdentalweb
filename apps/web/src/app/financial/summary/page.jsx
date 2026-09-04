"use client";
import { useEffect } from "react";
import { useNavigate } from "react-router";

export default function FinancialSummaryPage() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate("/reports?tab=summary", { replace: true });
  }, [navigate]);

  return null;
}
