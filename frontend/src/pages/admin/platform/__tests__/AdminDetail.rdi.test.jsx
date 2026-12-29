// Admin detail: RDI chip in the header, "Applications YYYY" context, other
// applications from the same applicant, and the RDI section in the full
// application (non-RDI apps get none of it).
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";

vi.mock("../../../../hooks/useAdminData", () => ({
  loadDetail: vi.fn(),
  useAdminData: () => ({ data: null, loading: false, error: null, reload: vi.fn() }),
}));
vi.mock("../../../../lib/adminPlatformApi", () => ({ adminPlatformApi: { decide: vi.fn() } }));
vi.mock("../../../../lib/leadershipApi", () => ({ leadershipApi: {} }));

import { loadDetail } from "../../../../hooks/useAdminData";
import { adaptDetail } from "../../../../lib/adminDataAdapter";
import { AdminDetail } from "../screens/AdminDetail";

const payload = (over) => ({
  id: "a1", track: "tir", native_track: "tir", display_id: "TIR-27340", project_name: "Detail App",
  application: { status: "under_review", submitted_at: "2027-01-03T00:00:00Z", cohort_year: 2027 },
  cohort_year: 2027, is_rdi: false, rdi: null, other_applications: [],
  ...over,
});
const mount = (over) => {
  loadDetail.mockResolvedValue(adaptDetail(payload(over)));
  return render(<AdminDetail startupId="a1" track={over?.track || "tir"} onBack={() => {}} />);
};

describe("AdminDetail RDI + year", () => {
  it("RDI app: 'RDI application' chip, cohort context, other applications, RDI answers", async () => {
    mount({
      track: "sip", native_track: "sip", display_id: "SIP-27001", is_rdi: true,
      application: {
        status: "under_review", submitted_at: "2027-01-03T00:00:00Z", cohort_year: 2027,
        rdi_apply: "Yes", rdi_private_capital: "No", rdi_total_raise: 10000000,
      },
      rdi: { extraction: { amount_asked_inr: 5000000 }, uncovered_inr: 5000000, flags: [] },
      other_applications: [
        { track: "tir", effective_track: "tir", id: "o1", display_id: "TIR-26010", cohort_year: 2026, status: "rejected", is_rdi: false },
      ],
    });
    const h = await screen.findByRole("heading", { level: 2, name: /Detail App/ });
    expect(within(h).getByTestId("rdi-chip").textContent).toBe("RDI application");
    expect(screen.getByText("Applications 2027")).toBeTruthy();

    const other = screen.getByTestId("other-applications");
    expect(other.textContent).toContain("TIR-26010");
    expect(other.textContent).toContain("Applications 2026");
    expect(other.textContent).toContain("Rejected");

    fireEvent.click(screen.getByRole("button", { name: /View full application/i }));
    expect(screen.getByText("RDI Scheme")).toBeTruthy();
    expect(screen.getByText("₹50,00,000")).toBeTruthy();
  });

  it("non-RDI app: no RDI chip, no other-applications card, no RDI section", async () => {
    mount({});
    const h = await screen.findByRole("heading", { level: 2, name: /Detail App/ });
    expect(within(h).queryByTestId("rdi-chip")).toBeNull();
    expect(screen.queryByTestId("other-applications")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /View full application/i }));
    expect(screen.queryByText("RDI Scheme")).toBeNull();
  });
});
