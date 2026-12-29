import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { adaptPipelineRow } from "../../../../lib/adminDataAdapter";

const be = (over) => ({
  id: "x", applicationId: "VIP-27001", track: "sip", name: "P", founder: "F",
  industry: "AI", stage: "Idea", ai_score_overall: 7, status: "submitted",
  batches: [], submitted_at: "2027-01-02", cohort_year: 2027, ...over,
});
const ROWS = [
  be({ id: "r1", name: "Rdi Startup", applicationId: "SIP-27001", is_rdi: true }),
  be({ id: "v1", name: "Plain Vip", applicationId: "SIP-27002", is_rdi: false }),
  be({ id: "t1", name: "Tir Innovator", applicationId: "TIR-27340", track: "tir" }),
].map(adaptPipelineRow);

vi.mock("../../../../hooks/useAdminData", () => ({
  useAdminData: (kind) => {
    if (kind === "pipeline") return { data: { startups: ROWS, total: 3 }, loading: false, error: null, reload: vi.fn() };
    if (kind === "batches") return { data: { batches: [] }, loading: false, reload: vi.fn() };
    return { data: null, loading: false, error: null, reload: vi.fn() };
  },
}));

import { AdminPipeline, pipelineCsvFilename } from "../screens/AdminPipeline";
import { clearStickyState } from "../../../../hooks/useStickyState.js";
import { resetCohortYear, setDefaultYear, setSelectedYear } from "../../../../lib/cohortYear.js";

const rowOf = (id) => screen.getByTestId(`pipeline-row-${id}`);

beforeEach(() => {
  clearStickyState?.();
  sessionStorage.clear();
  resetCohortYear();
});

describe("AdminPipeline RDI", () => {
  it("shows the RDI chip only on is_rdi rows", () => {
    render(<AdminPipeline goDetail={() => {}} scopeKey="rdi-test" />);
    expect(within(rowOf("r1")).getByTestId("rdi-chip").textContent).toBe("RDI");
    expect(within(rowOf("v1")).queryByTestId("rdi-chip")).toBeNull();
    expect(within(rowOf("t1")).queryByTestId("rdi-chip")).toBeNull();
  });

  it("the RDI track option keeps only RDI apps, which also stay under VIP", () => {
    render(<AdminPipeline goDetail={() => {}} scopeKey="rdi-test2" />);
    fireEvent.click(screen.getByRole("button", { name: "RDI" }));
    expect(screen.getByText("Rdi Startup")).toBeTruthy();
    expect(screen.queryByText("Plain Vip")).toBeNull();
    expect(screen.queryByText("Tir Innovator")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "VIP" }));
    expect(screen.getByText("Rdi Startup")).toBeTruthy();
    expect(screen.getByText("Plain Vip")).toBeTruthy();
  });
});

describe("pipeline CSV filename", () => {
  it("uses the selected cohort year, else the API default", () => {
    expect(pipelineCsvFilename()).toBe("artpark-applications.csv");
    setDefaultYear(2027);
    expect(pipelineCsvFilename()).toBe("artpark-applications-2027.csv");
    setSelectedYear(2026);
    expect(pipelineCsvFilename()).toBe("artpark-applications-2026.csv");
  });
});
