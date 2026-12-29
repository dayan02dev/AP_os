import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../../hooks/useAuth.jsx", () => ({
  useAuth: () => ({ user: { id: "u1", email: "lead@x.io", roles: ["leadership"] }, logout: () => {} }),
}));

const row = (over) => ({
  track: "sip", native_track: "sip", display_id: "SIP-27001", status: "under_review",
  project_name: "P", founder: { name: "F", affiliation: "O" },
  industry: { label: "Robotics" }, stage: { label: "Lab" },
  ai_score_overall: 7, submitted_at: "2027-01-01T00:00:00Z",
  reco: { yes: 0, maybe: 0, no: 0 }, cohort_year: 2027, ...over,
});
const ROWS = [
  row({ id: "R1", project_name: "RdiProject", is_rdi: true }),
  row({ id: "V1", project_name: "VipProject", display_id: "SIP-27002", is_rdi: false }),
];
const STATS = {
  totals: { apps_submitted: 10, tir_count: 6, sip_count: 4, rdi_count: 3, avg_ai_score: 7 },
  funnel: {}, ai_score_overalls: [], pipeline_breakdown: null,
};

vi.mock("../../../lib/leadershipApi.js", () => ({
  leadershipApi: {
    getStats: vi.fn(),
    getCohortYears: vi.fn(),
    getIndustryCategories: vi.fn(),
    listApplications: vi.fn(),
    getApplication: vi.fn(() => new Promise(() => {})),
  },
}));
vi.mock("../../../lib/icDocumentsApi.js", () => ({
  icDocumentsApi: { list: vi.fn(() => Promise.resolve({ documents: [] })) },
}));

import LeadershipDashboard, { applicationsCsvFilename } from "../LeadershipDashboard.jsx";
import { leadershipApi } from "../../../lib/leadershipApi.js";
import { clearStickyState } from "../../../hooks/useStickyState.js";
import { getSelectedYear, resetCohortYear } from "../../../lib/cohortYear.js";

const calls = () => leadershipApi.listApplications.mock.calls.map((c) => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  clearStickyState();
  resetCohortYear();
  leadershipApi.getStats.mockResolvedValue(STATS);
  leadershipApi.getCohortYears.mockResolvedValue({
    default_year: 2027,
    years: [
      { year: 2027, state: "open", label: "open now", counts: { total: 10 } },
      { year: 2026, state: "in_review", label: "in review", counts: { total: 605 } },
    ],
  });
  leadershipApi.getIndustryCategories.mockResolvedValue({ categories: [], total: 0 });
  leadershipApi.listApplications.mockResolvedValue({ applications: ROWS, total: 2 });
});

function renderDash() {
  return render(<MemoryRouter initialEntries={["/leadership"]}><LeadershipDashboard /></MemoryRouter>);
}

describe("Leadership: cohort year", () => {
  it("the hero year is a picker; picking a year refetches stats and the list with it", async () => {
    renderDash();
    const btn = await screen.findByRole("button", { name: /Application year 2027/ });
    expect(btn.querySelector("em").textContent).toBe("2027");
    await waitFor(() => expect(leadershipApi.getStats).toHaveBeenCalledTimes(1));
    fireEvent.click(btn);
    fireEvent.click(screen.getByRole("option", { name: /Applications 2026/ }));
    expect(getSelectedYear()).toBe(2026);
    await waitFor(() => expect(leadershipApi.getStats).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(calls().some((p) => p.year === 2026)).toBe(true));
  });

  it("shows 'RDI (with VIP)' next to TIR / VIP, outside the total", async () => {
    renderDash();
    const split = await screen.findByTestId("rdi-split");
    expect(split.textContent).toContain("RDI (with VIP)");
    expect(split.textContent).toContain("3");
  });

  it("CSV filename carries the cohort year", () => {
    expect(applicationsCsvFilename(2027, "2027-01-05")).toBe("artpark-applications-2027-2027-01-05.csv");
    expect(applicationsCsvFilename(null, "2027-01-05")).toBe("artpark-applications-2027-01-05.csv");
  });
});

describe("Leadership: RDI", () => {
  it("RDI chip only on is_rdi rows; the RDI track filter queries track=rdi", async () => {
    renderDash();
    fireEvent.click(screen.getByRole("button", { name: /^Applications/i }));
    const rdiRow = (await screen.findByText("RdiProject")).closest("tr");
    expect(within(rdiRow).getByTestId("rdi-chip")).toBeTruthy();
    expect(within(screen.getByText("VipProject").closest("tr")).queryByTestId("rdi-chip")).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: "Track" })).getByRole("button", { name: "RDI" }));
    await waitFor(() => expect(calls().some((p) => p.track === "rdi")).toBe(true));
  });
});
