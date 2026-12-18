// Display helpers for the tender portal (vendor and Tender Admin pages).
//
// Every date is shown and entered in IST whatever the browser's own time zone:
// tenders are Bengaluru-local and the API takes timestamps as ISO 8601 with
// +05:30.

export const PUBLIC_TENDERS_URL = "https://www.artpark.in/tenders";
export const VENDOR_REGISTER_URL = "https://www.artpark.in/tenders/register";

// The website's stage track, phase 0–4.
export const STAGES = [
  "Notice published",
  "Pre-bid meeting",
  "Corrigenda",
  "Technical bids opened",
  "Price bids opened",
];

export const TENDER_STATUS = {
  draft: "Draft",
  published: "Published",
  closed: "Closed",
  awarded: "Awarded",
  cancelled: "Cancelled",
};
export const VENDOR_STATUS = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};
export const BID_STATUS = { submitted: "Submitted", withdrawn: "Withdrawn" };
export const KIND_LABEL = {
  tender: "Tender",
  rfp: "Request for proposal",
  eoi: "Expression of interest",
};
export const DOC_ROLE_LABEL = {
  tender: "Tender document",
  other: "Corrigendum, minutes or other",
  result: "Result",
};
export const BID_FILE_LABEL = { technical: "Technical bid", financial: "Financial bid", other: "Other" };

const IST_OFFSET_MS = 330 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_MINUTES = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function toMs(value) {
  if (!value) return NaN;
  if (DATE_ONLY.test(value)) return Date.parse(`${value}T00:00:00+05:30`);
  return Date.parse(value);
}

// ISO timestamp → "YYYY-MM-DDTHH:mm" in IST, for <input type="datetime-local">.
export function isoToIstInput(iso) {
  const ms = toMs(iso);
  if (Number.isNaN(ms)) return "";
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 16);
}

// <input type="datetime-local"> value, read as IST → ISO 8601 with +05:30.
export function istInputToIso(local) {
  if (!local) return null;
  return `${LOCAL_MINUTES.test(local) ? `${local}:00` : local}+05:30`;
}

const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const DATE = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function fmtDateTime(iso) {
  const ms = toMs(iso);
  return Number.isNaN(ms) ? "—" : `${DATE_TIME.format(ms)} IST`;
}

export function fmtDate(value) {
  const ms = toMs(value);
  return Number.isNaN(ms) ? "—" : DATE.format(ms);
}

const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export function fmtInr(value) {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n) ? `₹${INR.format(n)}` : String(value);
}

export function fmtBytes(n) {
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// "1,50,000" / "₹ 150000" → 150000; "" → null; anything else → NaN.
export function parseAmount(text) {
  const t = String(text ?? "").replace(/[₹,\s]/g, "");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

// The server's accepting_bids, re-checked against the clock so a page left
// open past the deadline stops offering the bid form.
export function acceptingBids(tender, now = Date.now()) {
  if (!tender?.accepting_bids) return false;
  const due = toMs(tender.bid_due_at);
  return Number.isNaN(due) || now < due;
}

export function timeLeft(iso, now = Date.now()) {
  const due = toMs(iso);
  if (Number.isNaN(due)) return "";
  if (due <= now) return "Bids closed";
  const hours = Math.floor((due - now) / 3_600_000);
  if (hours < 1) return "Closes within the hour";
  if (hours < 48) return `Closes in ${hours} hour${hours === 1 ? "" : "s"}`;
  return `Closes in ${Math.floor(hours / 24)} days`;
}

// Vendor KYC documents are stored as a map kind → file; accept a list of
// files carrying `kind` too. Either way → a list.
export function docEntries(documents) {
  if (Array.isArray(documents)) return documents.filter(Boolean);
  if (documents && typeof documents === "object") {
    return Object.entries(documents)
      .filter(([, doc]) => doc)
      .map(([kind, doc]) => ({ ...doc, kind: doc.kind || kind }));
  }
  return [];
}

// An ApiError's message. The backend's 422s carry structure the message alone
// doesn't: invalid_tender/invalid_vendor → detail.fields {field: msg} (vendor
// docs keyed "documents.<kind>"); incomplete_tender → detail.problems[]. Raw
// FastAPI validation errors (detail is a list) become "field: reason" lines.
export function errMessage(err, fallback = "Something went wrong. Try again.") {
  const detail = err?.details;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d) => {
        const field = Array.isArray(d?.loc) ? d.loc.filter((p) => p !== "body").join(".") : "";
        return field ? `${field}: ${d.msg}` : d?.msg;
      })
      .filter(Boolean)
      .join("; ");
  }
  if (Array.isArray(detail?.problems) && detail.problems.length) {
    return `${err.message || "This isn't ready yet"}: ${detail.problems.join(", ")}.`;
  }
  if (detail?.fields && typeof detail.fields === "object") {
    const lines = Object.values(detail.fields).filter(Boolean);
    if (lines.length) return lines.join("; ");
  }
  return err?.message || fallback;
}

// Per-field errors from a 422, keyed the way the forms key them: a vendor
// document's "documents.<kind>" becomes "doc_<kind>". Returns {} when the
// error carries no field detail.
export function fieldErrors(err) {
  const fields = err?.details?.fields;
  if (!fields || typeof fields !== "object") return {};
  const out = {};
  for (const [key, msg] of Object.entries(fields)) {
    out[key.startsWith("documents.") ? `doc_${key.slice("documents.".length)}` : key] = msg;
  }
  return out;
}
