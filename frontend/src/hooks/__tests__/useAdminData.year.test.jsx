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

  it("does not refetch year-free loads (audit log)", async () => {
    render(<Probe kind="audit" params={{}} />);
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    act(() => setSelectedYear(2026));
    await new Promise((r) => setTimeout(r, 20));
    expect(api.get).toHaveBeenCalledTimes(1);
  });
});
