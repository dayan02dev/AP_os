// Vendor registration (VendorIn): the field layout shared by the vendor's
// edit-and-resubmit form and the read-only views, the KYC document rules and
// the form ↔ API conversions. Column names are the vendors table's (migration
// 048); option values match the website's registration form. Fields marked
// `extra` live in the vendor's `extra` object (migration 049); `bool` fields
// are Yes/No selects stored as true/false.

export const ENTITY_TYPES = [
  ["sole_proprietor", "Sole proprietorship"],
  ["partnership", "Partnership firm"],
  ["llp", "Limited liability partnership"],
  ["private_limited", "Private limited company"],
  ["public_limited", "Public limited company"],
  ["not_for_profit", "Section 8 company, trust or society"],
  ["government", "Government body or PSU"],
  ["other", "Other"],
];

export const MII_CLASSES = [
  ["class1", "Class-I local supplier"],
  ["class2", "Class-II local supplier"],
  ["non_local", "Non-local supplier"],
];

export const VENDOR_TYPES = [
  ["manufacturer", "Manufacturer"],
  ["supplier_trader", "Supplier / trader"],
  ["service_provider", "Service provider"],
  ["contractor", "Contractor"],
  ["consultant", "Consultant"],
];

export const GST_REGISTRATIONS = [
  ["regular", "Regular"],
  ["composition", "Composition"],
  ["not_registered", "Not registered"],
];

export const BANK_ACCOUNT_TYPES = [
  ["current", "Current"],
  ["savings", "Savings"],
];

export const MSME_CATEGORIES = [
  ["micro", "Micro"],
  ["small", "Small"],
  ["medium", "Medium"],
];

const YES_NO = [
  ["yes", "Yes"],
  ["no", "No"],
];

// type: text (default) | textarea | select | int | email | tel | list
export const VENDOR_SECTIONS = [
  {
    title: "Company",
    fields: [
      { key: "legal_name", label: "Legal name", required: true, wide: true },
      { key: "trade_name", label: "Trade name" },
      { key: "vendor_type", label: "Vendor type", type: "select", options: VENDOR_TYPES, extra: true },
      { key: "entity_type", label: "Entity type", type: "select", options: ENTITY_TYPES },
      { key: "year_incorporated", label: "Year of incorporation", type: "int" },
      { key: "cin", label: "CIN / LLPIN", upper: true },
      { key: "website", label: "Website" },
    ],
  },
  {
    title: "Tax and address",
    fields: [
      { key: "gst_registration", label: "GST registration", type: "select", options: GST_REGISTRATIONS, extra: true },
      { key: "gstin", label: "GSTIN", upper: true },
      { key: "pan", label: "PAN", upper: true, required: true },
      { key: "address_line", label: "Address", required: true, wide: true },
      { key: "city", label: "City", required: true },
      { key: "state", label: "State", required: true },
      { key: "pincode", label: "PIN code", required: true },
      { key: "country", label: "Country" },
    ],
  },
  {
    title: "Business",
    fields: [
      { key: "categories", label: "Categories", type: "list", wide: true, hint: "Separate with commas" },
      { key: "capabilities", label: "Capabilities", type: "textarea", wide: true },
      { key: "employees", label: "Employees", type: "int" },
    ],
  },
  {
    title: "Status claims",
    fields: [
      { key: "msme_registered", label: "MSME registered", type: "select", options: YES_NO, bool: true, extra: true },
      { key: "msme_category", label: "MSME category", type: "select", options: MSME_CATEGORIES, extra: true },
      { key: "msme_udyam", label: "Udyam (MSME) number", upper: true },
      { key: "dpiit_number", label: "DPIIT recognition number", upper: true },
      { key: "mii_class", label: "Make in India class", type: "select", options: MII_CLASSES },
    ],
  },
  {
    title: "Contacts",
    fields: [
      { key: "contact_name", label: "Contact name", required: true },
      { key: "contact_designation", label: "Designation" },
      { key: "contact_email", label: "Contact email", type: "email", required: true },
      { key: "contact_phone", label: "Contact phone", type: "tel", required: true },
      { key: "alt_contact_name", label: "Alternate contact" },
      { key: "alt_contact_email", label: "Alternate email", type: "email" },
      { key: "alt_contact_phone", label: "Alternate phone", type: "tel" },
    ],
  },
  {
    title: "Bank",
    fields: [
      { key: "bank_account_name", label: "Account name" },
      { key: "bank_account_number", label: "Account number" },
      { key: "bank_ifsc", label: "IFSC", upper: true },
      { key: "bank_name", label: "Bank" },
      { key: "bank_branch", label: "Branch", extra: true },
      { key: "bank_account_type", label: "Account type", type: "select", options: BANK_ACCOUNT_TYPES, extra: true },
    ],
  },
  {
    title: "Consent",
    fields: [
      {
        key: "decl_dpdp",
        label: "Consents to processing of its data under the DPDP Act",
        type: "select",
        options: YES_NO,
        bool: true,
        extra: true,
        wide: true,
      },
    ],
  },
];

// KYC documents and when each is required (the contract's rules).
export const DOC_KINDS = [
  { kind: "pan_card", label: "PAN card", required: () => true },
  { kind: "gst_certificate", label: "GST registration certificate", required: (v) => !!v.gstin },
  {
    kind: "incorporation_certificate",
    label: "Certificate of incorporation",
    required: (v) => !["sole_proprietor", "partnership"].includes(v.entity_type),
  },
  { kind: "udyam_certificate", label: "Udyam (MSME) certificate", required: (v) => !!v.msme_udyam },
  { kind: "dpiit_certificate", label: "DPIIT recognition certificate", required: (v) => !!v.dpiit_number },
  { kind: "cancelled_cheque", label: "Cancelled cheque", required: (v) => !!v.bank_account_number },
];
export const DOC_LABELS = Object.fromEntries(DOC_KINDS.map((d) => [d.kind, d.label]));

export const DECLARATIONS = [
  ["decl_not_debarred", "We are not debarred or blacklisted by any government body, PSU or institution."],
  ["decl_no_conflict", "We have no conflict of interest with ARTPARK or its staff."],
  ["decl_truthful", "The information and documents we have given are true and complete."],
];

const FIELDS = VENDOR_SECTIONS.flatMap((s) => s.fields);
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const PIN_RE = /^[0-9]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TURNOVER_ROWS = 3;

// A field's stored value on a vendor (API); bool fields as "yes" / "no".
export function vendorValue(field, vendor) {
  const value = field.extra ? vendor?.extra?.[field.key] : vendor?.[field.key];
  if (field.bool && typeof value === "boolean") return value ? "yes" : "no";
  return value;
}

// Value → display text for the read-only views.
export function displayVendorValue(field, value) {
  if (value === null || value === undefined || value === "") return null;
  if (field.type === "select") return (field.options.find(([v]) => v === value) || [null, value])[1];
  if (field.type === "list") return Array.isArray(value) ? value.join(", ") : String(value);
  return String(value);
}

// Stored documents (map kind → file, or a list) → map kind → file, minus the
// signed URL the API adds for display.
function documentMap(documents) {
  const list = Array.isArray(documents)
    ? documents
    : Object.entries(documents || {}).map(([kind, doc]) => doc && { ...doc, kind: doc.kind || kind });
  const out = {};
  for (const doc of list) {
    if (!doc?.kind) continue;
    const { url: _url, ...stored } = doc;
    out[doc.kind] = stored;
  }
  return out;
}

// Vendor (API) → form state.
export function vendorToForm(v) {
  const form = {};
  for (const f of FIELDS) {
    const value = vendorValue(f, v);
    if (f.type === "list") form[f.key] = Array.isArray(value) ? value.join(", ") : "";
    else form[f.key] = value === null || value === undefined ? "" : String(value);
  }
  if (!form.country) form.country = "India";
  const rows = (Array.isArray(v?.turnover) ? v.turnover : []).map((r) => ({
    fy: r?.fy ? String(r.fy) : "",
    amount: r?.amount_inr === null || r?.amount_inr === undefined ? "" : String(r.amount_inr),
  }));
  while (rows.length < TURNOVER_ROWS) rows.push({ fy: "", amount: "" });
  form.turnover = rows;
  form.documents = documentMap(v?.documents);
  for (const [key] of DECLARATIONS) form[key] = v?.[key] === true;
  return form;
}

function toInt(text) {
  const t = String(text).trim();
  return /^\d+$/.test(t) ? Number(t) : NaN;
}

// Form state → VendorIn body, plus per-field errors (the backend's rules).
export function formToVendorIn(form) {
  const body = { extra: {} };
  const errors = {};
  for (const f of FIELDS) {
    let text = String(form[f.key] ?? "").trim();
    if (f.upper) text = text.toUpperCase();
    if (f.extra) {
      if (text) body.extra[f.key] = f.bool ? text === "yes" : text;
      continue;
    }
    if (f.type === "list") {
      body[f.key] = text.split(",").map((s) => s.trim()).filter(Boolean);
      continue;
    }
    if (f.type === "int") {
      const n = text ? toInt(text) : null;
      if (Number.isNaN(n)) errors[f.key] = "Enter a whole number.";
      body[f.key] = Number.isNaN(n) ? null : n;
      continue;
    }
    if (f.required && !text) errors[f.key] = `${f.label} is required.`;
    body[f.key] = text || null;
  }
  body.country = body.country || "India";

  const year = body.year_incorporated;
  if (year !== null && (year < 1800 || year > new Date().getFullYear())) {
    errors.year_incorporated = "Enter a valid year.";
  }
  if (body.gstin && !GSTIN_RE.test(body.gstin)) errors.gstin = "Enter a valid 15-character GSTIN.";
  const gstReg = body.extra.gst_registration;
  if ((gstReg === "regular" || gstReg === "composition") && !body.gstin) {
    errors.gstin = "GSTIN is required for a GST-registered vendor.";
  } else if (gstReg === "not_registered" && body.gstin) {
    errors.gstin = "Leave GSTIN empty when the vendor isn't registered under GST.";
  }
  if (body.extra.msme_registered === true && !body.msme_udyam) {
    errors.msme_udyam = "Udyam number is required for an MSME-registered vendor.";
  }
  if (body.pan && !PAN_RE.test(body.pan)) errors.pan = "Enter a valid PAN, e.g. ABCDE1234F.";
  if (body.bank_ifsc && !IFSC_RE.test(body.bank_ifsc)) errors.bank_ifsc = "Enter a valid IFSC, e.g. HDFC0001234.";
  if (body.pincode && body.country.toLowerCase() === "india" && !PIN_RE.test(body.pincode)) {
    errors.pincode = "Enter the 6-digit PIN code.";
  }
  for (const key of ["contact_email", "alt_contact_email"]) {
    if (body[key] && !EMAIL_RE.test(body[key])) errors[key] = "Enter a valid email address.";
  }

  body.turnover = [];
  form.turnover.forEach((row, i) => {
    const fy = row.fy.trim();
    const amountText = row.amount.replace(/[₹,\s]/g, "");
    if (!fy && !amountText) return;
    const amount = Number(amountText);
    if (!fy || !amountText || !Number.isFinite(amount) || amount < 0) {
      errors[`turnover_${i}`] = "Enter the financial year (e.g. 2024-25) and the turnover in rupees.";
      return;
    }
    body.turnover.push({ fy, amount_inr: amount });
  });

  body.documents = form.documents;
  for (const d of DOC_KINDS) {
    if (d.required(body) && !form.documents[d.kind]) errors[`doc_${d.kind}`] = `Upload the ${d.label.toLowerCase()}.`;
  }

  for (const [key] of DECLARATIONS) {
    body[key] = form[key] === true;
    if (!body[key]) errors[key] = "Confirm this declaration.";
  }
  return { body, errors };
}
