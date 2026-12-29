import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import ReviewerQueue from "../ReviewerQueue.jsx";
import { reviewerCsvFilename } from "../ReviewerPortal.jsx";
import { clearStickyState } from "../../../../hooks/useStickyState.js";
import { resetCohortYear, setDefaultYear, setSelectedYear } from "../../../../lib/cohortYear.js";

const q = (over) => ({
  id: "x", track: "sip", movedToTrack: null, applicationId: "SIP-27001", name: "N",
  founders: ["F"], industry: "AI", stage: "Lab", ai: { overall: 7 },
  reviewStatus: "not-started", myScore: null, myReco: null, ...over,
});
const QUEUE = [
  q({ id: "r1", name: "Rdi Co", is_rdi: true }),
  q({ id: "v1", name: "Vip Co", applicationId: "SIP-27002", is_rdi: false }),
  q({ id: "t1", name: "Tir Co", track: "tir", applicationId: "TIR-27340" }),
];

beforeEach(() => {
  clearStickyState();
  resetCohortYear();
});

describe("Reviewer queue RDI", () => {
  const renderQueue = () => render(
    <ReviewerQueue onOpen={vi.fn()} queueAsync={{ data: QUEUE, loading: false, error: null, reload: vi.fn() }} />,
  );

  it("RDI chip only on is_rdi rows", () => {
    renderQueue();
    expect(within(screen.getByText("Rdi Co").closest("tr")).getByTestId("rdi-chip")).toBeTruthy();
    expect(within(screen.getByText("Vip Co").closest("tr")).queryByTestId("rdi-chip")).toBeNull();
    expect(within(screen.getByText("Tir Co").closest("tr")).queryByTestId("rdi-chip")).toBeNull();
  });

  it("RDI track option shows only RDI applications", () => {
    renderQueue();
    fireEvent.click(screen.getByRole("button", { name: "RDI" }));
    expect(screen.getByText("Rdi Co")).toBeTruthy();
    expect(screen.queryByText("Vip Co")).toBeNull();
    expect(screen.queryByText("Tir Co")).toBeNull();
  });
});

describe("Reviewer CSV filenames", () => {
  it("use the selected cohort year", () => {
    setDefaultYear(2027);
    expect(reviewerCsvFilename("queue")).toBe("reviewer-queue-TIR-VIP-2027.csv");
    setSelectedYear(2026);
    expect(reviewerCsvFilename("history")).toBe("reviewer-history-TIR-VIP-2026.csv");
  });
});
