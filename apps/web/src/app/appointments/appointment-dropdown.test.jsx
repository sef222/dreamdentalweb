import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { StatusPickerPill, STATUS_LABELS } from "@/components/StatusPickerPill";
import { Card } from "@/components/ui";

// Mock useLanguage
const mockUseLanguage = vi.fn();
vi.mock("@/utils/useLanguage", () => ({
  useLanguage: () => mockUseLanguage(),
}));

describe("Bug 1: Appointment State Dropdown & Calendar Stacking Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseLanguage.mockReturnValue({
      language: "en",
      isRTL: false,
      t: (key) => key,
    });
  });

  it("renders dropdown into a portal attached to document.body, escaping parent clipping and stacking contexts", () => {
    // Sibling card container with CSS overflow hidden and transform (creates stacking context)
    const { getByRole, container } = render(
      <div style={{ overflow: "hidden", position: "relative" }}>
        <div style={{ transform: "translateY(-4px)" }}>
          <StatusPickerPill currentStatus="scheduled" onSelectStatus={vi.fn()} />
        </div>
      </div>
    );

    const toggleButton = getByRole("button", { name: /scheduled/i });
    fireEvent.click(toggleButton);

    const dropdown = screen.getByRole("listbox", { name: /change status/i });
    expect(dropdown).toBeInTheDocument();

    // Crucial: The dropdown must NOT be inside the clipped/transformed container!
    expect(container.firstChild.contains(dropdown)).toBe(false);
    // It must be portalled directly to document.body!
    expect(document.body.contains(dropdown)).toBe(true);
    // It must have fixed positioning and highest z-index
    expect(dropdown.style.position).toBe("fixed");
    expect(dropdown.style.zIndex).toBe("99999");
  });

  it("handles two adjacent appointments: opening appointment A's dropdown does not trigger or select appointment B", () => {
    const handleSelectA = vi.fn();
    const handleSelectB = vi.fn();
    const handleCardClickB = vi.fn();

    render(
      <div style={{ display: "flex", gap: "10px" }} data-testid="calendar-hour-row">
        {/* Appointment Card A */}
        <div data-testid="appointment-card-a" style={{ width: 250 }}>
          <span>Patient A</span>
          <StatusPickerPill currentStatus="scheduled" onSelectStatus={handleSelectA} />
        </div>

        {/* Appointment Card B (adjacent) */}
        <div data-testid="appointment-card-b" style={{ width: 250 }} onClick={handleCardClickB}>
          <span>Patient B</span>
          <StatusPickerPill currentStatus="confirmed" onSelectStatus={handleSelectB} />
        </div>
      </div>
    );

    const buttonA = screen.getByRole("button", { name: /status:.*scheduled/i });
    const buttonB = screen.getByRole("button", { name: /status:.*confirmed/i });

    // Open dropdown for Appointment A
    fireEvent.click(buttonA);

    const dropdown = screen.getByRole("listbox", { name: /change status/i });
    expect(dropdown).toBeInTheDocument();

    // Select "Completed" on Appointment A's dropdown
    const completedOption = within(dropdown).getByRole("option", { name: /completed/i });
    fireEvent.click(completedOption);

    // Verify only Appointment A status was changed
    expect(handleSelectA).toHaveBeenCalledWith("completed");
    expect(handleSelectB).not.toHaveBeenCalled();
    expect(handleCardClickB).not.toHaveBeenCalled();

    // Verify dropdown is closed after selection
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("clicking an adjacent appointment closes open dropdown and allows independent click on adjacent appointment", () => {
    const handleCardClickB = vi.fn();

    render(
      <div style={{ display: "flex", gap: "10px" }}>
        <div data-testid="appt-a">
          <StatusPickerPill currentStatus="scheduled" onSelectStatus={vi.fn()} />
        </div>
        <div data-testid="appt-b" onClick={handleCardClickB} style={{ cursor: "pointer" }}>
          <span>Patient B Card</span>
        </div>
      </div>
    );

    const buttonA = screen.getByRole("button", { name: /scheduled/i });
    fireEvent.click(buttonA);
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    // Click on adjacent appointment B
    const cardB = screen.getByTestId("appt-b");
    fireEvent.mouseDown(cardB);
    fireEvent.click(cardB);

    // Dropdown is dismissed and card B click fired
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(handleCardClickB).toHaveBeenCalled();
  });

  it("handles viewport boundary collision: opens upward when near viewport bottom", () => {
    // Mock window.innerHeight = 600
    window.innerHeight = 600;

    const { getByRole } = render(
      <div style={{ marginTop: "550px" }}>
        <StatusPickerPill currentStatus="in_treatment" onSelectStatus={vi.fn()} />
      </div>
    );

    const pill = getByRole("button", { name: /in treatment/i }).parentElement;
    // Mock getBoundingClientRect near the bottom of viewport
    vi.spyOn(pill, "getBoundingClientRect").mockReturnValue({
      top: 550,
      bottom: 580,
      left: 100,
      right: 250,
      width: 150,
      height: 30,
    });

    const button = getByRole("button", { name: /in treatment/i });
    fireEvent.click(button);

    const dropdown = screen.getByRole("listbox");
    expect(dropdown).toBeInTheDocument();
    expect(dropdown.getAttribute("data-placement")).toBe("up");
    expect(dropdown.style.bottom).not.toBe("auto");
  });

  it("clamps horizontal dropdown position within viewport boundaries near screen edge", () => {
    window.innerWidth = 400;

    const { getByRole } = render(
      <div style={{ marginLeft: "350px" }}>
        <StatusPickerPill currentStatus="scheduled" onSelectStatus={vi.fn()} />
      </div>
    );

    const pill = getByRole("button", { name: /scheduled/i }).parentElement;
    // Pill right at the right edge
    vi.spyOn(pill, "getBoundingClientRect").mockReturnValue({
      top: 200,
      bottom: 230,
      left: 320,
      right: 395,
      width: 75,
      height: 30,
    });

    const button = getByRole("button", { name: /scheduled/i });
    fireEvent.click(button);

    const dropdown = screen.getByRole("listbox");
    const leftPx = parseInt(dropdown.style.left, 10);
    const widthPx = parseInt(dropdown.style.width, 10);

    // Dropdown must not overflow the 400px window width
    expect(leftPx + widthPx).toBeLessThanOrEqual(400);
    expect(leftPx).toBeGreaterThanOrEqual(8);
  });

  it("supports all 6 appointment statuses with distinct styling and labels", () => {
    const statuses = ["scheduled", "confirmed", "in_treatment", "completed", "cancelled", "no-show"];

    statuses.forEach((status) => {
      const { unmount } = render(
        <StatusPickerPill currentStatus={status} onSelectStatus={vi.fn()} />
      );
      const expectedLabel = STATUS_LABELS[status];
      expect(screen.getByRole("button", { name: new RegExp(expectedLabel, "i") })).toBeInTheDocument();
      unmount();
    });
  });

  it("supports keyboard navigation: Escape closes dropdown, ArrowDown and Enter select option", () => {
    const handleSelect = vi.fn();

    const { getByRole } = render(
      <StatusPickerPill currentStatus="scheduled" onSelectStatus={handleSelect} />
    );

    const button = getByRole("button", { name: /scheduled/i });

    // Open via Enter
    fireEvent.keyDown(button, { key: "Enter" });
    const dropdown = screen.getByRole("listbox");
    expect(dropdown).toBeInTheDocument();

    // Close via Escape
    fireEvent.keyDown(dropdown, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // Open via ArrowDown
    fireEvent.keyDown(button, { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    // Select second option via ArrowDown then Enter
    const options = screen.getAllByRole("option");
    fireEvent.keyDown(options[1], { key: "Enter" });
    expect(handleSelect).toHaveBeenCalledWith(options[1].getAttribute("data-status-value"));
  });

  it("supports RTL layout alignment correctly", () => {
    mockUseLanguage.mockReturnValue({
      language: "ar",
      isRTL: true,
      t: (key) => (key === "Scheduled" ? "مجدول" : key),
    });

    window.innerWidth = 800;

    const { getByRole } = render(
      <StatusPickerPill currentStatus="scheduled" onSelectStatus={vi.fn()} />
    );

    const pill = getByRole("button").parentElement;
    vi.spyOn(pill, "getBoundingClientRect").mockReturnValue({
      top: 100,
      bottom: 130,
      left: 600,
      right: 750,
      width: 150,
      height: 30,
    });

    fireEvent.click(getByRole("button"));

    const dropdown = screen.getByRole("listbox");
    expect(dropdown).toBeInTheDocument();
    const leftPx = parseInt(dropdown.style.left, 10);
    expect(leftPx).toBe(600); // Aligns to pill left in RTL (within screen)
  });
});
