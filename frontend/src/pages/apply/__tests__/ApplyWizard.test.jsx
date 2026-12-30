import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "../../../lib/api.js";

const calls = [];
const api = vi.hoisted(() => ({
  applicantOverview: vi.fn(),
  applyCvToDraft: vi.fn(),
  getCv: vi.fn(),
  getDraft: vi.fn(),
  parseCvPreview: vi.fn(),
  removeAttachment: vi.fn(),
  saveDraft: vi.fn(),
  submitDraft: vi.fn(),
  uploadAttachment: vi.fn(),
  uploadCv: vi.fn(),
  uploadRdiProjectFile: vi.fn(),
}));
const authLib = vi.hoisted(() => ({ signupOptions: vi.fn() }));
const auth = vi.hoisted(() => ({ current: null }));

vi.mock("../../../lib/applicationsApi.js", () => api);
vi.mock("../../../lib/auth.js", () => authLib);
vi.mock("../../../hooks/useAuth.jsx", () => ({ useAuth: () => auth.current }));

import ApplyWizard from "../ApplyWizard.jsx";

const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const OPEN = { tir_open: true, sip_open: true, cohort_year: 2027, next_opens_on: null, reapply_cooldown_months: 4, features: { rdi: true } };
const track = (name, impl) =>
  vi.fn(async (...args) => {
    calls.push(name);
    return impl ? impl(...args) : undefined;
  });

function setAuth(user) {
  auth.current = {
    user,
    loading: false,
    requestOtp: track("requestOtp"),
    verifyOtp: track("verifyOtp", () => ({ email: "asha@example.com", password_set: false })),
    setPassword: track("setPassword"),
    signInWithPassword: track("signInWithPassword", () => ({ email: "asha@example.com" })),
  };
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/apply" element={<ApplyWizard track="tir" />} />
        <Route path="/apply-sip" element={<ApplyWizard track="sip" />} />
        <Route path="/apply/applications" element={<p>MY APPLICATIONS</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const cvFile = () => new File(["%PDF-1.4"], "asha-cv.pdf", { type: "application/pdf" });
const continueBtn = () => screen.getByRole("button", { name: /^(Continue|Submit application|Create my account|Confirm and submit)/ });
const pdf = (name) => new File(["%PDF-1.4"], name, { type: "application/pdf" });

// A TIR draft with every required answer, as GET /applications/me returns it.
const FULL_TIR_ROW = {
  id: "app-1",
  resume_file_id: "r1",
  basic_full_name: "Asha Rao",
  basic_phone: "+91 98765 43210",
  basic_email: "asha@example.com",
  basic_org: "IISc",
  basic_degree: "PhD",
  basic_has_team: "No — going solo for now",
  basic_incubator_association: "No",
  basic_hear_about: "Search engine",
  problem_describe: words(80),
  problem_defined: "Yes",
  solution_describe: words(80),
  solution_core_tech: words(60),
  solution_stage: "Still exploring",
  execution_milestone: words(60),
  execution_infrastructure: words(25),
};

beforeEach(() => {
  calls.length = 0;
  authLib.signupOptions.mockImplementation(async () => OPEN);
  api.applicantOverview.mockImplementation(async () => ({ applications: [], programmes: { tir: { eligible: true }, vip: { eligible: true } } }));
  api.getCv.mockImplementation(async () => ({ id: "r1", original_filename: "asha-cv.pdf", file_size_bytes: 1000 }));
  api.getDraft.mockImplementation(track("getDraft", () => ({ id: "app-1" })));
  api.saveDraft.mockImplementation(track("saveDraft", () => ({ id: "app-1" })));
  api.uploadCv.mockImplementation(track("uploadCv", () => ({ resume_id: "r9", original_filename: "asha-cv.pdf", parse_status: "completed" })));
  api.applyCvToDraft.mockImplementation(track("applyCvToDraft", () => ({ applied_fields: [] })));
  api.submitDraft.mockImplementation(track("submitDraft", () => ({ ok: true, display_id: "TIR-27340", cohort_year: 2027 })));
  api.parseCvPreview.mockImplementation(
    track("parseCvPreview", () => ({
      parsed: { full_name: "Asha Rao", email: "asha@example.com", phone: "+91 98765 43210", education: [{ degree: "PhD" }] },
    })),
  );
});

// Every VIP answer except the files and the password (never kept in the browser).
const VIP_ANSWERS = {
  linkedin_url: "linkedin.com/in/asha",
  basic_full_name: "Asha Rao",
  basic_phone: "+91 98765 43210",
  basic_email: "asha@example.com",
  basic_degree: "PhD",
  basic_has_team: "No — going solo for now",
  basic_org: "Krishi Labs Pvt Ltd",
  sip_incorporated: "Yes — Pvt Ltd, registered in India",
  sip_trl: "TRL 4 — lab-validated prototype",
  basic_dpiit_registered: "Not yet",
  sip_founders: [{ name: "Asha Rao", amount: "100", mode: "Founder" }],
  basic_incubator_association: "No",
  problem_describe: words(80),
  solution_describe: words(80),
  solution_core_tech: words(60),
  sip_traction: "Paying pilots — customers have paid for early access",
  sip_traction_details: words(40),
  execution_will_break: words(30),
  execution_milestone: words(60),
  execution_infrastructure: words(25),
  rdi_apply: "No",
  declaration_truthful: true,
  declaration_ref_checks: true,
  declaration_terms: true,
};

describe("anonymous VIP applicant", () => {
  it("pre-fills from the CV and moves on from Basic details without creating the account", async () => {
    setAuth(null);
    const user = userEvent.setup();
    renderAt("/apply-sip");
    await screen.findByText("Let's start with the easy part.");

    await user.upload(document.getElementById("ap-sip-cv"), cvFile());
    await waitFor(() => expect(api.parseCvPreview).toHaveBeenCalled());
    await user.type(document.getElementById("ap-sip-linkedin_url"), "linkedin.com/in/asha");
    await user.click(continueBtn());

    await screen.findByText("Basic details and your login.");
    expect(document.getElementById("ap-sip-basic_full_name")).toHaveValue("Asha Rao");
    expect(document.getElementById("ap-sip-basic_email")).toHaveValue("asha@example.com");
    await user.type(document.getElementById("ap-sip-password"), "Abcdefg1!");
    await user.type(document.getElementById("ap-sip-password2"), "Abcdefg1!");
    await user.click(screen.getByRole("button", { name: /No — going solo for now/ }));
    await user.click(continueBtn());

    await screen.findByText("Your company.");
    expect(calls).toEqual(["parseCvPreview"]);
    expect(auth.current.requestOtp).not.toHaveBeenCalled();
    expect(api.saveDraft).not.toHaveBeenCalled();
  });

  it("creates the account on the last step, then saves, uploads and submits in order", async () => {
    setAuth(null);
    api.submitDraft.mockImplementation(track("submitDraft", () => ({ ok: true, display_id: "SIP-27001", cohort_year: 2027 })));
    api.uploadAttachment.mockImplementation(track("uploadAttachment", () => ({ name: "deck.pdf", size: 8, file_uuid: "f1" })));
    localStorage.setItem("ap.apply.sip", JSON.stringify({ values: VIP_ANSWERS, step: 1, furthest: 9 }));
    const user = userEvent.setup();
    renderAt("/apply-sip");
    await screen.findByText("Let's start with the easy part.");
    await user.upload(document.getElementById("ap-sip-cv"), cvFile());

    // The password isn't kept in the browser: Create my account sends the applicant back for it.
    await user.click(screen.getByRole("button", { name: /Evidence/ }));
    await user.upload(await screen.findByLabelText(/pitch deck/i, { selector: "input" }), pdf("deck.pdf"));
    await user.click(screen.getByRole("button", { name: /Declaration/ }));
    await user.click(await screen.findByRole("button", { name: /Create my account/ }));
    await screen.findByText("Basic details and your login.");
    expect(auth.current.requestOtp).not.toHaveBeenCalled();
    await user.type(document.getElementById("ap-sip-password"), "Abcdefg1!");
    await user.type(document.getElementById("ap-sip-password2"), "Abcdefg1!");
    await user.click(screen.getByRole("button", { name: /Declaration/ }));

    await user.click(await screen.findByRole("button", { name: /Create my account/ }));
    await waitFor(() => expect(auth.current.requestOtp).toHaveBeenCalledWith("asha@example.com", "sip"));
    await user.type(await screen.findByLabelText(/Check your inbox/), "123456");
    await user.click(screen.getByRole("button", { name: /Confirm and submit/ }));

    await screen.findByText("Application received.");
    expect(screen.getByText("Account created")).toBeInTheDocument();
    expect(calls).toEqual([
      "parseCvPreview",
      "requestOtp",
      "verifyOtp",
      "setPassword",
      "signInWithPassword",
      "getDraft",
      "saveDraft",
      "uploadCv",
      "saveDraft",
      "applyCvToDraft",
      "uploadAttachment",
      "submitDraft",
    ]);
    const patch = api.saveDraft.mock.calls[0][1];
    expect(patch).toMatchObject({
      basic_full_name: "Asha Rao",
      basic_email: "asha@example.com",
      linkedin_url: "https://linkedin.com/in/asha",
      rdi_apply: "No",
      current_section: "declaration",
    });
    expect(patch).not.toHaveProperty("password");
    expect(localStorage.getItem("ap.apply.sip")).toBeNull();
  });

  it("keeps answers in this browser until the account exists", async () => {
    setAuth(null);
    const user = userEvent.setup();
    renderAt("/apply-sip");
    await screen.findByText("Let's start with the easy part.");
    await user.type(document.getElementById("ap-sip-github_url"), "github.com/asha");
    await waitFor(() => expect(JSON.parse(localStorage.getItem("ap.apply.sip")).values.github_url).toBe("github.com/asha"));
    expect(api.saveDraft).not.toHaveBeenCalled();
  });
});

describe("anonymous TIR applicant", () => {
  it("signs an existing account in with the code (password kept) and submits", async () => {
    setAuth(null);
    auth.current.verifyOtp = track("verifyOtp", () => ({ email: "asha@example.com", password_set: true }));
    const { resume_file_id: _r, id: _i, ...answers } = FULL_TIR_ROW;
    localStorage.setItem(
      "ap.apply.tir",
      JSON.stringify({ values: { ...answers, declaration_truthful: true, declaration_ref_checks: true, declaration_terms: true }, step: 1, furthest: 8 }),
    );
    const user = userEvent.setup();
    renderAt("/apply");
    await screen.findByText("Let's start with the easy part.");
    await user.upload(document.getElementById("ap-tir-cv"), cvFile());
    await user.click(screen.getByRole("button", { name: /Your login/ }));

    await screen.findByText("Set up your sign-in.");
    expect(document.getElementById("ap-tir-login_email")).toHaveValue("asha@example.com");
    expect(document.getElementById("ap-tir-login_email")).toHaveAttribute("readonly");
    await user.type(document.getElementById("ap-tir-password"), "Abcdefg1!");
    await user.type(document.getElementById("ap-tir-password2"), "Abcdefg1!");
    await user.click(screen.getByRole("button", { name: /Create my account/ }));
    await waitFor(() => expect(auth.current.requestOtp).toHaveBeenCalledWith("asha@example.com", "tir"));
    await user.type(await screen.findByLabelText(/Check your inbox/), "123456");
    await user.click(screen.getByRole("button", { name: /Confirm and submit/ }));

    await screen.findByText("Welcome, innovator.");
    expect(screen.getByText("Account created")).toBeInTheDocument();
    expect(
      screen.getByText("The TIR team will review your registration and get in touch about the next cohort. Sign in any time to finish your proposal."),
    ).toBeInTheDocument();
    const panel = screen.getByText("Welcome, innovator.").closest(".sg-done");
    expect(within(panel).getByRole("link", { name: /Sign in/ })).toHaveAttribute("href", "/apply/applications");
    expect(within(panel).getByRole("link", { name: "About TIR" })).toBeInTheDocument();
    expect(calls).toEqual([
      "parseCvPreview",
      "requestOtp",
      "verifyOtp",
      "getDraft",
      "saveDraft",
      "uploadCv",
      "saveDraft",
      "applyCvToDraft",
      "submitDraft",
    ]);
    expect(auth.current.setPassword).not.toHaveBeenCalled();
    const patch = api.saveDraft.mock.calls[0][1];
    expect(patch).toMatchObject({ basic_hear_about: "Search engine", problem_defined: "Yes", execution_will_break: null, current_section: "declaration" });
  });
});

describe("signed-in applicant", () => {
  it("resumes the draft at its saved step and saves each step", async () => {
    setAuth({ email: "asha@example.com" });
    api.getDraft.mockImplementation(track("getDraft", () => ({ ...FULL_TIR_ROW, problem_defined: null, current_section: "problem" })));
    const user = userEvent.setup();
    renderAt("/apply");
    await screen.findByText("What problem do you want to solve passionately?");
    expect(document.getElementById("ap-tir-problem_describe")).toHaveValue(words(80));
    expect(screen.queryByText("Your login")).not.toBeInTheDocument();
    expect(screen.getByText(/Step 3 of 7/, { selector: ".sg-kicker" })).toBeInTheDocument();

    await user.click(continueBtn());
    expect(await screen.findByText("Please answer this question.")).toBeInTheDocument();
    expect(api.saveDraft).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Yes" }));
    await user.click(continueBtn());
    await screen.findByText("What's your solution and technology?");
    expect(api.saveDraft).toHaveBeenCalledWith("tir", { problem_describe: words(80), problem_defined: "Yes", current_section: "solution" });
  });

  it("uses the account email, locked", async () => {
    setAuth({ email: "me@account.in" });
    api.getDraft.mockImplementation(track("getDraft", () => ({ ...FULL_TIR_ROW, current_section: "basic" })));
    renderAt("/apply");
    await screen.findByText("Basic details.");
    const email = document.getElementById("ap-tir-basic_email");
    expect(email).toHaveValue("me@account.in");
    expect(email).toHaveAttribute("readonly");
  });

  it("opens the step of a field the submit check rejected", async () => {
    setAuth({ email: "asha@example.com" });
    api.getDraft.mockImplementation(track("getDraft", () => ({ ...FULL_TIR_ROW, current_section: "declaration" })));
    api.submitDraft.mockImplementation(async () => {
      throw new ApiError({ status: 422, code: "incomplete", details: { code: "incomplete", fields: { solution_core_tech: "Write at least 60 words." } } });
    });
    const user = userEvent.setup();
    renderAt("/apply");
    await screen.findByText("A few confirmations.");
    for (const label of [/true and relevant/, /reference checks/, /program terms/]) await user.click(screen.getByLabelText(label));
    await user.click(screen.getByRole("button", { name: /Submit application/ }));
    await screen.findByText("What's your solution and technology?");
    expect(screen.getByText("Write at least 60 words.")).toBeInTheDocument();
  });

  it("sends an applicant with a submission to My applications, unless starting a new one", async () => {
    setAuth({ email: "asha@example.com" });
    api.applicantOverview.mockImplementation(async () => ({ applications: [{ id: "a1" }], programmes: { tir: { eligible: true } } }));
    const { unmount } = renderAt("/apply");
    await screen.findByText("MY APPLICATIONS");
    expect(api.getDraft).not.toHaveBeenCalled();
    unmount();

    renderAt("/apply?start=1");
    await screen.findByText("Let's start with the easy part.");
    expect(api.getDraft).toHaveBeenCalledWith("tir");
  });
});

describe("closed and locked", () => {
  it("shows the closed card with the next opening date", async () => {
    setAuth(null);
    authLib.signupOptions.mockImplementation(async () => ({ ...OPEN, tir_open: false, next_opens_on: "2027-03-15" }));
    renderAt("/apply");
    await screen.findByText("Applications are closed right now.");
    expect(screen.getByText(/opens on 15 March 2027/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Sign in →/ })).toBeInTheDocument();
    expect(api.getDraft).not.toHaveBeenCalled();
  });

  it("offers past applications to a signed-in applicant when closed", async () => {
    setAuth({ email: "asha@example.com" });
    authLib.signupOptions.mockImplementation(async () => ({ ...OPEN, sip_open: false }));
    renderAt("/apply-sip");
    await screen.findByText("Applications are closed right now.");
    expect(screen.getByRole("link", { name: /View my past applications/ })).toHaveAttribute("href", "/apply/applications");
  });

  it("shows the locked card when the draft can't be started", async () => {
    setAuth({ email: "asha@example.com" });
    api.applicantOverview.mockImplementation(async () => {
      throw new ApiError({ status: 404, code: "http_404" });
    });
    api.getDraft.mockImplementation(async () => {
      throw new ApiError({
        status: 403,
        code: "reapply_locked",
        details: { code: "reapply_locked", reason: "cooldown", next_eligible_at: "2027-04-12" },
      });
    });
    renderAt("/apply");
    const card = (await screen.findByText("You can apply to TIR again from 12 April 2027.")).closest(".sg-card");
    expect(within(card).getByText(/one application from you every 4 months/)).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: /My applications/ })).toHaveAttribute("href", "/apply/applications");
  });

  it("shows the locked card when the overview says not eligible", async () => {
    setAuth({ email: "asha@example.com" });
    api.applicantOverview.mockImplementation(async () => ({
      applications: [],
      programmes: { vip: { eligible: false, reason: "active", next_eligible_at: null } },
    }));
    renderAt("/apply-sip?start=1");
    await screen.findByText("You already have a VIP application in progress.");
    expect(api.getDraft).not.toHaveBeenCalled();
  });
});
