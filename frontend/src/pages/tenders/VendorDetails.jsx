// A vendor's registration, read-only: every VendorIn field, turnover,
// declarations and the KYC documents (signed links).

import { docEntries, fmtInr } from "../../lib/tenderFormat.js";
import { Dl, KycDocList } from "./ui.jsx";
import { DECLARATIONS, DOC_LABELS, VENDOR_SECTIONS, displayVendorValue, vendorValue } from "./vendorFields.js";

function turnoverText(turnover) {
  if (!Array.isArray(turnover) || !turnover.length) return null;
  return turnover.map((r) => `${r.fy}: ${fmtInr(r.amount_inr)}`).join(" · ");
}

export default function VendorDetails({ vendor }) {
  return (
    <>
      {VENDOR_SECTIONS.map((section) => (
        <div className="tp-block" key={section.title}>
          <h3 className="tp-h3">{section.title}</h3>
          <Dl
            items={[
              ...section.fields.map((f) => [f.label, displayVendorValue(f, vendorValue(f, vendor)), f.wide]),
              ...(section.title === "Business" ? [["Annual turnover", turnoverText(vendor.turnover)]] : []),
            ]}
          />
        </div>
      ))}
      <div className="tp-block">
        <h3 className="tp-h3">Documents</h3>
        <KycDocList docs={docEntries(vendor.documents)} labels={DOC_LABELS} />
      </div>
      <div className="tp-block">
        <h3 className="tp-h3">Declarations</h3>
        <ul className="tp-decls">
          {DECLARATIONS.map(([key, text]) => (
            <li key={key} className={vendor[key] ? "is-yes" : "is-no"}>
              <span aria-hidden="true">{vendor[key] ? "✓" : "✗"}</span>
              <span className="tp-sr">{vendor[key] ? "Confirmed:" : "Not confirmed:"}</span> {text}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
