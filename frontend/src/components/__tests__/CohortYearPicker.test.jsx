import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import CohortYearPicker from "../CohortYearPicker.jsx";
import { getSelectedYear, resetCohortYear, setSelectedYear } from "../../lib/cohortYear.js";

const YEARS = {
  default_year: 2027,
  years: [
    { year: 2027, state: "open", label: "open now", counts: { total: 12, tir: 8, vip: 4, rdi: 1 } },
    { year: 2026, state: "in_review", label: "in review", counts: { total: 605, tir: 400, vip: 205, rdi: 0 } },
    { year: 2025, state: "closed", counts: { total: 1, tir: 1, vip: 0, rdi: 0 } },
  ],
};

beforeEach(() => resetCohortYear());

describe("CohortYearPicker", () => {
  it("shows the API default year and lists every year with its count and state", async () => {
    const fetchYears = vi.fn(() => Promise.resolve(YEARS));
    render(<h1>TIR + VIP cohort <CohortYearPicker fetchYears={fetchYears} /></h1>);
    const btn = await screen.findByRole("button", { name: /Application year 2027/ });
    // The year keeps the header's own element.
    expect(btn.querySelector(".lp-year").textContent).toBe("2027");
    fireEvent.click(btn);
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      "Applications 202712 applications · open now",
      "Applications 2026605 applications · in review",
      "Applications 20251 application · closed",
    ]);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
  });

  it("picking a year stores it (ap.cohortYear) and closes the menu", async () => {
    render(<CohortYearPicker fetchYears={() => Promise.resolve(YEARS)} />);
    fireEvent.click(await screen.findByRole("button", { name: /Application year/ }));
    fireEvent.click(screen.getByRole("option", { name: /Applications 2026/ }));
    expect(getSelectedYear()).toBe(2026);
    expect(sessionStorage.getItem("ap.cohortYear")).toBe("2026");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Application year 2026/ })).toBeTruthy();
  });

  it("a stored year wins over the API default (persists across tabs)", async () => {
    setSelectedYear(2025);
    render(<CohortYearPicker fetchYears={() => Promise.resolve(YEARS)} renderYear={(y) => <em>{y}</em>} />);
    const btn = await screen.findByRole("button", { name: /Application year 2025/ });
    expect(btn.querySelector("em").textContent).toBe("2025");
  });

  it("closes on Escape", async () => {
    render(<CohortYearPicker fetchYears={() => Promise.resolve(YEARS)} />);
    fireEvent.click(await screen.findByRole("button", { name: /Application year/ }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("a failing fetch leaves the stored year as plain text", async () => {
    setSelectedYear(2026);
    const { container } = render(<CohortYearPicker fetchYears={() => Promise.reject(new Error("x"))} />);
    await waitFor(() => expect(container.textContent).toBe("2026"));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
