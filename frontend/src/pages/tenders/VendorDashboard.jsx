// /vendor — the vendor's home. Pending, rejected and suspended registrations
// see their status (with the review note); a rejected one is fixed and
// resubmitted here. Approved vendors see the open tenders and their bids.

import { useState } from "react";
import { Link } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { vendorApi } from "../../lib/tendersApi.js";
import {
  KIND_LABEL,
  PUBLIC_TENDERS_URL,
  VENDOR_REGISTER_URL,
  TENDER_STATUS,
  VENDOR_STATUS,
  fmtDate,
  fmtDateTime,
  fmtInr,
  timeLeft,
} from "../../lib/tenderFormat.js";
import TenderShell from "./TenderShell.jsx";
import VendorDetails from "./VendorDetails.jsx";
import VendorProfileForm from "./VendorProfileForm.jsx";
import { Banner, BidFileLinks, LoadError, Loading, PageHead, StatusChip, Toast } from "./ui.jsx";

// Shown to a signed-in account with no vendor registration.
export function VendorNotRegistered() {
  return (
    <TenderShell portal="vendor">
      <PageHead
        left="ARTPARK / Tenders"
        right="Vendor portal"
        title={
          <>
            Register as a <span className="tt">vendor</span>
          </>
        }
        lede="This account isn't registered as an ARTPARK vendor. Register on the sign-up page; once a tender admin approves you, sign in here to see open tenders and bid."
      />
      <div className="tp-actions tp-center">
        <Link className="tp-btn" to={VENDOR_REGISTER_URL}>
          Register as a vendor <span aria-hidden="true">→</span>
        </Link>
        <a className="tp-link" href={PUBLIC_TENDERS_URL}>
          See all tenders ↗
        </a>
      </div>
    </TenderShell>
  );
}

function StatusBanner({ vendor, onEdit }) {
  if (vendor.status === "pending") {
    return (
      <Banner tone="info" title="Your registration is under review">
        <p>
          A tender admin is checking your details and documents. We&apos;ll email {vendor.contact_email} when it&apos;s
          done. Submitted {fmtDateTime(vendor.submitted_at)}.
        </p>
        {onEdit && (
          <button type="button" className="tp-link" onClick={onEdit}>
            Edit your registration
          </button>
        )}
      </Banner>
    );
  }
  if (vendor.status === "rejected") {
    return (
      <Banner tone="error" title="Your registration needs changes">
        {vendor.review_note && <p className="tp-note">Reason: {vendor.review_note}</p>}
        <p>Fix the details below and resubmit. A tender admin will review it again.</p>
      </Banner>
    );
  }
  if (vendor.status === "suspended") {
    return (
      <Banner tone="warn" title="Your vendor account is suspended">
        {vendor.review_note && <p className="tp-note">Reason: {vendor.review_note}</p>}
        <p>You can&apos;t see tenders or bid while suspended. Reply to ARTPARK&apos;s email if you think this is a mistake.</p>
      </Banner>
    );
  }
  return null;
}

function OpenTenders() {
  const res = useAsync(() => vendorApi.tenders(), []);
  if (res.loading && !res.data) return <Loading />;
  if (res.error) return <LoadError error={res.error} onRetry={res.reload} />;
  const open = (res.data?.tenders || []).filter((t) => t.status === "published");
  if (!open.length) return <p className="tp-empty">No tenders are open right now. New ones appear here as soon as they are published.</p>;
  return (
    <ul className="tp-rows">
      {open.map((t) => (
        <li key={t.id} className="tp-row">
          <div className="tp-row-main">
            <span className="tp-eyebrow">
              {KIND_LABEL[t.kind] || t.kind}
              {t.category ? ` · ${t.category}` : ""}
              {t.tender_no ? ` · ${t.tender_no}` : ""}
            </span>
            <Link className="tp-row-title" to={`/vendor/tenders/${t.id}`}>
              {t.title}
            </Link>
            <span className="tp-row-meta">
              {t.bid_due_at ? `Bids due ${fmtDateTime(t.bid_due_at)} · ${timeLeft(t.bid_due_at)}` : "No bid deadline set"}
            </span>
          </div>
          <div className="tp-row-side">
            {t.my_bid ? <StatusChip status={t.my_bid.status} /> : <span className="tp-dim">No bid yet</span>}
            <Link className="tp-btn is-sm" to={`/vendor/tenders/${t.id}`}>
              {t.my_bid ? "View bid" : "Bid"} <span aria-hidden="true">→</span>
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

function MyBids() {
  const res = useAsync(() => vendorApi.bids(), []);
  if (res.loading && !res.data) return <Loading />;
  if (res.error) return <LoadError error={res.error} onRetry={res.reload} />;
  const bids = res.data?.bids || [];
  if (!bids.length) return <p className="tp-empty">You haven&apos;t bid on a tender yet.</p>;
  return (
    <div className="tp-table-wrap">
      <table className="tp-table">
        <thead>
          <tr>
            <th>Tender</th>
            <th>Bids due</th>
            <th className="num">Quoted</th>
            <th>Submitted</th>
            <th>Files</th>
            <th>Bid</th>
          </tr>
        </thead>
        <tbody>
          {bids.map((b) => (
            <tr key={b.id}>
              <td data-label="Tender">
                <Link to={`/vendor/tenders/${b.tender?.id || b.tender_id}`}>{b.tender?.title || "Tender"}</Link>
                <div className="tp-dim">
                  {[b.tender?.tender_no, b.tender?.status !== "published" && TENDER_STATUS[b.tender?.status]]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </td>
              <td data-label="Bids due">{fmtDate(b.tender?.bid_due_at)}</td>
              <td data-label="Quoted" className="num">
                {fmtInr(b.quoted_amount)}
              </td>
              <td data-label="Submitted">{fmtDateTime(b.updated_at || b.submitted_at)}</td>
              <td data-label="Files">
                <BidFileLinks files={b.files} />
              </td>
              <td data-label="Bid">
                <StatusChip status={b.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function VendorDashboard() {
  const me = useAsync(() => vendorApi.me(), []);
  const [editing, setEditing] = useState(false);
  const [flash, setFlash] = useState(null);
  const vendor = me.data?.vendor;

  if (me.loading && !me.data) {
    return (
      <TenderShell portal="vendor">
        <Loading />
      </TenderShell>
    );
  }
  if (me.error) {
    return (
      <TenderShell portal="vendor">
        <LoadError error={me.error} onRetry={me.reload} />
      </TenderShell>
    );
  }
  if (!vendor) return <VendorNotRegistered />;

  const editable = vendor.status === "rejected" || (vendor.status === "pending" && editing);
  const onSaved = (resubmitted) => {
    setEditing(false);
    setFlash({
      tone: "ok",
      text: resubmitted
        ? "Resubmitted. A tender admin will review your registration again and email you."
        : "Your registration is updated.",
    });
    me.reload();
  };

  return (
    <TenderShell portal="vendor" crumb="Dashboard">
      <PageHead
        left="ARTPARK / Tenders"
        right={`Vendor · ${VENDOR_STATUS[vendor.status] || vendor.status}`}
        title={
          vendor.status === "approved" ? (
            <>
              Vendor <span className="tt">dashboard</span>
            </>
          ) : (
            <>
              Vendor <span className="tt">registration</span>
            </>
          )
        }
        lede={vendor.legal_name}
      />

      <Toast flash={flash} onClose={() => setFlash(null)} />
      <StatusBanner vendor={vendor} onEdit={editing ? null : () => setEditing(true)} />

      {vendor.status === "approved" && (
        <>
          <section className="tp-section">
            <div className="tp-section-head">
              <h2 className="tp-h2">Open tenders</h2>
              <a className="tp-link" href={PUBLIC_TENDERS_URL}>
                All tenders on artpark.in ↗
              </a>
            </div>
            <OpenTenders />
          </section>
          <section className="tp-section">
            <div className="tp-section-head">
              <h2 className="tp-h2">My bids</h2>
            </div>
            <MyBids />
          </section>
        </>
      )}

      {editable ? (
        <section className="tp-section">
          <div className="tp-section-head">
            <h2 className="tp-h2">{vendor.status === "rejected" ? "Fix and resubmit" : "Edit your registration"}</h2>
          </div>
          <VendorProfileForm
            key={vendor.updated_at || vendor.id}
            vendor={vendor}
            onSaved={onSaved}
            onCancel={vendor.status === "pending" ? () => setEditing(false) : undefined}
          />
        </section>
      ) : (
        <section className="tp-section">
          <details className="tp-disclosure" open={vendor.status !== "approved"}>
            <summary>Your registration</summary>
            <VendorDetails vendor={vendor} />
          </details>
        </section>
      )}
    </TenderShell>
  );
}
