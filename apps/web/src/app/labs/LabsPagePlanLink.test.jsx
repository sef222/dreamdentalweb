import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import LabsPage from "./page";

// Mock AppLayout
vi.mock("@/components/AppLayout", () => ({
  default: ({ children }) => <div data-testid="app-layout">{children}</div>,
}));

// Mock sonner toast
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock useLanguage
vi.mock("@/utils/useLanguage", () => ({
  useLanguage: () => ({
    language: "en",
    isRTL: false,
    t: (key, params) => {
      if (!params) return key;
      let text = key;
      Object.keys(params).forEach((k) => {
        text = text.replace(`{${k}}`, params[k]);
      });
      return text;
    },
  }),
}));

// Mock useCurrency
vi.mock("@/utils/currency", () => ({
  useCurrency: () => ({
    currency: "EGP",
    format: (val) => `EGP ${Number(val).toFixed(2)}`,
  }),
}));

// Mock @/utils/cache
const mockCachedFetch = vi.fn();
const mockCacheDelete = vi.fn();
vi.mock("@/utils/cache", () => ({
  cachedFetch: (...args) => mockCachedFetch(...args),
  cacheDelete: (...args) => mockCacheDelete(...args),
}));

describe("LabsPage - Treatment Plan & Procedure Linking (Phase 2b)", () => {
  const sampleOrders = [
    {
      id: 501,
      patient_id: 10,
      patient_name: "Sarah Connor",
      file_number: "F-1001",
      treatment_plan_id: 201,
      treatment_plan_title: "Full Restoration",
      procedure_id: 301,
      procedure_name: "Zirconia Crown #14",
      item_name: "Zirconia Crown",
      lab_name: "Apex Lab",
      doctor_id: 1,
      doctor_name: "Dr. Smith",
      status: "sent",
      patient_fee: 1500,
      cost: 500,
      created_at: "2026-10-10T10:00:00Z",
    },
    {
      id: 502,
      patient_id: 10,
      patient_name: "Sarah Connor",
      file_number: "F-1001",
      treatment_plan_id: 202,
      treatment_plan_title: "Ortho Plan",
      procedure_id: null,
      procedure_name: null,
      item_name: "Clear Aligners",
      lab_name: "Smile Aligners",
      doctor_id: 1,
      doctor_name: "Dr. Smith",
      status: "received",
      patient_fee: 3000,
      cost: 1200,
      created_at: "2026-10-11T10:00:00Z",
    },
    {
      id: 503,
      patient_id: 20,
      patient_name: "Kyle Reese",
      file_number: "F-2002",
      treatment_plan_id: null,
      treatment_plan_title: null,
      procedure_id: null,
      procedure_name: null,
      item_name: "Nightguard Standard",
      lab_name: "Metro Dental",
      doctor_id: 2,
      doctor_name: "Dr. Jones",
      status: "draft",
      patient_fee: 400,
      cost: 150,
      created_at: "2026-10-12T10:00:00Z",
    },
  ];

  const sampleStats = {
    total_count: 3,
    sent_count: 1,
    received_count: 1,
    ready_unassigned_count: 1,
    delivered_count: 0,
    total_cost: 1850,
    total_revenue: 4900,
    total_profit: 3050,
  };

  const sampleUsers = [
    { id: 1, first_name: "John", last_name: "Smith", role_name: "Dentist" },
    { id: 2, first_name: "Jane", last_name: "Jones", role_name: "Dentist" },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, "", "/labs");
    global.fetch = vi.fn();

    mockCachedFetch.mockImplementation(async (url) => {
      if (url.startsWith("/api/labs")) {
        return { orders: sampleOrders, stats: sampleStats };
      }
      if (url.startsWith("/api/users")) {
        return { users: sampleUsers };
      }
      if (url.startsWith("/api/treatment-plans?patient_id=10")) {
        return {
          plans: [
            { id: 201, title: "Full Restoration", status: "in_progress" },
            { id: 202, title: "Ortho Plan", status: "planned" },
          ],
        };
      }
      if (url.startsWith("/api/treatment-plans?patient_id=20")) {
        return { plans: [] };
      }
      if (url.startsWith("/api/treatment-plans/201")) {
        return {
          treatment_plan: { id: 201, title: "Full Restoration" },
          items: [
            { id: 301, procedure_name: "Zirconia Crown #14", tooth_numbers: "14" },
            { id: 302, procedure_name: "Root Canal", tooth_numbers: "14" },
          ],
        };
      }
      if (url.startsWith("/api/treatment-plans/202")) {
        return {
          treatment_plan: { id: 202, title: "Ortho Plan" },
          items: [],
        };
      }
      if (url.startsWith("/api/patients?search=")) {
        return {
          patients: [
            { id: 10, first_name: "Sarah", last_name: "Connor", file_number: "F-1001" },
            { id: 20, first_name: "Kyle", last_name: "Reese", file_number: "F-2002" },
          ],
        };
      }
      if (url.startsWith("/api/patients/10")) {
        return {
          patient: { id: 10, first_name: "Sarah", last_name: "Connor", file_number: "F-1001" },
        };
      }
      return {};
    });
  });

  it("renders orders table with Treatment Plan column, links, and standalone tags", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("Treatment Plan")).toBeInTheDocument();
    });

    // Order 501: Linked to plan 201 with procedure 301
    const plan201Link = screen.getByText("Full Restoration");
    expect(plan201Link).toBeInTheDocument();
    expect(plan201Link.closest("a")).toHaveAttribute("href", "/treatment-plans/201");
    expect(screen.getByText("Zirconia Crown #14")).toBeInTheDocument();

    // Order 502: Linked to plan 202 without procedure (plan-level)
    const plan202Link = screen.getByText("Ortho Plan");
    expect(plan202Link).toBeInTheDocument();
    expect(plan202Link.closest("a")).toHaveAttribute("href", "/treatment-plans/202");
    expect(screen.getByText("Plan-level")).toBeInTheDocument();

    // Order 503: Standalone order
    expect(screen.getByText("Standalone")).toBeInTheDocument();
  });

  it("filters orders by Link State dropdown (all, linked, standalone)", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("Full Restoration")).toBeInTheDocument();
    });

    const linkStateSelect = screen.getByDisplayValue("All Link States");
    expect(linkStateSelect).toBeInTheDocument();

    // Filter to 'Linked to Plan'
    fireEvent.change(linkStateSelect, { target: { value: "linked" } });
    expect(screen.getByText("Full Restoration")).toBeInTheDocument();
    expect(screen.getByText("Ortho Plan")).toBeInTheDocument();
    expect(screen.queryByText("Nightguard Standard")).not.toBeInTheDocument();

    // Filter to 'Standalone Only'
    fireEvent.change(linkStateSelect, { target: { value: "standalone" } });
    expect(screen.queryByText("Full Restoration")).not.toBeInTheDocument();
    expect(screen.queryByText("Ortho Plan")).not.toBeInTheDocument();
    expect(screen.getByText("Nightguard Standard")).toBeInTheDocument();

    // Filter back to 'All Link States'
    fireEvent.change(linkStateSelect, { target: { value: "all" } });
    expect(screen.getByText("Full Restoration")).toBeInTheDocument();
    expect(screen.getByText("Nightguard Standard")).toBeInTheDocument();
  });

  it("filters orders by searching treatment plan title or plan ID", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("Full Restoration")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("Search by patient, lab, or item...");

    // Search by title "Ortho"
    fireEvent.change(searchInput, { target: { value: "Ortho" } });
    expect(screen.getByText("Ortho Plan")).toBeInTheDocument();
    expect(screen.queryByText("Full Restoration")).not.toBeInTheDocument();
    expect(screen.queryByText("Nightguard Standard")).not.toBeInTheDocument();

    // Search by plan ID "201"
    fireEvent.change(searchInput, { target: { value: "201" } });
    expect(screen.getByText("Full Restoration")).toBeInTheDocument();
    expect(screen.queryByText("Ortho Plan")).not.toBeInTheDocument();
  });

  it("enforces dependent plan and procedure selectors when creating a new order", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("+ New Lab Order")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("+ New Lab Order"));

    // Plan selector is disabled initially with "Select a patient first"
    const planSelect = screen.getByDisplayValue("Select a patient first");
    expect(planSelect).toBeDisabled();

    // Procedure selector is disabled initially with "Select a treatment plan first"
    const procSelect = screen.getByDisplayValue("Select a treatment plan first");
    expect(procSelect).toBeDisabled();

    // Search and select patient Sarah Connor
    const patientInput = screen.getByPlaceholderText("Search patient by name or file #...");
    fireEvent.change(patientInput, { target: { value: "Sarah" } });

    await waitFor(() => {
      expect(screen.getByText(/Sarah Connor — F-1001/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Sarah Connor — F-1001/));

    // Patient plans should load and plan select should become enabled
    await waitFor(() => {
      expect(screen.getByText("Full Restoration (#201)")).toBeInTheDocument();
    });
    expect(planSelect).not.toBeDisabled();

    // Procedure selector is still disabled until a plan is chosen
    expect(procSelect).toBeDisabled();

    // Select plan 201
    fireEvent.change(planSelect, { target: { value: "201" } });

    // Procedures for plan 201 should load and procedure select should become enabled
    await waitFor(() => {
      expect(screen.getByText(/Zirconia Crown #14/)).toBeInTheDocument();
    });
    expect(procSelect).not.toBeDisabled();

    // Select procedure 301
    fireEvent.change(procSelect, { target: { value: "301" } });
    expect(procSelect.value).toBe("301");

    // Switching plan back to standalone clears and disables the procedure selector
    fireEvent.change(planSelect, { target: { value: "" } });
    expect(procSelect.value).toBe("");
    expect(procSelect).toBeDisabled();
  });

  it("locks patient selection with R6 helper text when editing an order linked to a plan", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("Full Restoration")).toBeInTheDocument();
    });

    // Order 501 is linked to plan 201
    const editButtons = screen.getAllByTitle("Edit Lab Order");
    fireEvent.click(editButtons[0]);

    await waitFor(() => {
      expect(screen.getByText("Edit Lab Order")).toBeInTheDocument();
    });

    // Patient search input should be disabled
    const patientInput = screen.getByPlaceholderText("Search patient by name or file #...");
    expect(patientInput).toBeDisabled();

    // R6 explanation text must be displayed
    expect(
      screen.getByText("To change patient on a linked order, unlink the order first.")
    ).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByText("Cancel"));

    // Now edit Order 503 which is standalone (no plan)
    fireEvent.click(editButtons[2]);

    await waitFor(() => {
      expect(screen.getByText("Edit Lab Order")).toBeInTheDocument();
    });

    const standalonePatientInput = screen.getByPlaceholderText("Search patient by name or file #...");
    expect(standalonePatientInput).not.toBeDisabled();
    expect(
      screen.queryByText("To change patient on a linked order, unlink the order first.")
    ).not.toBeInTheDocument();
  });

  it("submits new lab order with treatment_plan_id and procedure_id payload", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("+ New Lab Order")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("+ New Lab Order"));

    // Select patient
    const patientInput = screen.getByPlaceholderText("Search patient by name or file #...");
    fireEvent.change(patientInput, { target: { value: "Sarah" } });
    await waitFor(() => {
      expect(screen.getByText(/Sarah Connor — F-1001/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/Sarah Connor — F-1001/));

    // Fill lab and item
    fireEvent.change(screen.getByPlaceholderText("e.g. Royal Dental Lab"), {
      target: { value: "Star Lab" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. Zirconia Crown #14"), {
      target: { value: "Ceramic Inlay" },
    });

    // Select plan and procedure
    await waitFor(() => {
      expect(screen.getByText("Full Restoration (#201)")).toBeInTheDocument();
    });
    const selects = screen.getAllByRole("combobox");
    const planDropdown = selects.find((s) => s.innerHTML.includes("Full Restoration (#201)"));
    fireEvent.change(planDropdown, { target: { value: "201" } });

    await waitFor(() => {
      expect(screen.getByText(/Zirconia Crown #14/)).toBeInTheDocument();
    });
    const procDropdown = selects.find((s) => s.innerHTML.includes("Zirconia Crown #14"));
    fireEvent.change(procDropdown, { target: { value: "301" } });

    // Mock successful POST response
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        success: true,
        order: { id: 999, treatment_plan_id: 201, procedure_id: 301 },
      }),
    });

    fireEvent.click(screen.getByText("Save Lab Order"));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/labs",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"treatment_plan_id":201'),
        })
      );
    });

    const fetchCall = global.fetch.mock.calls[0];
    const parsedBody = JSON.parse(fetchCall[1].body);
    expect(parsedBody.treatment_plan_id).toBe(201);
    expect(parsedBody.procedure_id).toBe(301);
    expect(parsedBody.patient_id).toBe(10);
    expect(parsedBody.lab_name).toBe("Star Lab");
  });

  it("handles URL search params (?patient_id=10&treatment_plan_id=201&new=true) and auto-preselects", async () => {
    window.history.pushState({}, "", "/labs?patient_id=10&treatment_plan_id=201&new=true");

    render(<LabsPage />);

    // Modal should automatically open with patient and plan pre-filled
    await waitFor(() => {
      expect(screen.getByText("New Lab Order")).toBeInTheDocument();
    });

    await waitFor(() => {
      const selects = screen.getAllByRole("combobox");
      const planDropdown = selects.find((s) => s.innerHTML.includes("Full Restoration (#201)"));
      expect(planDropdown).toBeDefined();
      expect(planDropdown.value).toBe("201");
    });
  });

  it("displays plain-language validation error returned from server", async () => {
    render(<LabsPage />);

    await waitFor(() => {
      expect(screen.getByText("+ New Lab Order")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("+ New Lab Order"));

    // Select patient
    const patientInput = screen.getByPlaceholderText("Search patient by name or file #...");
    fireEvent.change(patientInput, { target: { value: "Sarah" } });
    await waitFor(() => {
      expect(screen.getByText(/Sarah Connor — F-1001/)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByText(/Sarah Connor — F-1001/));

    // Fill lab and item
    fireEvent.change(screen.getByPlaceholderText("e.g. Royal Dental Lab"), {
      target: { value: "Star Lab" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. Zirconia Crown #14"), {
      target: { value: "Ceramic Inlay" },
    });

    // Mock 400 error response from server
    global.fetch.mockResolvedValueOnce({
      ok: false,
      json: async () => ({
        error: "Selected procedure does not belong to the selected treatment plan",
      }),
    });

    fireEvent.click(screen.getByText("Save Lab Order"));

    await waitFor(() => {
      expect(
        screen.getByText("Selected procedure does not belong to the selected treatment plan")
      ).toBeInTheDocument();
    });
  });
});
