import { describe, expect, it } from "vitest";
import { PROGRAMMES, TIR_STEPS, VIP_STEPS, stepsFor } from "../spec.js";
import {
  MISSING,
  firstInvalidStep,
  parseMoney,
  patchFor,
  prefillFromCv,
  rowsTotalLabel,
  stepErrors,
  stepIndexFor,
  storableValues,
  valuesFromRow,
} from "../answers.js";

const step = (steps, slug) => steps.find((s) => s.slug === slug);
const words = (n) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");
const TIR_BASIC = step(TIR_STEPS, "basic");
const VIP_COMPANY = step(VIP_STEPS, "company");
const VIP_RDI = step(VIP_STEPS, "rdi");

const tirBasic = {
  basic_full_name: "Asha Rao",
  basic_phone: "+91 98765 43210",
  basic_email: "asha@example.com",
  basic_org: "IISc",
  basic_degree: "PhD",
  basic_has_team: "No — going solo for now",
  basic_incubator_association: "No",
  basic_hear_about: "Search engine",
};

describe("step checks", () => {
  it("asks every required question and only the ones that apply", () => {
    const errs = stepErrors(TIR_BASIC, {});
    expect(errs.basic_full_name).toBe(MISSING);
    expect(errs.basic_hear_about).toBe(MISSING);
    // Conditional questions are hidden until their trigger answer.
    expect(errs.basic_teammates).toBeUndefined();
    expect(errs.basic_incubator_details).toBeUndefined();
    expect(stepErrors(TIR_BASIC, tirBasic)).toEqual({});

    const withTeam = stepErrors(TIR_BASIC, { ...tirBasic, basic_has_team: "Yes — I have co-founders", basic_incubator_association: "Yes" });
    expect(withTeam.basic_teammates).toBe(MISSING);
    expect(withTeam.basic_incubator_details).toBe(MISSING);
  });

  it("checks emails, phones, links and the LinkedIn/GitHub hosts", () => {
    const errs = stepErrors(TIR_BASIC, { ...tirBasic, basic_email: "asha@", basic_phone: "12" });
    expect(errs.basic_email).toBe("Enter a valid email address.");
    expect(errs.basic_phone).toBe("Enter a valid phone number.");

    const profile = step(TIR_STEPS, "profile");
    const cv = { name: "cv.pdf", size: 10, resume_id: "r1" };
    expect(stepErrors(profile, { cv, linkedin_url: "linkedin.com/in/asha", github_url: "github.com/asha" })).toEqual({});
    expect(stepErrors(profile, { cv, linkedin_url: "example.com/asha" }).linkedin_url).toMatch(/LinkedIn profile link/);
    expect(stepErrors(profile, { cv, linkedin_url: "not a link" }).linkedin_url).toBe("Enter a valid link, starting with https://");
    // VIP asks for LinkedIn; TIR doesn't.
    expect(stepErrors(step(VIP_STEPS, "profile"), { cv }).linkedin_url).toBe(MISSING);
    expect(stepErrors(profile, { cv }).linkedin_url).toBeUndefined();
  });

  it("enforces the word minimum and character limit the hints state", () => {
    const problem = step(TIR_STEPS, "problem");
    const short = stepErrors(problem, { problem_describe: words(79), problem_defined: "Yes" });
    expect(short.problem_describe).toBe("Write at least 80 words (now 79).");
    expect(stepErrors(problem, { problem_describe: words(80), problem_defined: "Yes" })).toEqual({});
    const long = stepErrors(problem, { problem_describe: `${words(80)} ${"x".repeat(2000)}`, problem_defined: "Yes" });
    expect(long.problem_describe).toMatch(/under 2,000 characters/);
    // Optional answers with a limit only check the limit.
    const solution = step(TIR_STEPS, "solution");
    expect(stepErrors(solution, { solution_describe: words(80), solution_core_tech: words(60) })).toEqual({});
  });

  it("shows the technical hurdles question once the stage is past 'Still exploring'", () => {
    const roadmap = step(TIR_STEPS, "roadmap");
    const base = { execution_milestone: words(60), execution_infrastructure: words(25) };
    expect(stepErrors(roadmap, { ...base, solution_stage: "Still exploring" })).toEqual({});
    expect(stepErrors(roadmap, { ...base, solution_stage: "Prototype built" }).execution_will_break).toBe(MISSING);
  });

  it("checks the co-founder lines", () => {
    const v = { ...tirBasic, basic_has_team: "Yes — I have co-founders" };
    expect(stepErrors(TIR_BASIC, { ...v, basic_teammates: "Ravi, 9876543210, IISc, ravi@x.in" })).toEqual({});
    expect(stepErrors(TIR_BASIC, { ...v, basic_teammates: "Ravi, 98765" }).basic_teammates).toMatch(/one line: name, phone/);
    const four = Array.from({ length: 4 }, (_, i) => `P${i}, 9876543210, Org, p${i}@x.in`).join("\n");
    expect(stepErrors(TIR_BASIC, { ...v, basic_teammates: four }).basic_teammates).toBe("Add up to 3 people.");
  });

  it("checks the password and its confirmation", () => {
    const login = step(TIR_STEPS, "login");
    const v = { login_email: "asha@example.com" };
    expect(stepErrors(login, { ...v, password: "Ab1!", password2: "Ab1!" }).password).toBe("Use at least 8 characters.");
    expect(stepErrors(login, { ...v, password: "Abcdefg1!", password2: "Abcdefg1?" }).password2).toBe("The two passwords do not match.");
    expect(stepErrors(login, { ...v, password: "Abcdefg1!", password2: "Abcdefg1!" })).toEqual({});
  });

  it("asks for files lost to a reload again", () => {
    const profile = step(TIR_STEPS, "profile");
    expect(stepErrors(profile, { cv: { name: "cv.pdf", size: 9, missing: true } }).cv).toMatch(/Attach this file again/);
  });

  it("finds the first step that still needs answers", () => {
    const steps = stepsFor(PROGRAMMES.tir, { signedIn: true });
    expect(firstInvalidStep(steps, { cv: { name: "cv.pdf" } }).index).toBe(1);
  });
});

describe("rows tables", () => {
  const capVals = { basic_org: "Acme", sip_incorporated: "Not yet — we're still pre-incorporation", basic_incubator_association: "No" };

  it("totals the cap table and warns about what isn't allocated", () => {
    expect(rowsTotalLabel([{ amount: "60" }, { amount: "25.5" }], "%")).toBe("85.5% — 14.5% unallocated");
    expect(rowsTotalLabel([{ amount: "60" }, { amount: "40" }], "%")).toBe("100%");
    expect(rowsTotalLabel([{ amount: "70" }, { amount: "40" }], "%")).toBe("110% — over 100%");
    // Under 100% is allowed (directional), over 100% is not.
    const under = [{ name: "Asha", amount: "60", mode: "Founder" }];
    expect(stepErrors(VIP_COMPANY, { ...capVals, sip_founders: under })).toEqual({});
    const over = [...under, { name: "Ravi", amount: "50", mode: "Co-founder" }];
    expect(stepErrors(VIP_COMPANY, { ...capVals, sip_founders: over }).sip_founders).toBe("The shares add up to more than 100%.");
    const partial = [{ name: "Asha", amount: "60", mode: "" }];
    expect(stepErrors(VIP_COMPANY, { ...capVals, sip_founders: partial }).sip_founders).toMatch(/Fill in every line/);
  });

  it("totals investor money in rupees", () => {
    const rows = [
      { name: "Fund A", amount: "50,00,000", mode: "Equity" },
      { name: "Fund B", amount: "5,00,000", mode: "Debt" },
    ];
    expect(rowsTotalLabel(rows, "₹")).toBe("₹55,00,000");
    expect(rowsTotalLabel([{ amount: "" }], "₹")).toBe("—");
    expect(parseMoney("5,00,00,000")).toBe(50000000);
    expect(parseMoney("12.5")).toBeNull();
  });

  it("asks the RDI questions only when applying for RDI", () => {
    expect(stepErrors(VIP_RDI, { rdi_apply: "No" })).toEqual({});
    const yes = stepErrors(VIP_RDI, { rdi_apply: "Yes" });
    expect(Object.keys(yes).sort()).toEqual(["rdi_private_capital", "rdi_project_file", "rdi_total_raise", "rdi_valuation"]);
    const capital = stepErrors(VIP_RDI, { rdi_apply: "Yes", rdi_private_capital: "Yes", rdi_total_raise: "0", rdi_valuation: "abc" });
    expect(capital.rdi_investors).toBe(MISSING);
    expect(capital.rdi_total_raise).toMatch(/amount in rupees/);
    expect(capital.rdi_valuation).toMatch(/amount in rupees/);
  });
});

describe("saving answers", () => {
  it("maps answers to DB columns and clears hidden ones", () => {
    const values = {
      basic_org: " Acme Robotics ",
      sip_incorporated: "Not yet — we're still pre-incorporation",
      sip_trl: "TRL 4 — lab-validated prototype",
      basic_dpiit_registered: "Yes — DPIIT recognised",
      basic_dpiit_recognition_number: "DIPP1",
      sip_founders: [
        { name: "Asha", amount: "60", mode: "Founder" },
        { name: "", amount: "", mode: "" },
      ],
      basic_incubator_association: "No",
      basic_incubator_details: "old answer",
    };
    expect(patchFor([VIP_COMPANY], values)).toEqual({
      basic_org: "Acme Robotics",
      sip_incorporated: "Not yet — we're still pre-incorporation",
      sip_trl: null,
      basic_dpiit_registered: null,
      basic_dpiit_recognition_number: null,
      basic_dpiit_recognition_date: null,
      sip_founders: [{ id: "1", name: "Asha", share: 60, type: "Founder" }],
      basic_incubator_association: "No",
      basic_incubator_details: null,
    });
  });

  it("saves RDI money, investors and links in their stored shapes", () => {
    const patch = patchFor([VIP_RDI], {
      rdi_apply: "Yes",
      rdi_private_capital: "Yes",
      rdi_investors: [{ name: "Fund A", amount: "50,00,000", mode: "CCPS" }],
      rdi_total_raise: "5,00,00,000",
      rdi_valuation: "40,00,00,000",
    });
    expect(patch).toEqual({
      rdi_apply: "Yes",
      rdi_private_capital: "Yes",
      rdi_investors: [{ name: "Fund A", amount_inr: 5000000, mode: "CCPS" }],
      rdi_total_raise: 50000000,
      rdi_valuation: 400000000,
    });
    expect(patchFor([VIP_RDI], { rdi_apply: "No", rdi_total_raise: "5", rdi_investors: [{ name: "x" }] })).toEqual({
      rdi_apply: "No",
      rdi_private_capital: null,
      rdi_investors: [],
      rdi_total_raise: null,
      rdi_valuation: null,
    });
    const profile = patchFor([step(TIR_STEPS, "profile")], { linkedin_url: "linkedin.com/in/asha", github_url: "" });
    expect(profile).toEqual({ linkedin_url: "https://linkedin.com/in/asha", github_url: null });
  });

  it("never sends login fields or attachments", () => {
    const patch = patchFor(TIR_STEPS, { password: "x", login_email: "a@b.co", cv: { name: "cv.pdf" }, evidence_files: [{ name: "a" }] });
    for (const k of ["password", "password2", "login_email", "cv", "evidence_files"]) expect(patch).not.toHaveProperty(k);
    expect(patch.declaration_newsletter).toBe(false);
  });

  it("round-trips a saved row into the wizard", () => {
    const row = {
      basic_teammates: [{ id: "1", fullName: "Ravi", phone: "98", org: "IISc, Bangalore", email: "r@x.in" }],
      basic_dpiit_registered: "Yes — we're DPIIT recognised",
      sip_founders: [{ id: "1", name: "Asha", share: 60, type: "Founder" }],
      rdi_investors: [{ name: "Fund A", amount_inr: 5000000, mode: "Equity" }],
      rdi_total_raise: 50000000,
      sip_pitch_deck: { file_uuid: "u1", name: "deck.pdf", size: 10 },
      sip_patents_files: [],
      declaration_truthful: true,
      problem_describe: null,
    };
    const v = valuesFromRow(VIP_STEPS, row);
    expect(v.basic_teammates).toBe("Ravi, 98, IISc, Bangalore, r@x.in");
    expect(v.basic_dpiit_registered).toBe("Yes — DPIIT recognised");
    expect(v.sip_founders).toEqual([{ name: "Asha", amount: "60", mode: "Founder" }]);
    expect(v.rdi_investors).toEqual([{ name: "Fund A", amount: "50,00,000", mode: "Equity" }]);
    expect(v.rdi_total_raise).toBe("5,00,00,000");
    expect(v.sip_pitch_deck.name).toBe("deck.pdf");
    expect(v).not.toHaveProperty("sip_patents_files");
    expect(v).not.toHaveProperty("problem_describe");
    expect(v.declaration_truthful).toBe(true);
    expect(patchFor([step(VIP_STEPS, "basic")], { ...v, basic_has_team: "Yes — I have co-founders" }).basic_teammates).toEqual([
      { id: "1", fullName: "Ravi", phone: "98", org: "IISc, Bangalore", email: "r@x.in", inviteSent: false },
    ]);
    expect(stepIndexFor(VIP_STEPS, "rdi")).toBe(6);
    expect(stepIndexFor(VIP_STEPS, "unknown")).toBe(0);
  });

  it("keeps only file names in the browser copy", () => {
    const file = new File(["x"], "cv.pdf");
    const out = storableValues({ cv: { name: "cv.pdf", size: 1, file }, evidence_files: [{ name: "a.pdf", size: 2, file }], password: "secret" });
    expect(out.cv).toEqual({ name: "cv.pdf", size: 1, missing: true });
    expect(out.evidence_files).toEqual([{ name: "a.pdf", size: 2, missing: true }]);
    expect(out).not.toHaveProperty("password");
  });
});

describe("CV pre-fill", () => {
  it("fills only empty answers, with the highest degree", () => {
    const parsed = {
      full_name: "Asha Rao",
      email: "asha@example.com",
      phone: "+91 90000 00000",
      work_experience: [{ company: "IISc" }],
      education: [{ degree: "B.Tech" }, { degree: "M.Tech", field: "Robotics" }],
      linkedin_url: "linkedin.com/in/asha",
    };
    const out = prefillFromCv({ basic_full_name: "Dr. Asha" }, parsed, ["basic_full_name", "basic_email", "basic_org", "basic_degree", "linkedin_url"]);
    expect(out).toEqual({
      basic_full_name: "Dr. Asha",
      basic_email: "asha@example.com",
      basic_org: "IISc",
      basic_degree: "Master's Degree",
      linkedin_url: "linkedin.com/in/asha",
    });
  });
});

describe("steps per applicant", () => {
  it("drops the login step and passwords once signed in, and the RDI step when RDI is off", () => {
    expect(stepsFor(PROGRAMMES.tir, { signedIn: false }).length).toBe(8);
    expect(stepsFor(PROGRAMMES.tir, { signedIn: true }).map((s) => s.slug)).not.toContain("login");
    const vip = stepsFor(PROGRAMMES.sip, { signedIn: true });
    expect(vip.length).toBe(9);
    const basic = vip.find((s) => s.slug === "basic");
    expect(basic.fields.map((f) => f.key)).not.toContain("password");
    expect(basic.fields.find((f) => f.key === "basic_email").readOnly).toBe(true);
    expect(stepsFor(PROGRAMMES.sip, { signedIn: false, rdi: false }).length).toBe(8);
  });
});
