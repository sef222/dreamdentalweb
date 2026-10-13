import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProcedureCard } from "./ProcedureCard";

describe("ProcedureCard component layout and behavior", () => {
  const sampleProcedureWithMaterials = {
    id: "proc-1",
    name: "Composite Filling",
    name_ar: "حشوة كومبوزيت",
    category_id: "cat-1",
    default_cost: 450,
    estimated_duration_minutes: 45,
    emoji: "🦷",
    color_tag: "var(--primary)",
    materials: [
      {
        inventory_item_name: "Composite Resin A2",
        quantity_used: 1,
        unit: "syringe",
      },
      {
        inventory_item_name: "Bonding Agent",
        quantity_used: 0.2,
        unit: "ml",
      },
    ],
  };

  const sampleProcedureWithoutMaterials = {
    id: "proc-2",
    name: "Dental Consultation",
    name_ar: "استشارة طبية",
    category_id: "cat-2",
    default_cost: 200,
    estimated_duration_minutes: 20,
    emoji: "🩺",
    color_tag: "var(--primary)",
    materials: [],
  };

  it("renders card with flex column and 100% height to ensure equal row heights in grid", () => {
    const { container } = render(
      <ProcedureCard
        tmpl={sampleProcedureWithMaterials}
        categoryName="Restorative"
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        formatCost={(val) => `EGP ${val}`}
        translate={(k) => k}
      />
    );

    const card = container.querySelector(".procedure-card");
    expect(card).toBeInTheDocument();
    expect(card.style.display).toBe("flex");
    expect(card.style.flexDirection).toBe("column");
    expect(card.style.height).toBe("100%");
  });

  it("renders header with procedure emoji, name, and category, and NO broken 12px circular control", () => {
    const { container } = render(
      <ProcedureCard
        tmpl={sampleProcedureWithMaterials}
        categoryName="Restorative"
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        formatCost={(val) => `EGP ${val}`}
        translate={(k) => k}
      />
    );

    expect(screen.getByText("Composite Filling")).toBeInTheDocument();
    expect(screen.getByText("Restorative")).toBeInTheDocument();
    expect(screen.getByText("🦷")).toBeInTheDocument();

    // Verify there is no broken 12px circular dot in the card header
    const header = cardHeader(container);
    expect(header).toBeInTheDocument();
    const dots = container.querySelectorAll("div[style*='border-radius: 50%'], div[style*='borderRadius: 50%']");
    expect(dots.length).toBe(0);
  });

  it("renders Arabic name when isArabic is true", () => {
    render(
      <ProcedureCard
        tmpl={sampleProcedureWithMaterials}
        categoryName="ترميم"
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        formatCost={(val) => `${val} ج.م`}
        translate={(k) => k}
        isArabic={true}
      />
    );

    expect(screen.getByText("حشوة كومبوزيت")).toBeInTheDocument();
  });

  it("maintains consistent minimum height for materials area when materials are present", () => {
    render(
      <ProcedureCard
        tmpl={sampleProcedureWithMaterials}
        categoryName="Restorative"
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        formatCost={(val) => `EGP ${val}`}
        translate={(k) => k}
      />
    );

    const materialsArea = screen.getByTestId("procedure-materials-area");
    expect(materialsArea).toBeInTheDocument();
    expect(materialsArea.style.minHeight).toBe("48px");
    expect(materialsArea.style.flexGrow).toBe("1");

    const materialsList = screen.getByTestId("procedure-materials-list");
    expect(materialsList).toBeInTheDocument();
    expect(materialsList.textContent).toContain("Composite Resin A2 (1 syringe)");
    expect(materialsList.textContent).toContain("Bonding Agent (0.2 ml)");
    expect(materialsList.style.minHeight).toBe("48px");
  });

  it("maintains the SAME consistent minimum height when materials are ABSENT so layout does not distort", () => {
    render(
      <ProcedureCard
        tmpl={sampleProcedureWithoutMaterials}
        categoryName="Diagnostic"
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        formatCost={(val) => `EGP ${val}`}
        translate={(k) => k}
      />
    );

    const materialsArea = screen.getByTestId("procedure-materials-area");
    expect(materialsArea).toBeInTheDocument();
    // Must preserve 48px min-height even when absent
    expect(materialsArea.style.minHeight).toBe("48px");
    expect(materialsArea.style.flexGrow).toBe("1");

    // The inner materials list is omitted, avoiding empty gray box
    expect(screen.queryByTestId("procedure-materials-list")).not.toBeInTheDocument();
  });

  it("pins Edit and Delete buttons to the bottom of the card using marginTop: auto", () => {
    render(
      <ProcedureCard
        tmpl={sampleProcedureWithoutMaterials}
        categoryName="Diagnostic"
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        formatCost={(val) => `EGP ${val}`}
        translate={(k) => k}
      />
    );

    const actionsContainer = screen.getByTestId("procedure-card-actions");
    expect(actionsContainer).toBeInTheDocument();
    expect(actionsContainer.style.marginTop).toBe("auto");
    expect(actionsContainer.style.display).toBe("flex");
  });

  it("fires onEdit and onDelete handlers when action buttons are clicked", () => {
    const handleEdit = vi.fn();
    const handleDelete = vi.fn();

    render(
      <ProcedureCard
        tmpl={sampleProcedureWithMaterials}
        categoryName="Restorative"
        onEdit={handleEdit}
        onDelete={handleDelete}
        formatCost={(val) => `EGP ${val}`}
        translate={(k) => k}
      />
    );

    const editBtn = screen.getByRole("button", { name: "Edit" });
    const deleteBtn = screen.getByRole("button", { name: "Delete" });

    fireEvent.click(editBtn);
    expect(handleEdit).toHaveBeenCalledTimes(1);

    fireEvent.click(deleteBtn);
    expect(handleDelete).toHaveBeenCalledTimes(1);
  });
});

function cardHeader(container) {
  return container.querySelector(".procedure-card > div:first-child");
}
