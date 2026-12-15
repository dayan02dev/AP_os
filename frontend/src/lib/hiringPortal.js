// Hiring portal hand-off — this sign-in page is the single ARTPARK sign-in,
// including for hiring staff (HR, TIR hiring managers) of hiring.artpark.in.
//
// After a sign-in here, the HR service decides whether the account is hiring
// staff. If it is, it parks the hiring session under a one-time code (single
// use, 60 s) and we send the browser to hiring.artpark.in/#handoff=<code>,
// where the portal trades the code for the session. No token travels in the
// URL. Any failure (not staff, HR service down) returns null and the normal
// apply routing carries on.

import { getAccessToken } from "./session.js";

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

async function postHr(path, body) {
  const base = hrApiBase();
  if (!base) return null;
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(HANDOFF_TIMEOUT_MS),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function requestHandoff(path, body) {
  const data = await postHr(path, body);
  return typeof data?.code === "string" ? data.code : null;
}

// One probe per signed-in account per page load: the role switcher mounts on
// every staff page.
const accessByAccount = new Map();

/**
 * The hiring persona ("hiring_manager" | "hr" | "finance") the signed-in
 * account can enter the hiring portal as, or null. `accountKey` identifies
 * the account for caching.
 */
export function hiringAccess(accountKey) {
  const accessToken = getAccessToken();
  if (!accountKey || !accessToken) return Promise.resolve(null);
  let pending = accessByAccount.get(accountKey);
  if (!pending) {
    pending = postHr("/auth/handoff/access", { accessToken }).then((data) =>
      typeof data?.persona === "string" ? data.persona : null,
    );
    accessByAccount.set(accountKey, pending);
  }
  return pending;
}

/** Hand-off code for the account signed in here, or null when it is not hiring staff. */
export function hiringHandoffForSession() {
  const accessToken = getAccessToken();
  return accessToken ? requestHandoff("/auth/handoff", { accessToken }) : Promise.resolve(null);
}

/**
 * Hand-off code for an email + password this sign-in refused: it may be an
 * HR-issued hiring-staff password, which keeps working under single login.
 */
export function hiringHandoffForPassword(email, password) {
  return requestHandoff("/auth/handoff/password", { email, password });
}

/** Leave for the hiring portal, which redeems the code. */
export function openHiringPortal(code) {
  window.location.assign(`${hiringPortalUrl()}/#handoff=${encodeURIComponent(code)}`);
}
