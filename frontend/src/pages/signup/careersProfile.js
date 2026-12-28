// Saves a Careers sign-up's answers as the candidate's ARTPARK Careers profile
// and puts it live, through the HR service (hr-api). Called once the account
// exists and this page holds its session: the ARTPARK identity token is traded
// for a careers session, then consent, the six profile steps, the resume and
// go-live are sent in that order.

import { getAccessToken } from "../../lib/session.js";

const TIMEOUT_MS = 20000;
const PARSE_TIMEOUT_MS = 60000;

function hrBase() {
  const raw = import.meta.env.VITE_HR_API_URL || (import.meta.env.PROD ? "https://hr-api.artpark.in/api/v1" : "");
  return raw.replace(/\/+$/, "");
}

class CareersError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function call(path, { token, method = "POST", json, form, timeout = TIMEOUT_MS } = {}) {
  const base = hrBase();
  if (!base) throw new CareersError("ARTPARK Careers isn't configured here.", 0);
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      credentials: "omit",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(json ? { "Content-Type": "application/json" } : {}),
      },
      body: json ? JSON.stringify(json) : form,
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new CareersError("Couldn't reach ARTPARK Careers. Check your connection and try again.", 0);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) {
    const err = data?.error || data || {};
    throw new CareersError(err.message || `ARTPARK Careers answered ${res.status}.`, res.status, err.code);
  }
  return data;
}

// The design asks one remote-work question; the profile also stores the work
// modes it implies (go-live needs them).
const WORK_MODES = {
  onsite: ["on_site"],
  hybrid: ["hybrid"],
  remote: ["remote_india"],
  flex: ["on_site", "hybrid", "remote_india"],
};

const text = (v) => (typeof v === "string" ? v.trim() : "");
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v != null && !(Array.isArray(v) && !v.length)));

/** The six profile steps, as the HR service's PATCH /candidates/me/steps/:n bodies. */
export function careersSteps(v) {
  return {
    1: drop({
      firstName: text(v.first_name),
      lastName: text(v.last_name),
      email: text(v.email).toLowerCase(),
      linkedin: text(v.linkedin),
      phone: text(v.phone),
      affiliation: v.affiliation,
    }),
    2: drop({
      city: text(v.city),
      relocate: v.relocate,
      remote: v.remote,
      workModes: WORK_MODES[v.remote],
      notice: v.notice,
    }),
    3: drop({
      tracks: v.tracks,
      categories: v.categories,
      jobTypes: v.job_type ? [v.job_type] : [],
      experience: v.experience,
      qualification: v.qualification,
    }),
    5: drop({
      currentCtc: v.current_ctc === "" || v.current_ctc == null ? null : Number(v.current_ctc),
      expectedCtc: Number(v.expected_ctc),
    }),
    6: drop({
      looking: text(v.looking),
      proud: text(v.proud),
      projectLinks: text(v.project_link) ? [text(v.project_link)] : [],
    }),
  };
}

function experienceStep(parsed, extra) {
  const p = parsed?.parsed || {};
  return drop({
    ...extra,
    skills: p.skills,
    workHistory: p.experience,
    education: p.education,
    resumeSummary: p.summary,
  });
}

/**
 * Create (or update) the signed-in account's careers profile from the sign-up
 * answers and put it live. Throws CareersError with a readable message.
 */
export async function saveCareersProfile(values) {
  const accessToken = getAccessToken();
  if (!accessToken) throw new CareersError("Your session ended. Sign in to ARTPARK Careers to finish your profile.", 401);
  const session = await call("/auth/session", { json: { accessToken, portal: "careers" } });
  const token = session?.token;
  if (!token) throw new CareersError("ARTPARK Careers didn't open a session.", 0);

  const steps = careersSteps(values);
  try {
    await call("/candidates", {
      token,
      json: drop({ consent: true, firstName: steps[1].firstName, lastName: steps[1].lastName, email: steps[1].email }),
    });
  } catch (err) {
    if (err.code !== "PROFILE_EXISTS") throw err; // a returning candidate: update their profile
  }

  // Experience: the resume if one was chosen, else the pasted LinkedIn text.
  let step4 = null;
  if (values.resume instanceof File) {
    const form = new FormData();
    form.append("file", values.resume);
    const parsed = await call("/candidates/me/resume/parse", { token, form, timeout: PARSE_TIMEOUT_MS });
    step4 = experienceStep(parsed, { expPath: "upload", resumeUploaded: true, resumeFile: parsed?.resumeFile });
  } else if (text(values.linkedin_text).length >= 30) {
    const parsed = await call("/candidates/me/resume/parse-text", {
      token,
      json: { text: text(values.linkedin_text).slice(0, 20000) },
      timeout: PARSE_TIMEOUT_MS,
    });
    step4 = experienceStep(parsed, { expPath: "linkedin" });
  }

  for (const n of [1, 2, 3, 4, 5, 6]) {
    const body = n === 4 ? step4 : steps[n];
    if (body && Object.keys(body).length) {
      await call(`/candidates/me/steps/${n}`, { token, method: "PATCH", json: body });
    }
  }
  await call("/candidates/me/go-live", { token });
}
