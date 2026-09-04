import type { ReactNode } from "react";

export function LanguageProvider({
  children,
}: {
  children: ReactNode;
}): JSX.Element;

export function useLanguage(): {
  language: "en" | "ar" | string;
  isRTL: boolean;
};

export function setLanguage(lang: "en" | "ar" | string): void;
