import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor, act } from "@testing-library/react";

vi.mock("../../lib/api.js", () => ({
  api: {
    get: vi.fn(() => Promise.resolve({ applications: [], total: 0, documents: [] })),
    post: vi.fn(), patch: vi.fn(), del: vi.fn(),
  },
}));

import { api } from "../../lib/api.js";
import { useAdminData } from "../useAdminData";
import { resetCohortYear, setSelectedYear } from "../../lib/cohortYear.js";

function Probe({ kind, params }) {
  useAdminData(kind, params);
  return null;
}

const urls = () => api.get.mock.calls.map((c) => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  resetCohortYear();
});

describe("useAdminData + cohort year", () => {
  it("refetches the pipeline with ?year= when the year changes", async () => {
    render(<Probe kind="pipeline" params={{ status: "rejected" }} />);
    await waitFor(() => expect(urls()).toEqual(["/admin/platform/applications?status=rejected"]));
    act(() => setSelectedYear(2026));
    await waitFor(() => expect(urls()).toEqual([
      "/admin/platform/applications?status=rejected",
      "/admin/platform/applications?status=rejected&year=2026",
    ]));
  });

  // Every admin list is year-scoped: the ones that used to ignore the picker
  // (IC documents on the Accepted tab, jury roster, calibration, audit log)
  // must refetch for the new year too.
  it.each([
    ["icDocuments", undefined, "/admin/platform/ic-documents", "?year=2026"],
    ["icDocuments", { track: "sip" }, "/admin/platform/ic-documents?track=sip", "&year=2026"],
    ["jurors", undefined, "/admin/platform/jurors", "?year=2026"],
    ["jurorApplications", { userId: "j1" }, "/admin/platform/jurors/j1/applications", "?year=2026"],
    ["calibration", undefined, "/admin/platform/analytics/reviewer-calibration", "?year=2026"],
    ["audit", { actor: "a" }, "/admin/platform/audit-log?actor=a", "&year=2026"],
  ])("refetches %s with ?year= when the year changes", async (kind, params, url, suffix) => {
    render(<Probe kind={kind} params={params} />);
    await waitFor(() => expect(urls()).toEqual([url]));
    act(() => setSelectedYear(2026));
    await waitFor(() => expect(urls()).toEqual([url, url + suffix]));
  });
});
