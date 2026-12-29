// API calls behind the TIR and VIP application wizards (pages/apply/*).
//
// track is the backend track: "tir" (tir_applications) or "sip" (VIP,
// sip_applications). Draft rows are keyed by DB column; every call throws
// ApiError (lib/api.js) on a non-2xx answer.

import { api, UPLOAD_TIMEOUT_MS } from "./api.js";

const BASE = { tir: "/applications", sip: "/sip-applications" };
const RESUME = { tir: "/resume", sip: "/sip-resume" };
const POLL_MS = 3000;
const MAX_POLLS = 10;

const form = (file) => {
  const fd = new FormData();
  fd.append("file", file);
  return fd;
};

/** The applicant's programmes, eligibility and past applications. */
export const applicantOverview = () => api.get("/applicant/overview");

/** The open draft (created on first read). 403 reapply_locked when the gate blocks a new one. */
export const getDraft = (track) => api.get(`${BASE[track]}/me`);

/** Save answers (DB columns) into the draft; returns the full row. */
export const saveDraft = (track, patch) => api.patch(`${BASE[track]}/me`, patch);

/** `{ ok, application_id, submitted_at, display_id, cohort_year }`; 422 `incomplete` with `fields`. */
export const submitDraft = (track) => api.post(`${BASE[track]}/me/submit`, null);

// ── CV ─────────────────────────────────────────────────────────────────────

/** Parse a CV without an account; nothing is stored. Returns `{ parsed }`. */
export const parseCvPreview = (file) =>
  api.post("/resume/parse-preview", form(file), { timeoutMs: UPLOAD_TIMEOUT_MS });

/** The latest uploaded CV record, or null when there is none. */
export async function getCv(track) {
  try {
    return await api.get(`${RESUME[track]}/me`);
  } catch (err) {
    if (err?.status === 404) return null;
    throw err;
  }
}

/**
 * Upload the CV and wait (up to ~30s) for its parse. Resolves to the CV
 * record; `parsed_data` is null when parsing didn't finish.
 */
export async function uploadCv(track, file, { wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let rec = await api.post(`${RESUME[track]}/upload`, form(file), { timeoutMs: UPLOAD_TIMEOUT_MS });
  for (let i = 0; i < MAX_POLLS && (rec?.parse_status === "pending" || rec?.parse_status === "processing"); i += 1) {
    await wait(POLL_MS);
    rec = (await getCv(track)) || rec;
  }
  return rec;
}

/** Link the latest CV to the draft (fills empty name/phone/email server-side). */
export const applyCvToDraft = (track) => api.post(`${RESUME[track]}/me/apply-to-application`, null);

// ── Attachments ────────────────────────────────────────────────────────────
// Each slot is one DB column. upload/remove resolve to the column's new value.

export const FILE_SLOTS = {
  evidence_files: { track: "tir", path: "/applications/me/evidence-files", list: "files" },
  sip_traction_files: { track: "sip", path: "/sip-applications/me/evidence-files", kind: "traction", list: "value" },
  sip_patents_files: { track: "sip", path: "/sip-applications/me/evidence-files", kind: "patents", list: "value" },
  sip_pitch_deck: { track: "sip", path: "/sip-applications/me/evidence-files", kind: "pitch-deck", list: "value" },
  execution_milestone_files: { track: "sip", path: "/sip-applications/me/milestone-files", list: "files" },
};

const slotUrl = (slot, suffix = "") => {
  const s = FILE_SLOTS[slot];
  return `${s.path}${suffix}${s.kind ? `?kind=${s.kind}` : ""}`;
};

export async function uploadAttachment(slot, file) {
  const res = await api.post(slotUrl(slot), form(file), { timeoutMs: UPLOAD_TIMEOUT_MS });
  return res?.[FILE_SLOTS[slot].list] ?? null;
}

export async function removeAttachment(slot, fileUuid) {
  const res = await api.del(slotUrl(slot, `/${encodeURIComponent(fileUuid)}`));
  return res?.[FILE_SLOTS[slot].list] ?? null;
}

// ── RDI project document (signed-URL direct upload, up to 10 MB) ───────────

const RDI = "/sip-applications/me/rdi-project-file";

/** Upload the RDI project document; returns the updated application row. */
export async function uploadRdiProjectFile(file, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const meta = { name: file.name, size: file.size, mime: file.type || "application/octet-stream" };
  const { upload_url: url, path } = await api.post(`${RDI}/upload-url`, meta);
  const put = await fetchImpl(url, { method: "PUT", headers: { "Content-Type": meta.mime }, body: file });
  if (!put.ok) throw new Error("The upload didn't go through. Try again.");
  return api.post(`${RDI}/finalize`, { path, ...meta });
}

export const removeRdiProjectFile = () => api.del(RDI);
