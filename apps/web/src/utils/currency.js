"use client";
import { useEffect, useState, useCallback } from "react";

const DEFAULT_CURRENCY = "EGP";

let cachedCurrency = null;
let currencyFetchPromise = null;
const subscribers = new Set();

function getInitialCurrency() {
  if (cachedCurrency) return cachedCurrency;
  if (typeof window !== "undefined") {
    try {
      const stored = sessionStorage.getItem("dental_currency");
      if (stored) {
        cachedCurrency = stored;
        return stored;
      }
    } catch {}
  }
  return DEFAULT_CURRENCY;
}

export function setGlobalCurrency(next) {
  if (!next) return;
  const upper = String(next).toUpperCase();
  cachedCurrency = upper;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem("dental_currency", upper);
    } catch {}
  }
  subscribers.forEach((callback) => {
    try {
      callback(upper);
    } catch {}
  });
}

export function invalidateCurrencyCache() {
  cachedCurrency = null;
  currencyFetchPromise = null;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem("dental_currency");
    } catch {}
  }
}

function fetchClinicCurrency() {
  if (typeof window === "undefined") return Promise.resolve(DEFAULT_CURRENCY);
  const token = sessionStorage.getItem("dental_token");
  if (!token) return Promise.resolve(DEFAULT_CURRENCY);

  if (currencyFetchPromise) return currencyFetchPromise;

  currencyFetchPromise = fetch("/api/settings", {
    headers: { Authorization: `Bearer ${token}` },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const next = data?.settings?.currency;
      if (next) {
        setGlobalCurrency(next);
      }
      return cachedCurrency || DEFAULT_CURRENCY;
    })
    .catch(() => cachedCurrency || DEFAULT_CURRENCY)
    .finally(() => {
      currencyFetchPromise = null;
    });

  return currencyFetchPromise;
}

const ARABIC_CURRENCY_MAP = {
  EGP: "ج.م",
  SAR: "ر.س",
  AED: "د.إ",
  KWD: "د.ك",
  QAR: "ر.ق",
  BHD: "د.ب",
  OMR: "ر.ع",
  JOD: "د.أ",
  USD: "$",
  EUR: "€",
  GBP: "£",
};

export function formatCurrency(value, currency = DEFAULT_CURRENCY, options = {}) {
  const amount = Number.parseFloat(value || 0);
  const digits = options.digits ?? 2;
  const isRTL = options.isRTL ?? false;
  const upperCurr = String(currency || DEFAULT_CURRENCY).toUpperCase();
  const displayCurrency = isRTL ? (ARABIC_CURRENCY_MAP[upperCurr] || upperCurr) : upperCurr;
  
  const formattedAmount = amount.toLocaleString("en", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

  return isRTL ? `${formattedAmount} ${displayCurrency}` : `${displayCurrency} ${formattedAmount}`;
}

export function useCurrency() {
  const [currency, setCurrency] = useState(getInitialCurrency);

  useEffect(() => {
    const handleUpdate = (nextCurrency) => {
      setCurrency(nextCurrency);
    };
    subscribers.add(handleUpdate);

    // If currency not yet loaded from server, fetch once (deduplicated)
    if (!cachedCurrency) {
      fetchClinicCurrency();
    }

    return () => {
      subscribers.delete(handleUpdate);
    };
  }, []);

  const format = useCallback(
    (value, options) => {
      const isRTL =
        typeof document !== "undefined"
          ? document.documentElement.dir === "rtl"
          : false;
      return formatCurrency(value, currency, { isRTL, ...options });
    },
    [currency]
  );

  return {
    currency,
    format,
  };
}

