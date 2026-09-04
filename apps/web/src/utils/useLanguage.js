"use client";
import { createElement, useState, useEffect, createContext, useContext } from "react";
import arDict from "../locales/ar.json";
import enDict from "../locales/en.json";

const LanguageContext = createContext({
  language: "en",
  isRTL: false,
  t: (key) => key,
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

  const t = (key) => {
    if (!key) return "";
    const dict = language === "ar" ? arDict : enDict;
    return dict[key] || key;
  };

  const changeLanguage = (lang) => {
    if (typeof window === "undefined") return;
    localStorage.setItem("dental_language", lang);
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
  window.dispatchEvent(new Event(LANGUAGE_EVENT));
  window.dispatchEvent(new Event("storage"));
}
