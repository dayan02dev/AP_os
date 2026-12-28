// Turns a Vendor sign-up's answers into the vendor registration
// (POST /vendor/register). Documents are held in the browser until the email
// is confirmed, because uploads need the signed-in session; they go up first,
// then the registration (which also sets the password).

import { vendorApi } from "../../lib/tendersApi.js";

const DOC_KINDS = ["pan_card", "gst_certificate", "incorporation_certificate", "cancelled_cheque", "udyam_certificate"];

const text = (v) => (typeof v === "string" ? v.trim() : "");
const upper = (v) => text(v).replace(/\s+/g, "").toUpperCase();

/** The register body, without documents and password. */
export function vendorBody(v) {
  const gstRegistered = v.gst_registration === "regular" || v.gst_registration === "composition";
  const msme = v.msme_registered === "yes";
  const extra = {
    vendor_type: v.vendor_type,
    gst_registration: v.gst_registration,
    bank_branch: text(v.bank_branch) || undefined,
    bank_account_type: v.bank_account_type,
    msme_registered: msme,
    msme_category: msme ? v.msme_category || undefined : undefined,
    decl_dpdp: !!v.decl_dpdp,
  };
  return {
    legal_name: text(v.legal_name),
    trade_name: text(v.trade_name) || null,
    year_incorporated: v.year_incorporated ? Number(v.year_incorporated) : null,
    website: text(v.website) || null,
    categories: v.categories || [],
    capabilities: text(v.capabilities),
    contact_name: text(v.contact_name),
    contact_designation: text(v.contact_designation) || null,
    contact_email: text(v.contact_email).toLowerCase(),
    contact_phone: text(v.contact_phone),
    address_line: text(v.address_line),
    city: text(v.city),
    state: text(v.state),
    pincode: text(v.pincode),
    country: "India",
    pan: upper(v.pan),
    gstin: gstRegistered ? upper(v.gstin) : null,
    cin: upper(v.cin) || null,
    bank_account_name: text(v.bank_account_name),
    bank_name: text(v.bank_name),
    bank_account_number: text(v.bank_account_number),
    bank_ifsc: upper(v.bank_ifsc),
    msme_udyam: msme ? upper(v.msme_udyam) : null,
    decl_truthful: !!v.decl_truthful,
    decl_not_debarred: !!v.decl_not_debarred,
    decl_no_conflict: !!v.decl_no_conflict,
    extra: Object.fromEntries(Object.entries(extra).filter(([, x]) => x !== undefined)),
  };
}

/** Upload the chosen documents and register. Needs the signed-in session. */
export async function registerVendor(values, password) {
  const body = vendorBody(values);
  const skip = new Set([...(body.gstin ? [] : ["gst_certificate"]), ...(body.msme_udyam ? [] : ["udyam_certificate"])]);
  const documents = {};
  for (const kind of DOC_KINDS) {
    const file = values[`doc_${kind}`];
    if (file instanceof File && !skip.has(kind)) documents[kind] = await vendorApi.uploadDocument(kind, file);
  }
  return vendorApi.register({ ...body, documents, password });
}
