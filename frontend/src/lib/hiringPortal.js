// Hiring portal hand-off — this sign-in page is the single ARTPARK sign-in,
// including for hiring staff (HR, TIR hiring managers) of hiring.artpark.in.
//
// After a sign-in here, the HR service decides whether the account is hiring
// staff. If it is, it parks the hiring session under a one-time code (single
// use, 60 s) and we send the browser to hiring.artpark.in/#handoff=<code>,
// where the portal trades the code for the session. No token travels in the
// URL. Any failure (not staff, HR service down) returns null and the normal
// apply routing carries on.

import { getAccessToken, refreshSession } from "./session.js";

const HANDOFF_TIMEOUT_MS = 8000;

function hrApiBase() {
  const configured = import.meta.env.VITE_HR_API_URL;
  const raw = configured || (import.meta.env.PROD ? "https://hr-api.artpark.in/api/v1" : "");
  return raw.replace(/\/+$/, "");
}

function hiringPortalUrl() {
  const configured = import.meta.env.VITE_HIRING_URL;
  return (configured || "https://hiring.artpark.in").replace(/\/+$/, "");
}

/** `{ status, data }`; status 0 when the HR service could not be reached. */
async function postHr(path, body) {
  const base = hrApiBase();
  if (!base) return { status: 0, data: null };
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(HANDOFF_TIMEOUT_MS),
    });
    return { status: res.status, data: res.ok ? await res.json() : null };
  } catch {
    return { status: 0, data: null };
  }
}

/**
 * POST the signed-in identity's access token. The stored token may have
 * expired (it lives an hour), so a 401 refreshes it once and retries.
 */
async function postWithIdentity(path) {
  const accessToken = getAccessToken();
  if (!accessToken) return { status: 401, data: null };
  const first = await postHr(path, { accessToken });
  if (first.status !== 401) return first;
  try {
    const refreshed = await refreshSession();
    return await postHr(path, { accessToken: refreshed.access_token });
  } catch {
    return first;
  }
}

const codeFrom = ({ data }) => (typeof data?.code === "string" ? data.code : null);

// Settled answers per signed-in account (persona, or null for "no access").
// Only a definite answer (200 / 403) is kept; a timeout, 5xx or 429 is asked
// again next time.
const accessByAccount = new Map();
const inFlight = new Map();

/**
 * The hiring persona ("hiring_manager" | "hr" | "finance") the signed-in
 * account can enter the hiring portal as, or null. `accountKey` identifies
 * the account for caching.
 */
export function hiringAccess(accountKey) {
  if (!accountKey) return Promise.resolve(null);
  if (accessByAccount.has(accountKey)) return Promise.resolve(accessByAccount.get(accountKey));
  let pending = inFlight.get(accountKey);
  if (!pending) {
    pending = postWithIdentity("/auth/handoff/access")
      .then(({ status, data }) => {
        const persona = typeof data?.persona === "string" ? data.persona : null;
        if (status === 200 || status === 403) accessByAccount.set(accountKey, persona);
        return persona;
      })
      .finally(() => inFlight.delete(accountKey));
    inFlight.set(accountKey, pending);
  }
  return pending;
}

/** Hand-off code for the account signed in here, or null when it is not hiring staff. */
export async function hiringHandoffForSession() {
  return codeFrom(await postWithIdentity("/auth/handoff"));
}

/**
 * Hand-off code for an email + password this sign-in refused: it may be an
 * HR-issued hiring-staff password, which keeps working under single login.
 */
export async function hiringHandoffForPassword(email, password) {
  return codeFrom(await postHr("/auth/handoff/password", { email, password }));
}

/**
 * Leave for the hiring portal. With a code the portal redeems it; without one
 * (the hand-off failed) it opens on its own sign-in, or the session it holds.
 */
export function openHiringPortal(code) {
  const base = hiringPortalUrl();
  window.location.assign(code ? `${base}/#handoff=${encodeURIComponent(code)}` : `${base}/`);
}

/** Test-only: forget cached access answers. */
export function _resetHiringAccessForTests() {
  accessByAccount.clear();
  inFlight.clear();
}
