import type { ReactNode } from "react";

export function LanguageProvider({
  children,
}: {
  children: ReactNode;
}): JSX.Element;

export function useLanguage(): {
  language: "en" | "ar" | string;
  isRTL: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
  setLanguage: (lang: "en" | "ar" | string) => void;
};

export function setLanguage(lang: "en" | "ar" | string): void;
