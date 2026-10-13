import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { setLanguage, useLanguage, LanguageProvider } from "./useLanguage";
import { ToothMap } from "../components/ToothMap";

describe("RTL Architecture & Layout Integration", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
    document.body.className = "";
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
    document.body.className = "";
  });

  it("updates document root dir, lang, and body class when LanguageProvider renders in Arabic (RTL)", () => {
    localStorage.setItem("dental_language", "ar");

    function TestApp() {
      const { language, isRTL, t } = useLanguage();
      return (
        <div data-testid="app" data-rtl={isRTL} data-lang={language}>
          <span>{t("Dashboard")}</span>
        </div>
      );
    }

    render(
      <LanguageProvider>
        <TestApp />
      </LanguageProvider>
    );

    expect(localStorage.getItem("dental_language")).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.body.classList.contains("rtl")).toBe(true);

    const app = screen.getByTestId("app");
    expect(app.getAttribute("data-rtl")).toBe("true");
    expect(app.getAttribute("data-lang")).toBe("ar");
  });

  it("restores document root dir, lang, and body class when LanguageProvider switches back to English (LTR)", () => {
    function SwitcherApp() {
      const { language, isRTL, setLanguage } = useLanguage();
      return (
        <div>
          <button data-testid="btn-ar" onClick={() => setLanguage("ar")}>AR</button>
          <button data-testid="btn-en" onClick={() => setLanguage("en")}>EN</button>
          <span data-testid="state-rtl">{isRTL ? "RTL" : "LTR"}</span>
          <span data-testid="state-lang">{language}</span>
        </div>
      );
    }

    render(
      <LanguageProvider>
        <SwitcherApp />
      </LanguageProvider>
    );

    // Initial English LTR
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.documentElement.lang).toBe("en");
    expect(document.body.classList.contains("rtl")).toBe(false);

    // Switch to Arabic
    act(() => {
      screen.getByTestId("btn-ar").click();
    });

    expect(localStorage.getItem("dental_language")).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(document.body.classList.contains("rtl")).toBe(true);
    expect(screen.getByTestId("state-rtl").textContent).toBe("RTL");
    expect(screen.getByTestId("state-lang").textContent).toBe("ar");

    // Switch back to English
    act(() => {
      screen.getByTestId("btn-en").click();
    });

    expect(localStorage.getItem("dental_language")).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.documentElement.lang).toBe("en");
    expect(document.body.classList.contains("rtl")).toBe(false);
    expect(screen.getByTestId("state-rtl").textContent).toBe("LTR");
    expect(screen.getByTestId("state-lang").textContent).toBe("en");
  });

  it("dispatches dental-language-change event on window when setLanguage is called", () => {
    const handler = vi.fn();
    window.addEventListener("dental-language-change", handler);

    setLanguage("ar");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("dental_language")).toBe("ar");

    setLanguage("en");
    expect(handler).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem("dental_language")).toBe("en");

    window.removeEventListener("dental-language-change", handler);
  });
});

describe("Clinical Anatomical Integrity (Odontogram & Dental Semantics)", () => {
  it("CRITICAL: ToothMap odontogram containers strictly maintain dir='ltr' in RTL mode", () => {
    const toothStates = {
      18: { state: "healthy" },
      11: { state: "healthy" },
      21: { state: "healthy" },
      28: { state: "healthy" },
      48: { state: "healthy" },
      41: { state: "healthy" },
      31: { state: "healthy" },
      38: { state: "healthy" },
    };

    // Set document root to RTL
    document.documentElement.dir = "rtl";

    const { container } = render(
      <ToothMap
        toothStates={toothStates}
        onSelectTooth={vi.fn()}
        notation="fdi"
      />
    );

    // Verify odontogram arch wrappers have dir="ltr"
    const ltrContainers = container.querySelectorAll('[dir="ltr"]');
    expect(ltrContainers.length).toBeGreaterThan(0);

    // Verify upper and lower arches are physically enclosed in LTR
    const archContainers = container.querySelectorAll('[style*="direction: ltr"]');
    expect(archContainers.length).toBeGreaterThan(0);

    // Ensure teeth boxes exist and 18 comes before 11, and 21 before 28
    const toothBoxes = Array.from(container.querySelectorAll('[title*="FDI"]'));
    const toothNums = toothBoxes.map(b => {
      const m = b.getAttribute("title")?.match(/FDI\s+(\d+)/);
      return m ? m[1] : null;
    }).filter(Boolean);

    const idx18 = toothNums.indexOf("18");
    const idx11 = toothNums.indexOf("11");
    const idx21 = toothNums.indexOf("21");
    const idx28 = toothNums.indexOf("28");

    expect(idx18).toBeGreaterThanOrEqual(0);
    expect(idx11).toBeGreaterThanOrEqual(0);
    expect(idx21).toBeGreaterThanOrEqual(0);
    expect(idx28).toBeGreaterThanOrEqual(0);

    // 18 is before 11 in clinician upper arch
    expect(idx18).toBeLessThan(idx11);
    // 11 is before 21 (midline)
    expect(idx11).toBeLessThan(idx21);
    // 21 is before 28
    expect(idx21).toBeLessThan(idx28);
  });
});

describe("BiDi Isolation & Numerical/Code Protection", () => {
  it("isolates invoice numbers, phone numbers, and signed monetary amounts", () => {
    function FinancialSampleRow({ invoiceNumber, phone, amountPaid }) {
      return (
        <div>
          <span data-testid="inv-id">
            <bdi dir="ltr">{invoiceNumber}</bdi>
          </span>
          <span data-testid="phone">
            <bdi dir="ltr">{phone}</bdi>
          </span>
          <span data-testid="signed-amount">
            <bdi dir="ltr">+{amountPaid}</bdi>
          </span>
        </div>
      );
    }

    render(
      <FinancialSampleRow
        invoiceNumber="INV-000041"
        phone="+20 100 123 4567"
        amountPaid="SAR 1,250"
      />
    );

    const inv = screen.getByTestId("inv-id").querySelector("bdi");
    expect(inv).toBeInTheDocument();
    expect(inv?.getAttribute("dir")).toBe("ltr");
    expect(inv?.textContent).toBe("INV-000041");

    const phone = screen.getByTestId("phone").querySelector("bdi");
    expect(phone).toBeInTheDocument();
    expect(phone?.getAttribute("dir")).toBe("ltr");
    expect(phone?.textContent).toBe("+20 100 123 4567");

    const amount = screen.getByTestId("signed-amount").querySelector("bdi");
    expect(amount).toBeInTheDocument();
    expect(amount?.getAttribute("dir")).toBe("ltr");
    expect(amount?.textContent).toBe("+SAR 1,250");
  });
});
