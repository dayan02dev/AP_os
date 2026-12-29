import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

let authState;
vi.mock("../../../hooks/useAuth.jsx", () => ({
  useAuth: () => authState,
  AuthProvider: ({ children }) => children,
}));

const overview = vi.fn();
vi.mock("../../../lib/applicantApi.js", () => ({
  applicantApi: { overview: (...a) => overview(...a), application: vi.fn() },
}));

import MyApplicationsPage from "../MyApplicationsPage.jsx";

const gate = (over = {}) => ({
  intake_open: true,
  eligible: true,
  reason: null,
  next_eligible_at: null,
  last_submitted_at: null,
  has_draft: false,
  draft_id: null,
  ...over,
});

const payload = (over = {}) => ({
  cooldown_months: 4,
  cohort: { year: 2027, state: "open", next_opens_on: null },
  programmes: { tir: gate(), vip: gate(), rdi: gate() },
  applications: [],
  ...over,
});

function SignIn() {
  const loc = useLocation();
  return <div>SIGN IN {loc.search}</div>;
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/apply/applications"]}>
      <Routes>
        <Route path="/apply/applications" element={<MyApplicationsPage />} />
        <Route path="/apply/signin" element={<SignIn />} />
      </Routes>
    </MemoryRouter>,
  );

const card = (key) => document.querySelector(`[data-programme="${key}"]`);

beforeEach(() => {
  authState = { isAuthed: true, loading: false, user: { full_name: "Asha Rao", email: "asha@example.com" } };
  overview.mockReset();
});

describe("MyApplicationsPage", () => {
  it("sends signed-out visitors to sign-in with a return path", () => {
    authState = { isAuthed: false, loading: false, user: null };
    renderPage();
    expect(screen.getByText(`SIGN IN ?next=${encodeURIComponent("/apply/applications")}`)).toBeInTheDocument();
    expect(overview).not.toHaveBeenCalled();
  });

  it("greets by first name and states the re-apply period from the API", async () => {
    overview.mockResolvedValue(payload({ cooldown_months: 6 }));
    renderPage();
    expect(await screen.findByText("Apply for a programme")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Welcome back, Asha.");
    expect(screen.getByText(/each programme takes one application from you every 6 months/)).toBeInTheDocument();
  });

  it("open programmes link to their wizard", async () => {
    overview.mockResolvedValue(
      payload({ programmes: { tir: gate({ last_submitted_at: "2025-07-14T06:00:00Z" }), vip: gate(), rdi: gate() } }),
    );
    renderPage();
    await screen.findByText("Apply for a programme");
    expect(within(card("tir")).getByText("Open to you: your last application was on 14 Jul 2025.")).toBeInTheDocument();
    expect(within(card("tir")).getByRole("link", { name: "Start TIR application →" })).toHaveAttribute("href", "/apply?start=1");
    expect(within(card("vip")).getByText("Open to you.")).toBeInTheDocument();
    expect(within(card("vip")).getByRole("link", { name: "Start VIP application →" })).toHaveAttribute(
      "href",
      "/apply-sip?start=1",
    );
    expect(within(card("rdi")).getByRole("link", { name: "Apply through VIP →" })).toHaveAttribute(
      "href",
      "/apply-sip?start=1&rdi=1",
    );
  });

  it("a draft continues instead of starting", async () => {
    overview.mockResolvedValue(
      payload({ programmes: { tir: gate({ has_draft: true, draft_id: "d1" }), vip: gate(), rdi: gate() } }),
    );
    renderPage();
    await screen.findByText("Apply for a programme");
    expect(within(card("tir")).getByRole("link", { name: "Continue your draft →" })).toHaveAttribute("href", "/apply?start=1");
  });

  it("cooldown locks the programme with the date it reopens", async () => {
    const locked = gate({
      eligible: false,
      reason: "cooldown",
      next_eligible_at: "2027-02-02",
      last_submitted_at: "2026-10-02T06:30:00Z",
    });
    overview.mockResolvedValue(payload({ programmes: { tir: gate(), vip: locked, rdi: locked } }));
    renderPage();
    await screen.findByText("Apply for a programme");
    for (const [key, name] of [["vip", "Start VIP application"], ["rdi", "Apply through VIP"]]) {
      expect(
        within(card(key)).getByText("You can apply again from 02 Feb 2027 (4 months after 02 Oct 2026)."),
      ).toBeInTheDocument();
      expect(within(card(key)).getByRole("button", { name })).toBeDisabled();
      expect(within(card(key)).queryByRole("link")).toBeNull();
    }
  });

  it.each([
    ["active", {}, "Your TIR application is still being reviewed."],
    ["selected", {}, "You were selected for TIR."],
    ["closed", { intake_open: false }, "Applications open on 01 Mar 2027."],
  ])("%s locks the programme", async (reason, extra, text) => {
    overview.mockResolvedValue(
      payload({
        cohort: { year: 2027, state: "closed", next_opens_on: "2027-03-01" },
        programmes: { tir: gate({ eligible: false, reason, ...extra }), vip: gate(), rdi: gate() },
      }),
    );
    renderPage();
    await screen.findByText("Apply for a programme");
    expect(within(card("tir")).getByText(text)).toBeInTheDocument();
    expect(within(card("tir")).getByRole("button", { name: "Start TIR application" })).toBeDisabled();
  });

  it("closed intake without a reopening date", async () => {
    overview.mockResolvedValue(
      payload({ programmes: { tir: gate(), vip: gate({ intake_open: false, eligible: true }), rdi: gate({ intake_open: false }) } }),
    );
    renderPage();
    await screen.findByText("Apply for a programme");
    expect(within(card("vip")).getByText("Applications are closed right now.")).toBeInTheDocument();
    expect(within(card("vip")).getByRole("button", { name: "Start VIP application" })).toBeDisabled();
  });

  it("lists past applications with programme, RDI and status chips", async () => {
    overview.mockResolvedValue(
      payload({
        applications: [
          {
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
          },
          {
            id: "t1",
            track: "tir",
            effective_track: "tir",
            is_rdi: false,
            display_id: "TIR-25009",
            cohort_year: 2025,
            project_name: "Crop Disease Spotter",
            submitted_at: "2025-07-14T06:00:00Z",
            status: "under_review",
            status_label: "Under review",
            decided_at: null,
            has_feedback: false,
          },
        ],
      }),
    );
    renderPage();
    const vip = (await screen.findByText("Kisan Vision Field Kit")).closest(".ma-h");
    expect(within(vip).getByText("VIP")).toHaveClass("ma-tg", "sip");
    expect(within(vip).getByText("RDI")).toHaveClass("ma-tg", "rdi");
    expect(within(vip).getByText("Not selected")).toHaveClass("ma-st", "not_selected");
    expect(within(vip).getByText("VIP-26013 · Applications 2026 · submitted 02 Oct 2026")).toBeInTheDocument();
    expect(within(vip).getByRole("link", { name: "View application" })).toHaveAttribute("href", "/apply/applications/sip/s1");

    const tir = screen.getByText("Crop Disease Spotter").closest(".ma-h");
    expect(within(tir).getByText("TIR")).toHaveClass("ma-tg", "tir");
    expect(within(tir).queryByText("RDI")).toBeNull();
    expect(within(tir).getByText("Under review")).toHaveClass("ma-st", "under_review");
    expect(within(tir).getByText("TIR-25009 · Applications 2025 · submitted 14 Jul 2025")).toBeInTheDocument();
    // Newest first, as the API orders them.
    const rows = document.querySelectorAll(".ma-h h3");
    expect([...rows].map((r) => r.textContent)).toEqual(["Kisan Vision Field Kit", "Crop Disease Spotter"]);
  });

  it("a VIP application moved to TIR shows as TIR without RDI", async () => {
    overview.mockResolvedValue(
      payload({
        applications: [
          {
            id: "s2",
            track: "sip",
            effective_track: "tir",
            is_rdi: false,
            display_id: "SIP-26020",
            cohort_year: 2026,
            project_name: "Moved Project",
            submitted_at: "2026-05-02T06:30:00Z",
            status: "submitted",
            status_label: "Submitted",
          },
        ],
      }),
    );
    renderPage();
    const row = (await screen.findByText("Moved Project")).closest(".ma-h");
    expect(within(row).getByText("TIR")).toHaveClass("ma-tg", "tir");
    expect(within(row).queryByText("RDI")).toBeNull();
    expect(within(row).getByRole("link", { name: "View application" })).toHaveAttribute("href", "/apply/applications/sip/s2");
  });

  it("shows the empty state when nothing was sent", async () => {
    overview.mockResolvedValue(payload());
    renderPage();
    expect(await screen.findByText("You haven't sent us an application yet.")).toBeInTheDocument();
  });

  it("shows an error with a retry that refetches", async () => {
    overview.mockRejectedValueOnce(Object.assign(new Error("Network error"), { status: 0 }));
    overview.mockResolvedValueOnce(payload());
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't load your applications. Network error");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Apply for a programme")).toBeInTheDocument();
    expect(overview).toHaveBeenCalledTimes(2);
  });
});
