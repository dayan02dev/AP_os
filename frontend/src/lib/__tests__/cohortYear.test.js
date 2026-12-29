import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../api.js", () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

import { api } from "../api.js";
import {
  COHORT_YEAR_KEY, getEffectiveYear, getSelectedYear, resetCohortYear,
  setDefaultYear, setSelectedYear, withYear, cohortStateLabel, applicationsYearLabel,
} from "../cohortYear.js";
import { adminPlatformApi } from "../adminPlatformApi.js";
import { leadershipApi } from "../leadershipApi.js";
import { reviewerApi } from "../reviewerApi.js";
import { matchesQueueFilters, DEFAULT_QUEUE_FILTERS } from "../reviewerQueueFilters.js";

beforeEach(() => {
  vi.clearAllMocks();
  resetCohortYear();
});

describe("cohortYear store", () => {
  it("persists the picked year in sessionStorage under ap.cohortYear", () => {
    expect(COHORT_YEAR_KEY).toBe("ap.cohortYear");
    setSelectedYear(2026);
    expect(sessionStorage.getItem("ap.cohortYear")).toBe("2026");
    expect(getSelectedYear()).toBe(2026);
  });

  it("labels use the API default until a year is picked; API calls never send the default", () => {
    setDefaultYear(2027);
    expect(getEffectiveYear()).toBe(2027);
    expect(getSelectedYear()).toBeNull();
    expect(withYear({ track: "tir" })).toEqual({ track: "tir" });
    setSelectedYear(2026);
    expect(getEffectiveYear()).toBe(2026);
  });

  it("withYear adds the picked year but keeps an explicit one", () => {
    setSelectedYear(2026);
    expect(withYear({ status: "x" })).toEqual({ status: "x", year: 2026 });
    expect(withYear({ year: 2025 })).toEqual({ year: 2025 });
  });

  it("ignores garbage in storage", () => {
    sessionStorage.setItem("ap.cohortYear", "abc");
    expect(getSelectedYear()).toBeNull();
  });

  it("state + context labels", () => {
    expect(cohortStateLabel({ state: "open" })).toBe("open now");
    expect(cohortStateLabel({ state: "in_review" })).toBe("in review");
    expect(cohortStateLabel({ state: "closed", label: "closed" })).toBe("closed");
    expect(applicationsYearLabel(2027)).toBe("Applications 2027");
    expect(applicationsYearLabel(null)).toBe("");
  });
});

describe("year injection into staff API calls", () => {
  it("sends nothing when no year is picked", () => {
    adminPlatformApi.getStats();
    leadershipApi.getStats();
    reviewerApi.getQueue();
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      "/admin/platform/stats", "/leadership/stats", "/reviewer/queue",
    ]);
  });

  it("admin list / stats / batches / reviewers / rebalance / batch create carry the year", () => {
    setSelectedYear(2026);
    adminPlatformApi.getPipeline({ exclude_status: "rejected" });
    adminPlatformApi.getStats();
    adminPlatformApi.getBatches();
    adminPlatformApi.getReviewers();
    adminPlatformApi.getReviewerApplications("u1");
    adminPlatformApi.rebalance({ track: "tir" });
    adminPlatformApi.createBatch({ name: "B1" });
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      "/admin/platform/applications?exclude_status=rejected&year=2026",
      "/admin/platform/stats?year=2026",
      "/admin/platform/batches?year=2026",
      "/admin/platform/reviewers?year=2026",
      "/admin/platform/reviewers/u1/applications?year=2026",
    ]);
    expect(api.post).toHaveBeenCalledWith("/admin/platform/reviewers/rebalance", { track: "tir", year: 2026 });
    expect(api.post).toHaveBeenCalledWith("/admin/platform/batches", { name: "B1", cohort_year: 2026 });
  });

  it("leadership and reviewer reads carry the year", () => {
    setSelectedYear(2027);
    leadershipApi.getStats();
    leadershipApi.listApplications({ track: "rdi", limit: 50 });
    leadershipApi.getIndustryCategories();
    reviewerApi.getQueue();
    reviewerApi.getHistory();
    reviewerApi.listAssignments();
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      "/leadership/stats?year=2027",
      "/leadership/applications?track=rdi&limit=50&year=2027",
      "/leadership/industry-categories?year=2027",
      "/reviewer/queue?year=2027",
      "/reviewer/history?year=2027",
      "/reviewer/assignments?year=2027",
    ]);
  });

  it("by-id reads stay year-free", () => {
    setSelectedYear(2027);
    adminPlatformApi.getApplication("sip", "a1");
    leadershipApi.getApplication("a1");
    reviewerApi.getContent("sip", "a1");
    expect(api.get.mock.calls.map((c) => c[0])).toEqual([
      "/admin/platform/applications/sip/a1",
      "/leadership/applications/a1",
      "/reviewer/applications/sip/a1/content",
    ]);
  });
});

describe("reviewer queue RDI filter", () => {
  const f = { ...DEFAULT_QUEUE_FILTERS, track: "rdi" };
  it("keeps only is_rdi rows; RDI rows still match VIP", () => {
    const rdi = { track: "sip", is_rdi: true };
    const vip = { track: "sip", is_rdi: false };
    expect(matchesQueueFilters(rdi, f)).toBe(true);
    expect(matchesQueueFilters(vip, f)).toBe(false);
    expect(matchesQueueFilters(rdi, { ...f, track: "sip" })).toBe(true);
  });
});
