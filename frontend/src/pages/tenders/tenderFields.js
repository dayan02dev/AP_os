// TenderFields (the tender contract's editable tender fields): the form layout
// shared by the new-tender flow and the tender page, and the conversions
// between API values and form strings.

import {
  fmtDate,
  fmtDateTime,
  fmtInr,
  isoToIstInput,
  istInputToIso,
  parseAmount,
} from "../../lib/tenderFormat.js";

export const TENDER_KINDS = [
  ["tender", "Tender"],
  ["rfp", "Request for proposal"],
  ["eoi", "Expression of interest"],
];
const KINDS = TENDER_KINDS.map(([value]) => value);

export const CATEGORY_SUGGESTIONS = ["Equipment", "Services", "Works", "Software", "Consultancy"];

// type: text (default) | textarea | select | date | datetime | amount |
// checkbox | email | tel. `prebid` fields are off while no_prebid is set.
export const TENDER_SECTIONS = [
  {
    title: "Basics",
    fields: [
      { key: "title", label: "Title", required: true, wide: true },
      { key: "tender_no", label: "Tender no." },
      { key: "kind", label: "Kind", type: "select", options: TENDER_KINDS },
      { key: "category", label: "Category", required: true, suggestions: CATEGORY_SUGGESTIONS },
      {
        key: "submission_mode",
        label: "Submission mode",
        hint: "How bids come in, e.g. online through the ARTPARK vendor portal",
      },
      { key: "summary", label: "Summary", type: "textarea", wide: true },
      { key: "eligibility", label: "Eligibility", type: "textarea", wide: true },
    ],
  },
  {
    title: "Key dates (IST)",
    fields: [
      { key: "published_on", label: "Published on", type: "date", hint: "Left empty, publishing sets today" },
      { key: "bid_due_at", label: "Bids due", type: "datetime", hint: "Needed to publish a tender" },
      { key: "no_prebid", label: "No pre-bid meeting", type: "checkbox", wide: true },
      { key: "prebid_at", label: "Pre-bid meeting", type: "datetime", prebid: true },
      { key: "prebid_venue", label: "Pre-bid venue", prebid: true },
      { key: "tech_open_at", label: "Technical bids open", type: "datetime" },
      { key: "fin_open_at", label: "Price bids open", type: "datetime" },
    ],
  },
  {
    title: "Fees and value",
    fields: [
      { key: "emd_amount", label: "EMD amount (₹)", type: "amount" },
      { key: "emd_note", label: "EMD note", hint: "e.g. exempt for MSEs and DPIIT-recognised startups" },
      { key: "tender_fee", label: "Tender fee (₹)", type: "amount" },
      { key: "estimated_value", label: "Estimated value (₹)", type: "amount" },
    ],
  },
  {
    title: "Contact",
    fields: [
      { key: "contact_name", label: "Contact name" },
      { key: "contact_email", label: "Contact email", type: "email" },
      { key: "contact_phone", label: "Contact phone", type: "tel" },
    ],
  },
];

const FIELDS = TENDER_SECTIONS.flatMap((s) => s.fields);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// API value (TenderFields / AdminTender) → form strings.
export function tenderToForm(source) {
  const t = source || {};
  const form = {};
  for (const f of FIELDS) {
    const v = t[f.key];
    if (f.type === "checkbox") form[f.key] = v === true;
    else if (f.key === "kind") form[f.key] = KINDS.includes(v) ? v : "tender";
    else if (f.type === "datetime") form[f.key] = isoToIstInput(v);
    else if (f.type === "date") form[f.key] = typeof v === "string" ? v.slice(0, 10) : "";
    else form[f.key] = v === null || v === undefined ? "" : String(v);
  }
  return form;
}

// Form strings → TenderFields, plus per-field errors. Title and category are
// required to save (both are NOT NULL in the tenders table).
export function formToTender(form) {
  const fields = {};
  const errors = {};
  for (const f of FIELDS) {
    const v = form[f.key];
    if (f.type === "checkbox") fields[f.key] = !!v;
    else if (f.type === "datetime") fields[f.key] = istInputToIso(v);
    else if (f.type === "amount") {
      const n = parseAmount(v);
      if (Number.isNaN(n) || n < 0) errors[f.key] = "Enter an amount in rupees, e.g. 150000.";
      fields[f.key] = Number.isNaN(n) ? null : n;
    } else if (f.type === "date") {
      if (v && !DATE_RE.test(v)) errors[f.key] = "Enter a date.";
      fields[f.key] = v || null;
    } else {
      fields[f.key] = String(v ?? "").trim() || null;
    }
  }
  fields.kind = fields.kind || "tender";
  if (fields.no_prebid) {
    fields.prebid_at = null;
    fields.prebid_venue = null;
  }
  if (!fields.title) errors.title = "Title is required.";
  if (!fields.category) errors.category = "Category is required.";
  if (fields.contact_email && !EMAIL_RE.test(fields.contact_email)) {
    errors.contact_email = "Enter a valid email address.";
  }
  return { fields, errors };
}

// What the backend's publish check needs: title, category, a tender document
// (unless an RFP) and a bid due date (for a tender).
export function publishBlockers(fields, hasTenderDocument) {
  const out = [];
  if (!fields.title) out.push("a title");
  if (!fields.category) out.push("a category");
  if (fields.kind !== "rfp" && !hasTenderDocument) out.push("a tender document");
  if ((fields.kind || "tender") === "tender" && !fields.bid_due_at) out.push("a bid due date");
  return out;
}

// TenderFields value → display text.
export function displayTenderValue(field, value) {
  if (field.type === "checkbox") return value ? "Yes" : "No";
  if (field.type === "select") return (field.options.find(([v]) => v === value) || [null, value])[1];
  if (field.type === "datetime") return fmtDateTime(value);
  if (field.type === "date") return fmtDate(value);
  if (field.type === "amount") return fmtInr(value);
  return value;
}
