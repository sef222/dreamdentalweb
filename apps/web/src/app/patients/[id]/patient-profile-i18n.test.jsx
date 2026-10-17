import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { LanguageProvider, useLanguage, setLanguage } from "@/utils/useLanguage";
import PatientPage from "./page";

// Mock react-router
const mockNavigate = vi.fn();
vi.mock("react-router", () => ({
  useNavigate: () => mockNavigate,
}));

// Mock AppLayout to simply render children
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }) => <div data-testid="app-layout">{children}</div>,
}));

// Mock ToothMap
vi.mock("@/components/ToothMap", () => ({
  ToothMap: () => <div data-testid="tooth-map">ToothMap</div>,
}));

// Mock PatientXRays
vi.mock("./PatientXRays", () => ({
  default: () => <div data-testid="patient-xrays">PatientXRays</div>,
}));

describe("Patient Profile i18n & Localization Parity", () => {
  const mockPatientData = {
    patient: {
      id: "pat-123",
      first_name: "Ahmed",
      last_name: "Al-Mansoor",
      file_number: "DD-9001",
      gender: "male",
      blood_type: "O+",
      date_of_birth: "1990-05-15T00:00:00Z",
      national_id: "1098765432",
      email: "ahmed@example.com",
      occupation: "Software Engineer",
      referred_by: "Dr. Hassan",
      created_at: "2024-01-10T10:00:00Z",
      notes: "Patient prefers evening appointments.",
      total_billed: "1500.00",
      total_paid: "1500.00",
      total_outstanding: "0.00",
    },
    family: null,
    familyMembers: [],
    familySuggestions: [],
    phones: [],
    addresses: [],
    medical: {
      allergies: [],
      chronic_diseases: [],
      medications: [],
      smoking: false,
      alcohol: false,
      notes: "",
    },
    emergency: [],
    insurance: [],
    timeline: [],
    appointments: [],
    chart_entries: [],
    tooth_states: [],
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("dental_token", "fake-token");
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
    document.body.className = "";

    global.fetch = vi.fn().mockImplementation((url) => {
      if (url.includes("/api/patients/pat-123")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockPatientData),
        });
      }
      if (url.includes("/api/settings")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ settings: { clinic_name: "Dream Dental" } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({}),
      });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
    document.body.className = "";
  });

  describe("1. Target Translation Dictionary Verification", () => {
    it("translates all required Patient Profile UI strings to the exact Arabic phrases requested", () => {
      function TranslationConsumer() {
        const { t } = useLanguage();
        return (
          <div data-testid="dict-results">
            <span data-testid="timeline">{t("Patient Timeline")}</span>
            <span data-testid="no-timeline">{t("No timeline events")}</span>
            <span data-testid="occupation">{t("Occupation")}</span>
            <span data-testid="registered">{t("Registered")}</span>
            <span data-testid="referred-by">{t("Referred By")}</span>
            <span data-testid="contact-numbers">{t("Contact Numbers")}</span>
            <span data-testid="no-phones">{t("No phone numbers")}</span>
            <span data-testid="xrays">{t("Xrays")}</span>
            <span data-testid="notes">{t("Notes")}</span>
            <span data-testid="dental-chart">{t("Dental Chart")}</span>
            <span data-testid="overview">{t("Overview")}</span>
          </div>
        );
      }

      localStorage.setItem("dental_language", "ar");

      render(
        <LanguageProvider>
          <TranslationConsumer />
        </LanguageProvider>
      );

      expect(screen.getByTestId("timeline").textContent).toBe("السجل الزمني للمريض");
      expect(screen.getByTestId("no-timeline").textContent).toBe("لا توجد أحداث في السجل الزمني");
      expect(screen.getByTestId("occupation").textContent).toBe("المهنة");
      expect(screen.getByTestId("registered").textContent).toBe("تاريخ التسجيل");
      expect(screen.getByTestId("referred-by").textContent).toBe("مصدر الإحالة");
      expect(screen.getByTestId("contact-numbers").textContent).toBe("أرقام التواصل");
      expect(screen.getByTestId("no-phones").textContent).toBe("لا توجد أرقام هاتف");
      expect(screen.getByTestId("xrays").textContent).toBe("الأشعة السينية");
      expect(screen.getByTestId("notes").textContent).toBe("الملاحظات");
      expect(screen.getByTestId("dental-chart").textContent).toBe("مخطط الأسنان");
      expect(screen.getByTestId("overview").textContent).toBe("نظرة عامة");
    });

    it("returns correct English source strings when language is English", () => {
      function TranslationConsumer() {
        const { t } = useLanguage();
        return (
          <div data-testid="dict-results">
            <span data-testid="timeline">{t("Patient Timeline")}</span>
            <span data-testid="no-timeline">{t("No timeline events")}</span>
            <span data-testid="occupation">{t("Occupation")}</span>
            <span data-testid="registered">{t("Registered")}</span>
            <span data-testid="referred-by">{t("Referred By")}</span>
            <span data-testid="contact-numbers">{t("Contact Numbers")}</span>
            <span data-testid="no-phones">{t("No phone numbers")}</span>
            <span data-testid="xrays">{t("Xrays")}</span>
            <span data-testid="notes">{t("Notes")}</span>
            <span data-testid="dental-chart">{t("Dental Chart")}</span>
            <span data-testid="overview">{t("Overview")}</span>
          </div>
        );
      }

      localStorage.setItem("dental_language", "en");

      render(
        <LanguageProvider>
          <TranslationConsumer />
        </LanguageProvider>
      );

      expect(screen.getByTestId("timeline").textContent).toBe("Patient Timeline");
      expect(screen.getByTestId("no-timeline").textContent).toBe("No timeline events");
      expect(screen.getByTestId("occupation").textContent).toBe("Occupation");
      expect(screen.getByTestId("registered").textContent).toBe("Registered");
      expect(screen.getByTestId("referred-by").textContent).toBe("Referred By");
      expect(screen.getByTestId("contact-numbers").textContent).toBe("Contact Numbers");
      expect(screen.getByTestId("no-phones").textContent).toBe("No phone numbers");
      expect(screen.getByTestId("xrays").textContent).toBe("Xrays");
      expect(screen.getByTestId("notes").textContent).toBe("Notes");
      expect(screen.getByTestId("dental-chart").textContent).toBe("Dental Chart");
      expect(screen.getByTestId("overview").textContent).toBe("Overview");
    });
  });

  describe("2. PatientPage Component Rendering & Dynamic Language Switching", () => {
    it("renders the Patient Profile page with translated tabs and overview sections in Arabic mode", async () => {
      localStorage.setItem("dental_language", "ar");

      let rendered;
      await act(async () => {
        rendered = render(
          <LanguageProvider>
            <PatientPage params={{ id: "pat-123" }} />
          </LanguageProvider>
        );
      });

      // Tabs
      expect(screen.getByRole("button", { name: "نظرة عامة" })).toBeDefined();
      expect(screen.getByRole("button", { name: "المواعيد" })).toBeDefined();
      expect(screen.getByRole("button", { name: "مخطط الأسنان" })).toBeDefined();
      expect(screen.getByRole("button", { name: "الملاحظات" })).toBeDefined();
      expect(screen.getByRole("button", { name: "الأشعة السينية" })).toBeDefined();

      // Personal Information fields
      expect(screen.getByText("المهنة")).toBeDefined();
      expect(screen.getByText("تاريخ التسجيل")).toBeDefined();
      expect(screen.getByText("مصدر الإحالة")).toBeDefined();

      // Contact Numbers & Empty State
      expect(screen.getByText("أرقام التواصل")).toBeDefined();
      expect(screen.getByText("لا توجد أرقام هاتف")).toBeDefined();

      // Patient Timeline & Empty State
      expect(screen.getByText("السجل الزمني للمريض")).toBeDefined();
      expect(screen.getByText("لا توجد أحداث في السجل الزمني")).toBeDefined();

      // Preserves dynamic patient data without corrupting or translating it
      expect(screen.getByText("Ahmed Al-Mansoor")).toBeDefined();
      expect(screen.getByText("Software Engineer")).toBeDefined();
      expect(screen.getByText("Dr. Hassan")).toBeDefined();
    });

    it("switches from English to Arabic dynamically without requiring page reload", async () => {
      localStorage.setItem("dental_language", "en");

      await act(async () => {
        render(
          <LanguageProvider>
            <PatientPage params={{ id: "pat-123" }} />
          </LanguageProvider>
        );
      });

      // Initially in English
      expect(screen.getByText("Overview")).toBeDefined();
      expect(screen.getByText("Contact Numbers")).toBeDefined();
      expect(screen.getByText("No phone numbers")).toBeDefined();
      expect(screen.getByText("Patient Timeline")).toBeDefined();
      expect(screen.getByText("No timeline events")).toBeDefined();
      expect(document.documentElement.dir).toBe("ltr");

      // Switch dynamically to Arabic
      await act(async () => {
        setLanguage("ar");
      });

      // Now translated to Arabic
      expect(screen.getByText("نظرة عامة")).toBeDefined();
      expect(screen.getByText("أرقام التواصل")).toBeDefined();
      expect(screen.getByText("لا توجد أرقام هاتف")).toBeDefined();
      expect(screen.getByText("السجل الزمني للمريض")).toBeDefined();
      expect(screen.getByText("لا توجد أحداث في السجل الزمني")).toBeDefined();
      expect(document.documentElement.dir).toBe("rtl");
      expect(document.body.classList.contains("rtl")).toBe(true);
    });

    it("renders Emergency Contacts, Insurance, and PRIMARY badges localized", async () => {
      const dataWithDetails = {
        ...mockPatientData,
        phones: [{ id: "ph-1", phone: "+966 50 123 4567", label: "Mobile", is_primary: true }],
        emergency: [{ id: "ec-1", name: "Khalid Al-Mansoor", relationship: "Brother", phone: "+966 50 987 6543" }],
        insurance: [{ id: "ins-1", provider: "Tawuniya", policy_number: "POL-9988", coverage_percentage: 80, expiry_date: "2026-12-31T00:00:00Z" }],
      };

      global.fetch = vi.fn().mockImplementation((url) => {
        if (url.includes("/api/patients/pat-123")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(dataWithDetails),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({}),
        });
      });

      localStorage.setItem("dental_language", "ar");

      await act(async () => {
        render(
          <LanguageProvider>
            <PatientPage params={{ id: "pat-123" }} />
          </LanguageProvider>
        );
      });

      expect(screen.getByText("أرقام التواصل")).toBeDefined();
      expect(screen.getByText("أساسي")).toBeDefined();
      expect(screen.getByText("جهات الاتصال للطوارئ")).toBeDefined();
      expect(screen.getByText("التأمين")).toBeDefined();
      expect(screen.getByText(/وثيقة التأمين:/)).toBeDefined();
      expect(screen.getByText(/نسبة التغطية:/)).toBeDefined();
      expect(screen.getByText(/تاريخ الانتهاء:/)).toBeDefined();
    });
  });
});
