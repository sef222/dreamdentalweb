import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AppointmentSupplyTriageModal from "./AppointmentSupplyTriageModal";

describe("AppointmentSupplyTriageModal component", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const sampleAppointment = {
    id: 42,
    patient_name: "Ahmed Hassan",
    status: "scheduled",
    inventory_deducted: false,
    supplies: [
      {
        item_id: 101,
        item_name: "Composite Resin A2",
        sku: "SKU-COMP-A2",
        quantity: 1,
        unit: "syringe",
      },
      {
        item_id: 102,
        item_name: "Dental Bonding Agent",
        sku: "SKU-BOND",
        quantity: 0.5,
        unit: "ml",
      },
    ],
  };

  it("does not render when isOpen is false", () => {
    const { container } = render(
      <AppointmentSupplyTriageModal
        isOpen={false}
        appointment={sampleAppointment}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders modal header, patient info, and pre-allocated supplies", () => {
    render(
      <AppointmentSupplyTriageModal
        isOpen={true}
        appointment={sampleAppointment}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText("Supply Triage & Cancellation")).toBeInTheDocument();
    expect(screen.getByText(/Appointment #42/)).toBeInTheDocument();
    expect(screen.getByText(/Ahmed Hassan/)).toBeInTheDocument();
    expect(screen.getByText(/Composite Resin A2/)).toBeInTheDocument();
    expect(screen.getByText(/Dental Bonding Agent/)).toBeInTheDocument();
  });

  it("defaults to 'waste' strategy and confirms with default payload", () => {
    const handleConfirm = vi.fn();
    render(
      <AppointmentSupplyTriageModal
        isOpen={true}
        appointment={sampleAppointment}
        onConfirm={handleConfirm}
        onCancel={vi.fn()}
      />
    );

    const confirmBtn = screen.getByRole("button", { name: /Confirm & Cancel Appointment/i });
    fireEvent.click(confirmBtn);

    expect(handleConfirm).toHaveBeenCalledWith({
      strategy: "waste",
      reason: undefined,
    });
  });

  it("allows selecting 'return_stock' strategy and typing clinical reason", () => {
    const handleConfirm = vi.fn();
    render(
      <AppointmentSupplyTriageModal
        isOpen={true}
        appointment={sampleAppointment}
        onConfirm={handleConfirm}
        onCancel={vi.fn()}
      />
    );

    // Select Option 2: Remove all deductions (Return all to stock)
    const returnStockOption = screen.getByText(/Remove all deductions \(Return all to stock\)/i);
    fireEvent.click(returnStockOption);

    // Enter a reason
    const reasonInput = screen.getByPlaceholderText(/materials stayed in sterile supply/i);
    fireEvent.change(reasonInput, { target: { value: "Early cancellation, patient rescheduled" } });

    const confirmBtn = screen.getByRole("button", { name: /Confirm & Cancel Appointment/i });
    fireEvent.click(confirmBtn);

    expect(handleConfirm).toHaveBeenCalledWith({
      strategy: "return_stock",
      reason: "Early cancellation, patient rescheduled",
    });
  });

  it("allows custom item selection triage and sends granular item actions", () => {
    const handleConfirm = vi.fn();
    render(
      <AppointmentSupplyTriageModal
        isOpen={true}
        appointment={sampleAppointment}
        onConfirm={handleConfirm}
        onCancel={vi.fn()}
      />
    );

    // Select Option 3: Custom item selection
    const customOption = screen.getByText(/Custom item selection/i);
    fireEvent.click(customOption);

    // Both items default to waste in custom mode. Let's toggle the second item to "Return"
    const returnButtons = screen.getAllByRole("button", { name: /Return/i });
    expect(returnButtons.length).toBe(2);
    fireEvent.click(returnButtons[1]); // Toggle second item to return

    const confirmBtn = screen.getByRole("button", { name: /Confirm & Cancel Appointment/i });
    fireEvent.click(confirmBtn);

    expect(handleConfirm).toHaveBeenCalledWith({
      strategy: "custom",
      reason: undefined,
      items: [
        { item_id: 101, action: "waste", quantity: 1 },
        { item_id: 102, action: "return", quantity: 0.5 },
      ],
    });
  });

  it("calls onCancel when 'Keep Appointment' or close button is clicked", () => {
    const handleCancel = vi.fn();
    render(
      <AppointmentSupplyTriageModal
        isOpen={true}
        appointment={sampleAppointment}
        onConfirm={vi.fn()}
        onCancel={handleCancel}
      />
    );

    const cancelBtn = screen.getByRole("button", { name: /Keep Appointment/i });
    fireEvent.click(cancelBtn);
    expect(handleCancel).toHaveBeenCalledTimes(1);

    const closeBtn = screen.getByRole("button", { name: /Close/i });
    fireEvent.click(closeBtn);
    expect(handleCancel).toHaveBeenCalledTimes(2);
  });
});
