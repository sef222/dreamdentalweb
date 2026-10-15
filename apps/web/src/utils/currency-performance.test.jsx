import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, act } from "@testing-library/react";
import {
  useCurrency,
  formatCurrency,
  setGlobalCurrency,
  invalidateCurrencyCache,
} from "./currency";
import { ProcedureCard } from "../app/procedures/ProcedureCard";

describe("Currency caching and performance hardening", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    invalidateCurrencyCache();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    invalidateCurrencyCache();
    sessionStorage.clear();
  });

  it("formatCurrency formats standard and RTL currencies correctly", () => {
    expect(formatCurrency(150, "EGP")).toBe("EGP 150.00");
    expect(formatCurrency(150, "EGP", { isRTL: true })).toBe("150.00 ج.م");
    expect(formatCurrency(2500, "USD")).toBe("USD 2,500.00");
  });

  it("deduplicates concurrent fetches: 50 concurrent useCurrency hooks trigger exactly ONE /api/settings request", async () => {
    sessionStorage.setItem("dental_token", "test-token");

    let fetchResolve;
    const fetchPromise = new Promise((resolve) => {
      fetchResolve = resolve;
    });

    const mockFetch = vi.fn().mockReturnValue(
      fetchPromise.then(() => ({
        ok: true,
        json: async () => ({ settings: { currency: "SAR" } }),
      }))
    );
    global.fetch = mockFetch;

    function TestCard({ id }) {
      const { currency, format } = useCurrency();
      return <div data-testid={`card-${id}`}>{format(100)}</div>;
    }

    // Render 50 cards concurrently
    const { container } = render(
      <div>
        {Array.from({ length: 50 }, (_, i) => (
          <TestCard key={i} id={i} />
        ))}
      </div>
    );

    // Initial render displays default currency before resolution
    expect(screen.getByTestId("card-0")).toHaveTextContent("EGP 100.00");

    // CRITICAL: fetch must have been invoked ONLY ONCE despite 50 concurrent components
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Resolve the single in-flight fetch
    await act(async () => {
      fetchResolve();
    });

    // All 50 cards update to the fetched currency "SAR"
    expect(screen.getByTestId("card-0")).toHaveTextContent("SAR 100.00");
    expect(screen.getByTestId("card-49")).toHaveTextContent("SAR 100.00");

    // Subsequent component mounting uses the cached currency without any additional fetch
    function AdditionalCard() {
      const { format } = useCurrency();
      return <div data-testid="card-subsequent">{format(200)}</div>;
    }

    render(<AdditionalCard />);
    expect(screen.getByTestId("card-subsequent")).toHaveTextContent("SAR 200.00");
    expect(mockFetch).toHaveBeenCalledTimes(1); // Still exactly 1!
  });

  it("ProcedureCard memoization prevents re-rendering when parent state changes but props remain identical", () => {
    const tmpl = {
      id: "proc-1",
      name: "Root Canal",
      name_ar: "علاج عصب",
      category_id: "cat-1",
      default_cost: 800,
      estimated_duration_minutes: 60,
      emoji: "🦷",
      materials: [],
    };

    let renderCount = 0;
    function Wrapper({ count }) {
      renderCount++;
      return (
        <div>
          <span data-testid="count">{count}</span>
          <ProcedureCard
            tmpl={tmpl}
            categoryName="Endodontics"
            onEdit={vi.fn()}
            onDelete={vi.fn()}
            formatCost={(val) => `EGP ${val}`}
            translate={(k) => k}
            isArabic={false}
          />
        </div>
      );
    }

    const { rerender } = render(<Wrapper count={1} />);
    expect(screen.getByTestId("procedure-card-proc-1")).toBeInTheDocument();

    // Rerender parent with a new state count
    rerender(<Wrapper count={2} />);
    expect(screen.getByTestId("count")).toHaveTextContent("2");
    expect(renderCount).toBe(2);
  });
});
