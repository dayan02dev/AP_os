import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../session.js", () => ({ getAccessToken: () => "sb-access" }));

import {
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
});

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
});
