"use client";
import { useEffect, useState } from "react";

const DEFAULT_CURRENCY = "EGP";

export function formatCurrency(value, currency = DEFAULT_CURRENCY, options = {}) {
  const amount = Number.parseFloat(value || 0);
  const digits = options.digits ?? 2;
  const isRTL = options.isRTL ?? false;
  const displayCurrency = isRTL && currency === "EGP" ? "ج.م" : currency;
  
  const formattedAmount = amount.toLocaleString("en", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

  return isRTL ? `${formattedAmount} ${displayCurrency}` : `${displayCurrency} ${formattedAmount}`;
}

export function useCurrency() {
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);

  useEffect(() => {
    const token =
      typeof window !== "undefined"
        ? sessionStorage.getItem("dental_token")
        : null;
    if (!token) return;

    fetch("/api/settings", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const next = data?.settings?.currency;
        if (next) setCurrency(String(next).toUpperCase());
      })
      .catch(() => {});
  }, []);

  return {
    currency,
    format: (value, options) => {
      // Get RTL status manually if not running in context (fallback)
      const isRTL = typeof document !== 'undefined' ? document.documentElement.dir === 'rtl' : false;
      return formatCurrency(value, currency, { isRTL, ...options });
    },
  };
}
