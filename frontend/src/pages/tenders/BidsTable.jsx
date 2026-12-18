// Bids for the Tender Admin: per tender (one row per vendor, `by="vendor"`)
// or per vendor (one row per tender, `by="tender"`).

import { Link } from "react-router-dom";
import { fmtDateTime, fmtInr } from "../../lib/tenderFormat.js";
import { BidFileLinks, StatusChip } from "./ui.jsx";

function VendorCells({ vendor }) {
  const v = vendor || {};
  return (
    <>
      <td data-label="Vendor">
        {v.id ? <Link to={`/tender-admin/vendors/${v.id}`}>{v.legal_name || "Vendor"}</Link> : v.legal_name || "—"}
        {v.status && v.status !== "approved" && (
          <div>
            <StatusChip status={v.status} />
          </div>
        )}
      </td>
      <td data-label="GSTIN">
        {v.gstin || "—"}
        {v.pan && <div className="tp-dim">PAN {v.pan}</div>}
      </td>
      <td data-label="Contact">
        {v.contact_name || "—"}
        {v.contact_email && (
          <div>
            <a href={`mailto:${v.contact_email}`}>{v.contact_email}</a>
          </div>
        )}
        {v.contact_phone && (
          <div>
            <a href={`tel:${v.contact_phone}`}>{v.contact_phone}</a>
          </div>
        )}
      </td>
    </>
  );
}

export default function BidsTable({ bids, by = "vendor" }) {
  if (!bids?.length) return <p className="tp-empty">No bids yet.</p>;
  return (
    <div className="tp-table-wrap">
      <table className="tp-table">
        <thead>
          <tr>
            {by === "vendor" ? (
              <>
                <th>Vendor</th>
                <th>GSTIN</th>
                <th>Contact</th>
              </>
            ) : (
              <th>Tender</th>
            )}
            <th className="num">Quoted</th>
            <th>Submitted</th>
            <th>Files</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {bids.map((b) => (
            <tr key={b.id}>
              {by === "vendor" ? (
                <VendorCells vendor={b.vendor} />
              ) : (
                <td data-label="Tender">
                  {b.tender?.id ? <Link to={`/tender-admin/tenders/${b.tender.id}`}>{b.tender.title}</Link> : "—"}
                  {b.tender?.tender_no && <div className="tp-dim">{b.tender.tender_no}</div>}
                </td>
              )}
              <td data-label="Quoted" className="num">
                {fmtInr(b.quoted_amount)}
              </td>
              <td data-label="Submitted">
                {fmtDateTime(b.submitted_at)}
                {b.updated_at && b.updated_at !== b.submitted_at && (
                  <div className="tp-dim">Updated {fmtDateTime(b.updated_at)}</div>
                )}
              </td>
              <td data-label="Files">
                <BidFileLinks files={b.files} />
                {b.note && <p className="tp-bid-note">{b.note}</p>}
              </td>
              <td data-label="Status">
                <StatusChip status={b.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
