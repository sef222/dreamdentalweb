"use client";
import { createElement, useState, useEffect, createContext, useContext } from "react";
import arDict from "../locales/ar.json";
import enDict from "../locales/en.json";

const LanguageContext = createContext({
  language: "en",
  isRTL: false,
  t: (key, params) => key,
  setLanguage: () => {},
});

const LANGUAGE_EVENT = "dental-language-change";

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState("en");

  useEffect(() => {
    if (typeof window === "undefined") return;

    const savedLang = localStorage.getItem("dental_language") || "en";
    setLanguageState(savedLang);

    const handleStorageChange = () => {
      const lang = localStorage.getItem("dental_language") || "en";
      setLanguageState(lang);
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener(LANGUAGE_EVENT, handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener(LANGUAGE_EVENT, handleStorageChange);
    };
  }, []);

  const isRTL = language === "ar";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = isRTL ? "ar" : "en";
      document.documentElement.dir = isRTL ? "rtl" : "ltr";
      if (isRTL) {
        document.body.classList.add("rtl");
      } else {
        document.body.classList.remove("rtl");
      }
    }
  }, [isRTL]);

  const t = (key, params) => {
    if (!key) return "";
    const dict = language === "ar" ? arDict : enDict;
    let val = dict[key];
    if (!val && language === "ar") {
      val = enDict[key] || key;
    } else if (!val) {
      val = key;
    }

    if (params && typeof params === "object") {
      for (const [k, v] of Object.entries(params)) {
        val = val.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      }
    }
    return val;
  };

  const changeLanguage = (lang) => {
    if (typeof window === "undefined") return;
    localStorage.setItem("dental_language", lang);
    try {
      document.cookie = `dental_language=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {}
    setLanguageState(lang);
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
  };

  return createElement(
    LanguageContext.Provider,
    { value: { language, isRTL, t, setLanguage: changeLanguage } },
    children,
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function setLanguage(lang) {
  if (typeof window === "undefined") return;
  localStorage.setItem("dental_language", lang);
  try {
    document.cookie = `dental_language=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {}
  window.dispatchEvent(new Event(LANGUAGE_EVENT));
  window.dispatchEvent(new Event("storage"));
}
