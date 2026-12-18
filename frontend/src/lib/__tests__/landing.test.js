import { describe, expect, it } from "vitest";
import { JURY_PORTAL_ENABLED, canOpenNext, landingPathFor } from "../landing.js";

describe("landingPathFor — Jury Portal closed for this round", () => {
  it("the flag is off", () => {
    expect(JURY_PORTAL_ENABLED).toBe(false);
  });

  it("a jury-only account falls through to /apply, never /jury", () => {
    expect(landingPathFor(["jury"])).toBe("/apply");
  });

  it("jury alongside another staff role lands on that portal", () => {
    expect(landingPathFor(["jury", "reviewer"])).toBe("/reviewer");
    expect(landingPathFor(["jury", "admin"])).toBe("/admin");
  });

  it("keeps the existing priority for everyone else", () => {
    expect(landingPathFor(["admin", "leadership"])).toBe("/leadership");
    expect(landingPathFor([])).toBe("/apply");
    expect(landingPathFor(undefined)).toBe("/apply");
  });
});

describe("landingPathFor / canOpenNext — tender portal", () => {
  it("a vendor lands on /vendor, not the applicant wizard", () => {
    expect(landingPathFor(["vendor"])).toBe("/vendor");
    expect(landingPathFor(["applicant", "vendor"])).toBe("/vendor");
  });

  it("a tender_admin-only account lands on /tender-admin", () => {
    expect(landingPathFor(["tender_admin"])).toBe("/tender-admin");
  });

  it("staff portals still come first for an account that also holds tender_admin", () => {
    expect(landingPathFor(["leadership", "reviewer", "admin", "tender_admin"])).toBe("/leadership");
    expect(landingPathFor(["reviewer", "tender_admin"])).toBe("/reviewer");
  });

  it("honours a tender-portal ?next= only for the account that can open it", () => {
    expect(canOpenNext(["vendor"], "/vendor/tenders/t-1")).toBe(true);
    expect(canOpenNext(["tender_admin"], "/tender-admin/vendors/v-1")).toBe(true);
    expect(canOpenNext(["applicant"], "/vendor/tenders/t-1")).toBe(false);
    expect(canOpenNext(["vendor"], "/tender-admin")).toBe(false);
    expect(canOpenNext(["leadership", "admin"], "/tender-admin")).toBe(false);
  });
});
