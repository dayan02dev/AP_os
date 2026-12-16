import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const refreshSession = vi.fn();
vi.mock("../session.js", () => ({
  getAccessToken: () => "sb-access",
  refreshSession: () => refreshSession(),
}));

import {
  _resetHiringAccessForTests,
  hiringAccess,
  hiringHandoffForPassword,
  hiringHandoffForSession,
  openHiringPortal,
} from "../hiringPortal.js";

const HR = "https://hr.test/api/v1";

beforeEach(() => {
  vi.stubEnv("VITE_HR_API_URL", HR);
  vi.stubEnv("VITE_HIRING_URL", "https://hiring.test/");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  refreshSession.mockReset();
  _resetHiringAccessForTests();
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

function stubFetch(response) {
  const fetchMock = vi.fn(async () => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("hiring hand-off", () => {
  it("asks the HR service for a code with the signed-in identity token", async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify({ code: "abc" }), { status: 200 }));
    expect(await hiringHandoffForSession()).toBe("abc");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${HR}/auth/handoff`);
    expect(JSON.parse(init.body)).toEqual({ accessToken: "sb-access" });
  });

  it("sends a refused password to the HR-issued password check", async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify({ code: "xyz" }), { status: 200 }));
    expect(await hiringHandoffForPassword("a@artpark.in", "pw")).toBe("xyz");
    expect(fetchMock.mock.calls[0][0]).toBe(`${HR}/auth/handoff/password`);
  });

  it("returns null when the account is not hiring staff or the HR service is down", async () => {
    stubFetch(new Response(JSON.stringify({ error: { code: "NO_PORTAL_ACCESS" } }), { status: 403 }));
    expect(await hiringHandoffForSession()).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await hiringHandoffForPassword("a@artpark.in", "pw")).toBeNull();
  });

  it("opens the hiring portal with the code in the fragment only", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    openHiringPortal("a b");
    expect(assign).toHaveBeenCalledWith("https://hiring.test/#handoff=a%20b");
  });

  it("without a code opens the hiring portal's own sign-in", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });
    openHiringPortal(null);
    expect(assign).toHaveBeenCalledWith("https://hiring.test/");
  });

  it("an expired identity token is refreshed once and the hand-off retried", async () => {
    refreshSession.mockResolvedValue({ access_token: "sb-fresh" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: "UNAUTHORIZED" } }, 401))
      .mockResolvedValueOnce(json({ code: "fresh-code" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await hiringHandoffForSession()).toBe("fresh-code");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ accessToken: "sb-fresh" });
  });
});

describe("hiring access probe", () => {
  it("retries after a token refresh and keeps a definite answer", async () => {
    refreshSession.mockResolvedValue({ access_token: "sb-fresh" });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: "UNAUTHORIZED" } }, 401))
      .mockResolvedValueOnce(json({ persona: "hiring_manager" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await hiringAccess("u1")).toBe("hiring_manager");
    expect(fetchMock.mock.calls[0][0]).toBe(`${HR}/auth/handoff/access`);
    expect(await hiringAccess("u1")).toBe("hiring_manager");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("a transient failure is asked again; a 403 is remembered", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: "UNAVAILABLE" } }, 503))
      .mockResolvedValueOnce(json({ persona: "hr" }))
      .mockResolvedValueOnce(json({ error: { code: "NO_PORTAL_ACCESS" } }, 403));
    vi.stubGlobal("fetch", fetchMock);
    expect(await hiringAccess("u1")).toBeNull();
    expect(await hiringAccess("u1")).toBe("hr");
    expect(await hiringAccess("u2")).toBeNull();
    expect(await hiringAccess("u2")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
