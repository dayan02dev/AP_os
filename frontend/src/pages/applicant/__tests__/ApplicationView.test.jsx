import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

let authState;
vi.mock("../../../hooks/useAuth.jsx", () => ({
  useAuth: () => authState,
  AuthProvider: ({ children }) => children,
}));

const application = vi.fn();
vi.mock("../../../lib/applicantApi.js", () => ({
  applicantApi: { overview: vi.fn(), application: (...a) => application(...a) },
}));

import ApplicationView from "../ApplicationView.jsx";

function SignIn() {
  const loc = useLocation();
  return <div>SIGN IN {loc.search}</div>;
}

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/apply/applications/:track/:id" element={<ApplicationView />} />
        <Route path="/apply/signin" element={<SignIn />} />
      </Routes>
    </MemoryRouter>,
  );

const detail = (over = {}) => ({
  application: {
    id: "s1",
    track: "sip",
    effective_track: "sip",
    is_rdi: true,
    display_id: "SIP-26013",
    cohort_year: 2026,
    project_name: "Kisan Vision Field Kit",
    submitted_at: "2026-10-02T06:30:00Z",
    status: "rejected",
    status_label: "Not selected",
    decided_at: "2026-12-01T06:30:00Z",
    has_feedback: true,
    // Fields the endpoint must never send; if one slips through it must not render.
    ai_score: 6.8,
    ai_summary: "AI SUMMARY TEXT",
    reviewer_scores: [{ name: "Dr. Sunita Rao", score: 7.1 }],
  },
  sections: [
    {
      title: "Basic details",
      items: [
        { label: "Full name", value: "Asha Rao" },
        { label: "Organisation", value: "Kisan Vision" },
        { label: "Website", value: "" },
      ],
    },
    {
      title: "RDI Scheme",
      items: [
        { label: "Apply for the RDI Scheme", value: "Yes" },
        { label: "Investors", value: [{ name: "Acme Ventures", amount_inr: "₹50,00,000", mode: "CCPS" }] },
        { label: "TRL 4 project document", value: { name: "trl4.pdf", path: "u/rdi/x.pdf" } },
      ],
    },
  ],
  decision: {
    status_label: "Not selected",
    decided_at: "2026-12-01T06:30:00Z",
    applicant_feedback: "Promising idea. The panel wanted field results before taking it forward.",
    ai_rationale: "AI RATIONALE TEXT",
  },
  ...over,
});

beforeEach(() => {
  authState = { isAuthed: true, loading: false, user: { full_name: "Asha Rao" } };
  application.mockReset();
});

describe("ApplicationView", () => {
  it("sends signed-out visitors to sign-in with a return path", () => {
    authState = { isAuthed: false, loading: false, user: null };
    renderAt("/apply/applications/sip/s1");
    expect(screen.getByText(`SIGN IN ?next=${encodeURIComponent("/apply/applications/sip/s1")}`)).toBeInTheDocument();
    expect(application).not.toHaveBeenCalled();
  });

  it("renders the header, decision, feedback and answers by section", async () => {
    application.mockResolvedValue(detail());
    renderAt("/apply/applications/sip/s1");
    expect(await screen.findByRole("heading", { level: 1, name: "Kisan Vision Field Kit" })).toBeInTheDocument();
    expect(application).toHaveBeenCalledWith("sip", "s1");
    expect(screen.getByText("VIP")).toHaveClass("ma-tg", "sip");
    expect(screen.getByText("RDI application")).toHaveClass("ma-tg", "rdi");
    expect(screen.getByText("VIP-26013 · Applications 2026 · submitted 02 Oct 2026")).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Decision: Not selected" })).toBeInTheDocument();
    expect(screen.getByText("Decided on 01 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText(/The panel wanted field results/)).toBeInTheDocument();

    const basic = screen.getByRole("heading", { name: "Basic details" }).closest("section");
    expect(within(basic).getByText("Full name").nextSibling).toHaveTextContent("Asha Rao");
    expect(within(basic).getByText("Website").nextSibling).toHaveTextContent("—");

    const rdi = screen.getByRole("heading", { name: "RDI Scheme" }).closest("section");
    expect(rdi).toHaveClass("ma-box", "rdi");
    expect(within(rdi).getByText("Acme Ventures · ₹50,00,000 · CCPS")).toBeInTheDocument();
    expect(within(rdi).getByText("trl4.pdf")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "← My applications" })).toHaveAttribute("href", "/apply/applications");
  });

  it("never shows AI or reviewer fields", async () => {
    application.mockResolvedValue(detail());
    renderAt("/apply/applications/sip/s1");
    await screen.findByRole("heading", { level: 1 });
    const text = document.body.textContent;
    for (const s of ["AI SUMMARY TEXT", "AI RATIONALE TEXT", "Sunita", "6.8", "7.1"]) expect(text).not.toContain(s);
  });

  it("an undecided application shows its status without a decision date", async () => {
    application.mockResolvedValue(
      detail({
        application: { ...detail().application, status: "under_review", status_label: "Under review", decided_at: null },
        decision: { status_label: "Under review", decided_at: null, applicant_feedback: null },
      }),
    );
    renderAt("/apply/applications/sip/s1");
    expect(await screen.findByRole("heading", { name: "Status: Under review" })).toBeInTheDocument();
    expect(screen.queryByText(/Decided on/)).toBeNull();
    expect(screen.getByText("We'll email you when the panel has decided.")).toBeInTheDocument();
  });

  it("shows not found for someone else's application", async () => {
    application.mockRejectedValue(Object.assign(new Error("Not found"), { status: 404 }));
    renderAt("/apply/applications/tir/zzz");
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't find this application.");
  });

  it("an unknown track is not found without calling the API", async () => {
    renderAt("/apply/applications/rdi/s1");
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't find this application.");
    expect(application).not.toHaveBeenCalled();
  });
});
