import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { getDashboardGreeting } from "./page";
import enDict from "../../locales/en.json";
import arDict from "../../locales/ar.json";

describe("Dashboard Greeting & Arabic Localization", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const createTranslator = (lang) => {
    const dict = lang === "ar" ? arDict : enDict;
    return (key, params) => {
      let val = dict[key] || (lang === "ar" ? enDict[key] || key : key);
      if (params && typeof params === "object") {
        for (const [k, v] of Object.entries(params)) {
          val = val.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
        }
      }
      return val;
    };
  };

  describe("Arabic Greeting Variants (Natural Wording)", () => {
    const tAr = createTranslator("ar");
    const user = { first_name: "Admin" };

    it("renders 'صباح الخير، Admin' during morning hours (< 12:00)", () => {
      const greeting = getDashboardGreeting({
        currentHour: 9,
        user,
        t: tAr,
        isRTL: true,
      });
      expect(greeting).toBe("صباح الخير، Admin");
      expect(greeting).not.toContain("جيد");
      expect(greeting).not.toContain("صباح،");
    });

    it("renders 'مساء الخير، Admin' during afternoon hours (12:00 - 16:59)", () => {
      const greeting = getDashboardGreeting({
        currentHour: 14,
        user,
        t: tAr,
        isRTL: true,
      });
      expect(greeting).toBe("مساء الخير، Admin");
      expect(greeting).not.toContain("جيد");
      expect(greeting).not.toContain("بعد الظهر");
    });

    it("renders 'مساء الخير، Admin' during evening hours (>= 17:00)", () => {
      const greeting = getDashboardGreeting({
        currentHour: 20,
        user,
        t: tAr,
        isRTL: true,
      });
      expect(greeting).toBe("مساء الخير، Admin");
      expect(greeting).not.toContain("جيد");
      expect(greeting).not.toContain("مساء،");
    });

    it("falls back to 'طبيب' when user is not logged in or has no name", () => {
      const greeting = getDashboardGreeting({
        currentHour: 8,
        user: null,
        t: tAr,
        isRTL: true,
      });
      expect(greeting).toBe("صباح الخير، طبيب");
    });

    it("uses translated role name when first_name is empty but role_name is provided", () => {
      const greeting = getDashboardGreeting({
        currentHour: 10,
        user: { role_name: "Administrator" },
        t: tAr,
        isRTL: true,
      });
      expect(greeting).toBe("صباح الخير، المسؤول");
    });

    it("uses Arabic comma separator '، ' in Arabic RTL mode", () => {
      const greeting = getDashboardGreeting({
        currentHour: 11,
        user: { first_name: "سارة" },
        t: tAr,
        isRTL: true,
      });
      expect(greeting).toBe("صباح الخير، سارة");
      expect(greeting).toContain("، ");
      expect(greeting).not.toContain(", ");
    });
  });

  describe("English Greeting Variants", () => {
    const tEn = createTranslator("en");
    const user = { first_name: "Admin" };

    it("renders 'Good morning, Admin' during morning hours (< 12:00)", () => {
      const greeting = getDashboardGreeting({
        currentHour: 8,
        user,
        t: tEn,
        isRTL: false,
      });
      expect(greeting).toBe("Good morning, Admin");
    });

    it("renders 'Good afternoon, Admin' during afternoon hours (12:00 - 16:59)", () => {
      const greeting = getDashboardGreeting({
        currentHour: 13,
        user,
        t: tEn,
        isRTL: false,
      });
      expect(greeting).toBe("Good afternoon, Admin");
    });

    it("renders 'Good evening, Admin' during evening hours (>= 17:00)", () => {
      const greeting = getDashboardGreeting({
        currentHour: 19,
        user,
        t: tEn,
        isRTL: false,
      });
      expect(greeting).toBe("Good evening, Admin");
    });

    it("falls back to 'Doctor' in English when user is null", () => {
      const greeting = getDashboardGreeting({
        currentHour: 10,
        user: null,
        t: tEn,
        isRTL: false,
      });
      expect(greeting).toBe("Good morning, Doctor");
    });

    it("uses English comma separator ', ' in English LTR mode", () => {
      const greeting = getDashboardGreeting({
        currentHour: 10,
        user: { first_name: "John" },
        t: tEn,
        isRTL: false,
      });
      expect(greeting).toBe("Good morning, John");
      expect(greeting).toContain(", ");
    });
  });

  describe("Language Switching Consistency", () => {
    it("switches seamlessly between Arabic RTL and English LTR translations", () => {
      const tAr = createTranslator("ar");
      const tEn = createTranslator("en");
      const user = { first_name: "Admin" };

      const arGreeting = getDashboardGreeting({ currentHour: 10, user, t: tAr, isRTL: true });
      const enGreeting = getDashboardGreeting({ currentHour: 10, user, t: tEn, isRTL: false });

      expect(arGreeting).toBe("صباح الخير، Admin");
      expect(enGreeting).toBe("Good morning, Admin");
    });
  });
});
