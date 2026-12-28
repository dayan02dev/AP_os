import { describe, expect, it } from "vitest";
import { TRACKS, stepErrors } from "../tracks.js";
import { careersSteps } from "../careersProfile.js";
import { vendorBody } from "../vendorSubmit.js";

const vendorStep = (name) => TRACKS.vendor.steps.find((s) => s.name === name);

describe("sign-up step validation", () => {
  it("requires GSTIN and its certificate only when GST-registered", () => {
    const step = vendorStep("PAN, GST & incorporation");
    const base = { pan: "ABCDE1234F", doc_pan_card: { size: 10 }, doc_incorporation_certificate: { size: 10 } };
    expect(stepErrors(step, { ...base, gst_registration: "not_registered" })).toEqual({});
    const errs = stepErrors(step, { ...base, gst_registration: "regular" });
    expect(Object.keys(errs).sort()).toEqual(["doc_gst_certificate", "gstin"]);
  });

  it("rejects a malformed PAN, mismatched account numbers and a weak password", () => {
    expect(stepErrors(vendorStep("PAN, GST & incorporation"), { pan: "12345" }).pan).toMatch(/valid PAN/);
    const bank = stepErrors(vendorStep("Bank details"), { bank_account_number: "123456789", bank_account_number2: "123456780" });
    expect(bank.bank_account_number2).toMatch(/don't match/);
    const login = stepErrors(TRACKS.vendor.steps.at(-1), { login_email: "a@b.co", password: "password1", password2: "password1" });
    expect(login.password).toBeTruthy();
  });

  it("rejects a file over the size limit", () => {
    const step = vendorStep("Bank details");
    const errs = stepErrors(step, { doc_cancelled_cheque: { size: 6 * 1024 * 1024 } });
    expect(errs.doc_cancelled_cheque).toMatch(/larger than 5MB/);
  });
});

describe("vendor registration body", () => {
  it("drops GSTIN and Udyam when not registered, and carries the extra fields", () => {
    const body = vendorBody({
      gst_registration: "not_registered",
      gstin: "29ABCDE1234F1Z5",
      msme_registered: "no",
      msme_udyam: "UDYAM-KR-03-0012345",
      msme_category: "small",
      vendor_type: "manufacturer",
      bank_account_type: "savings",
      bank_branch: "  ",
      pan: "abcde 1234f",
      decl_dpdp: true,
    });
    expect(body.gstin).toBeNull();
    expect(body.msme_udyam).toBeNull();
    expect(body.pan).toBe("ABCDE1234F");
    expect(body.extra).toEqual({
      vendor_type: "manufacturer",
      gst_registration: "not_registered",
      bank_account_type: "savings",
      msme_registered: false,
      decl_dpdp: true,
    });
  });
});

describe("careers profile steps", () => {
  it("maps the remote preference to work modes and the job type to a list", () => {
    const s = careersSteps({ remote: "flex", job_type: "internship", expected_ctc: "12", current_ctc: "" });
    expect(s[2].workModes).toEqual(["on_site", "hybrid", "remote_india"]);
    expect(s[3].jobTypes).toEqual(["internship"]);
    expect(s[5]).toEqual({ expectedCtc: 12 });
  });
});
