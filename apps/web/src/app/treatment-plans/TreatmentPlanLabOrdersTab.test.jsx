import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import TreatmentPlanLabOrdersTab from "./[id]/TreatmentPlanLabOrdersTab";

// Mock toast from sonner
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

// Mock useTime
vi.mock("@/utils/useTime", () => ({
  useTime: () => ({
    formatDateTime: (dt) => "2026-10-13 14:00",
    formatDate: (dt) => "2026-10-13",
  }),
}));

describe("TreatmentPlanLabOrdersTab Component", () => {
  const samplePlan = {
    id: 101,
    patient_id: 50,
    patient_name: "John Doe",
    title: "Comprehensive Restorative Plan",
    status: "in_progress",
  };

  const sampleItems = [
    { id: 201, procedure_name: "Zirconia Crown", tooth_numbers: "14", status: "planned" },
    { id: 202, procedure_name: "Composite Filling", tooth_numbers: "15", status: "completed" },
    { id: 203, procedure_name: "Cancelled Root Canal", tooth_numbers: "16", status: "cancelled" },
  ];

  const sampleLabOrders = [
    {
      id: 301,
      patient_id: 50,
      treatment_plan_id: 101,
      procedure_id: 201,
      item_name: "Zirconia Crown #14",
      lab_name: "Apex Dental Lab",
      doctor_name: "Dr. Smith",
      status: "sent",
      patient_fee: 1500,
      cost: 600,
      created_at: "2026-10-13T10:00:00Z",
    },
    {
      id: 302,
      patient_id: 50,
      treatment_plan_id: 101,
      procedure_id: null,
      item_name: "Nightguard",
      lab_name: "Royal Labs",
      doctor_name: null,
      status: "delivered",
      patient_fee: null,
      cost: null,
      created_at: "2026-10-12T10:00:00Z",
    },
  ];

  const adminUser = {
    id: 1,
    name: "Dr. Admin",
    role_name: "Administrator",
    permissions: ["edit_labs", "view_treatment_plans"],
  };

  const readOnlyUser = {
    id: 2,
    name: "Receptionist",
    role_name: "Staff",
    permissions: ["view_treatment_plans", "view_labs"],
  };

  const editorUser = {
    id: 3,
    name: "Nurse",
    role_name: "Nurse",
    permissions: ["edit_labs", "view_treatment_plans"],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn();
  });

  it("renders empty state with action buttons when lab orders array is empty", () => {
    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={[]}
        labLinkEnabled={true}
        currentUser={adminUser}
      />
    );

    expect(screen.getByText("No lab orders linked")).toBeInTheDocument();
    expect(screen.getAllByText("New Lab Order").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Link Existing Order").length).toBeGreaterThan(0);
  });

  it("renders lab orders table with correct columns, formatted fees, and bdi wrapped IDs", () => {
    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={sampleLabOrders}
        labLinkEnabled={true}
        currentUser={adminUser}
      />
    );

    // Header count
    expect(screen.getByText("Lab Orders (2)")).toBeInTheDocument();

    // Table rows
    expect(screen.getByText("Zirconia Crown #14")).toBeInTheDocument();
    expect(screen.getByText("Nightguard")).toBeInTheDocument();

    // Order IDs in BDI elements
    expect(screen.getByText("#301")).toBeInTheDocument();
    expect(screen.getByText("#302")).toBeInTheDocument();

    // Procedure lookup with tooth number
    expect(screen.getByText("Zirconia Crown (Tooth #14)")).toBeInTheDocument();

    // Financial formatting
    expect(screen.getByText("EGP 1500.00")).toBeInTheDocument();
    expect(screen.getByText("EGP 600.00")).toBeInTheDocument();

    // Absent fees/costs show '-'
    const dashes = screen.getAllByText("-");
    expect(dashes.length).toBeGreaterThanOrEqual(2);
  });

  it("hides action buttons and unlink action when user lacks edit permissions", () => {
    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={sampleLabOrders}
        labLinkEnabled={true}
        currentUser={readOnlyUser}
      />
    );

    expect(screen.queryByText("New Lab Order")).not.toBeInTheDocument();
    expect(screen.queryByText("Link Existing Order")).not.toBeInTheDocument();
    expect(screen.queryByText("Unlink")).not.toBeInTheDocument();
  });

  it("disables link actions with tooltip when labLinkEnabled is false", () => {
    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={sampleLabOrders}
        labLinkEnabled={false}
        currentUser={adminUser}
      />
    );

    const newBtn = screen.getByRole("button", { name: "New Lab Order" });
    const linkBtn = screen.getByRole("button", { name: "Link Existing Order" });

    expect(newBtn).toBeDisabled();
    expect(linkBtn).toBeDisabled();
  });

  it("opens Unlink Confirmation Modal and calls PUT /api/labs/{id} on confirm", async () => {
    const onRefresh = vi.fn();
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    });

    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={sampleLabOrders}
        labLinkEnabled={true}
        currentUser={editorUser}
        onRefresh={onRefresh}
      />
    );

    const unlinkBtns = screen.getAllByRole("button", { name: /Unlink/i });
    fireEvent.click(unlinkBtns[0]);

    // Modal open
    expect(screen.getByText("Unlink Lab Order")).toBeInTheDocument();
    expect(screen.getByText(/Are you sure you want to unlink lab order/i)).toBeInTheDocument();

    // Confirm button inside modal
    const confirmBtn = screen.getByRole("button", { name: "Unlink Order" });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/labs/301",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ action: "unlink" }),
        })
      );
      expect(onRefresh).toHaveBeenCalled();
    });
  });

  it("opens New Lab Order Modal and calls POST /api/labs on submit", async () => {
    const onRefresh = vi.fn();
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ order: { id: 305 } }),
    });

    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={sampleLabOrders}
        labLinkEnabled={true}
        currentUser={adminUser}
        onRefresh={onRefresh}
      />
    );

    const newBtn = screen.getByRole("button", { name: "New Lab Order" });
    fireEvent.click(newBtn);

    // Modal open
    expect(screen.getByText("Create a lab order linked directly to this treatment plan.")).toBeInTheDocument();
    expect(screen.getByText("Comprehensive Restorative Plan")).toBeInTheDocument();

    // Fill form
    const itemInput = screen.getByPlaceholderText("e.g. Porcelain Crown, Zirconia Bridge");
    const labInput = screen.getByPlaceholderText("e.g. Royal Dental Lab");
    fireEvent.change(itemInput, { target: { value: "Ceramic Inlay" } });
    fireEvent.change(labInput, { target: { value: "Apex Dental Lab" } });

    // Submit
    const submitBtn = screen.getByRole("button", { name: "Create Lab Order" });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/labs",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"item_name":"Ceramic Inlay"'),
        })
      );
      expect(onRefresh).toHaveBeenCalled();
    });
  });

  it("handles Link Existing Modal with 409 Conflict resolution flow", async () => {
    const onRefresh = vi.fn();

    // 1. Fetch eligible orders
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        orders: [
          {
            id: 401,
            item_name: "Implant Abutment",
            lab_name: "Apex Dental",
            status: "received",
            treatment_plan_id: null,
          },
          {
            id: 402,
            item_name: "Full Denture",
            lab_name: "Royal Lab",
            status: "draft",
            treatment_plan_id: 99,
            treatment_plan_title: "Old Arch Plan",
          },
        ],
      }),
    });

    // 2. Link call returns 409 Conflict
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({
        error: "Lab order is already linked to another treatment plan.",
        conflict_plan_id: 99,
      }),
    });

    // 3. Move call succeeds
    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true }),
    });

    render(
      <TreatmentPlanLabOrdersTab
        plan={samplePlan}
        items={sampleItems}
        labOrders={sampleLabOrders}
        labLinkEnabled={true}
        currentUser={adminUser}
        onRefresh={onRefresh}
      />
    );

    const linkBtn = screen.getByRole("button", { name: "Link Existing Order" });
    fireEvent.click(linkBtn);

    // Wait for eligible orders to load
    await waitFor(() => {
      expect(screen.getByText("Implant Abutment")).toBeInTheDocument();
      expect(screen.getByText("Full Denture")).toBeInTheDocument();
    });

    // Select standalone order 401
    const orderRadio = screen.getAllByRole("radio")[0];
    fireEvent.click(orderRadio);

    // Click Link Order button
    const submitBtn = screen.getByRole("button", { name: "Link Order" });
    fireEvent.click(submitBtn);

    // 409 conflict card appears
    await waitFor(() => {
      expect(
        screen.getByText(/Order #401 is currently linked to another plan/i)
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Move Order Here" })).toBeInTheDocument();
    });

    // Click Move Order Here
    const moveBtn = screen.getByRole("button", { name: "Move Order Here" });
    fireEvent.click(moveBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/labs/401",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({
            action: "move",
            treatment_plan_id: 101,
            procedure_id: null,
            confirm_completed: undefined,
          }),
        })
      );
      expect(onRefresh).toHaveBeenCalled();
    });
  });

  it("requires explicit confirmation when linking to a completed treatment plan", async () => {
    const completedPlan = { ...samplePlan, status: "completed" };

    global.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        orders: [
          {
            id: 405,
            item_name: "Ortho Retainer",
            lab_name: "Clear Lab",
            status: "received",
            treatment_plan_id: null,
          },
        ],
      }),
    });

    render(
      <TreatmentPlanLabOrdersTab
        plan={completedPlan}
        items={sampleItems}
        labOrders={[]}
        labLinkEnabled={true}
        currentUser={adminUser}
      />
    );

    const linkBtn = screen.getAllByRole("button", { name: "Link Existing Order" })[0];
    fireEvent.click(linkBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/This treatment plan is completed. Linking or moving a lab order requires explicit confirmation./i)
      ).toBeInTheDocument();
    });

    // Select order
    const radio = screen.getByRole("radio");
    fireEvent.click(radio);

    const submitBtn = screen.getByRole("button", { name: "Link Order" });
    // Disabled without confirmation checkbox
    expect(submitBtn).toBeDisabled();

    // Check confirmation checkbox
    const confirmCheckbox = screen.getByRole("checkbox");
    fireEvent.click(confirmCheckbox);

    // Now enabled
    expect(submitBtn).not.toBeDisabled();
  });
});
