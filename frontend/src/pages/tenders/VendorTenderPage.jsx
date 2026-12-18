// /vendor/tenders/:id — one tender for an approved vendor: details, key
// dates, documents and the vendor's bid (submit, replace or withdraw while the
// tender takes bids). The website's "Submit a bid" links here.

import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { vendorApi } from "../../lib/tendersApi.js";
import {
  KIND_LABEL,
  TENDER_STATUS,
  acceptingBids,
  errMessage,
  fmtDate,
  fmtDateTime,
  fmtInr,
  timeLeft,
} from "../../lib/tenderFormat.js";
import BidForm from "./BidForm.jsx";
import TenderShell from "./TenderShell.jsx";
import { Banner, BidFileLinks, DocCards, Dl, LoadError, Loading, PageHead, StageTrack, StatusChip } from "./ui.jsx";

// Re-render when the bid deadline passes so the form goes away on time.
function useDeadline(tender) {
  const [, setTick] = useState(0);
  const due = Date.parse(tender?.bid_due_at);
  useEffect(() => {
    if (!tender?.accepting_bids || Number.isNaN(due)) return undefined;
    const ms = due - Date.now();
    if (ms <= 0 || ms > 2 ** 31 - 1) return undefined;
    const timer = setTimeout(() => setTick((n) => n + 1), ms + 1000);
    return () => clearTimeout(timer);
  }, [tender?.accepting_bids, due]);
}

function BidSection({ tender, onChanged }) {
  const bid = tender.my_bid;
  const open = acceptingBids(tender);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);
  const [error, setError] = useState(null);

  const done = (message) => {
    setFormOpen(false);
    setFlash(message);
    onChanged();
  };

  const withdraw = async () => {
    setBusy(true);
    setError(null);
    try {
      await vendorApi.withdrawBid(tender.id);
      setConfirmWithdraw(false);
      done("Your bid is withdrawn. You can submit a new one until the deadline.");
    } catch (err) {
      setError(errMessage(err, "Couldn't withdraw your bid."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tp-section" id="bid">
      <div className="tp-section-head">
        <h2 className="tp-h2">Your bid</h2>
        {bid && <StatusChip status={bid.status} />}
      </div>
      {flash && <Banner tone="ok">{flash}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}

      {bid && (
        <div className="tp-card">
          <Dl
            items={[
              ["Submitted", fmtDateTime(bid.submitted_at)],
              ["Last updated", fmtDateTime(bid.updated_at)],
              ["Quoted amount", fmtInr(bid.quoted_amount)],
              ["Note", bid.note, true],
            ]}
          />
          <BidFileLinks files={bid.files} />
        </div>
      )}

      {!open && (
        <Banner tone="info" title="Bids are closed">
          <p>
            {tender.status === "published"
              ? `The deadline was ${fmtDateTime(tender.bid_due_at)}.`
              : `This tender is ${(TENDER_STATUS[tender.status] || tender.status).toLowerCase()}.`}
            {bid?.status === "submitted" ? " Your bid is with the tender committee." : ""}
          </p>
        </Banner>
      )}

      {open && bid && !formOpen && !confirmWithdraw && (
        <div className="tp-actions">
          <button type="button" className="tp-btn" onClick={() => setFormOpen(true)}>
            {bid.status === "submitted" ? "Replace bid" : "Submit a new bid"}
          </button>
          {bid.status === "submitted" && (
            <button type="button" className="tp-btn is-danger" onClick={() => setConfirmWithdraw(true)}>
              Withdraw bid
            </button>
          )}
        </div>
      )}

      {open && confirmWithdraw && (
        <div className="tp-confirm">
          <p>Withdraw your bid? The tender committee won&apos;t consider it. You can bid again until the deadline.</p>
          <div className="tp-actions">
            <button type="button" className="tp-btn is-danger" disabled={busy} onClick={withdraw}>
              {busy ? "Withdrawing…" : "Yes, withdraw"}
            </button>
            <button type="button" className="tp-btn is-ghost" disabled={busy} onClick={() => setConfirmWithdraw(false)}>
              Keep my bid
            </button>
          </div>
        </div>
      )}

      {open && (formOpen || (!bid && !flash)) && (
        <BidForm
          tender={tender}
          previous={bid}
          onDone={done}
          onCancel={bid ? () => setFormOpen(false) : undefined}
        />
      )}
    </section>
  );
}

export default function VendorTenderPage() {
  const { id } = useParams();
  const res = useAsync(() => vendorApi.tender(id), [id]);
  const t = res.data;
  useDeadline(t);

  if (res.loading && !t) {
    return (
      <TenderShell portal="vendor" crumb="Tender">
        <Loading />
      </TenderShell>
    );
  }
  if (res.error) {
    const notApproved = res.error.code === "vendor_not_approved";
    return (
      <TenderShell portal="vendor" crumb="Tender">
        {notApproved ? (
          <Banner tone="warn" title="Your vendor registration isn't approved yet">
            <p>You can see and bid on tenders once a tender admin approves your registration.</p>
            <Link className="tp-link" to="/vendor">
              See your registration status
            </Link>
          </Banner>
        ) : (
          <LoadError error={res.error} onRetry={res.reload} />
        )}
      </TenderShell>
    );
  }

  const prebid = t.no_prebid
    ? "No pre-bid meeting"
    : t.prebid_at
      ? `${fmtDateTime(t.prebid_at)}${t.prebid_venue ? ` · ${t.prebid_venue}` : ""}`
      : null;

  return (
    <TenderShell portal="vendor" crumb="Tender">
      <PageHead
        left={<Link to="/vendor">← All tenders</Link>}
        right={[KIND_LABEL[t.kind] || t.kind, t.category, t.tender_no].filter(Boolean).join(" · ")}
        title={t.title}
      >
        <div className="tp-meta">
          <StatusChip status={t.status} />
          {t.bid_due_at && (
            <span>
              Bids due {fmtDateTime(t.bid_due_at)}
              {acceptingBids(t) ? ` · ${timeLeft(t.bid_due_at)}` : ""}
            </span>
          )}
        </div>
      </PageHead>

      {t.summary && <p className="tp-prose">{t.summary}</p>}
      <StageTrack phase={t.phase || 0} />

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Key dates and fees</h2>
        </div>
        <Dl
          items={[
            ["Published on", fmtDate(t.published_on)],
            ["Pre-bid meeting", prebid],
            ["Bids due", t.bid_due_at ? fmtDateTime(t.bid_due_at) : null],
            ["Technical bids open", t.tech_open_at ? fmtDateTime(t.tech_open_at) : null],
            ["Price bids open", t.fin_open_at ? fmtDateTime(t.fin_open_at) : null],
            ["EMD", t.emd_amount != null ? fmtInr(t.emd_amount) : null],
            ["EMD note", t.emd_note],
            ["Tender fee", t.tender_fee != null ? fmtInr(t.tender_fee) : null],
            ["Estimated value", t.estimated_value != null ? fmtInr(t.estimated_value) : null],
            ["Submission", t.submission_mode],
            [
              "Contact",
              [t.contact_name, t.contact_email, t.contact_phone].filter(Boolean).join(" · ") || null,
            ],
          ]}
        />
      </section>

      {(t.eligibility || t.note || t.award_note) && (
        <section className="tp-section">
          <div className="tp-section-head">
            <h2 className="tp-h2">Eligibility and notes</h2>
          </div>
          <Dl
            items={[
              ["Eligibility", t.eligibility, true],
              ["Note", t.note, true],
              ...(t.award_note ? [["Award", t.award_note, true]] : []),
            ]}
          />
        </section>
      )}

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Documents</h2>
        </div>
        <DocCards docs={t.documents} />
      </section>

      <BidSection tender={t} onChanged={res.reload} />
    </TenderShell>
  );
}
