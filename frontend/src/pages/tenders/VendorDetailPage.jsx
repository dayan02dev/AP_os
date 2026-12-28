// /tender-admin/vendors/:id — a vendor's full registration, KYC documents and
// bids, with Approve / Reject (reason required) / Suspend. The vendor is
// emailed the outcome.

import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { tenderAdminApi } from "../../lib/tendersApi.js";
import { VENDOR_STATUS, errMessage, fmtDateTime } from "../../lib/tenderFormat.js";
import BidsTable from "./BidsTable.jsx";
import TenderShell from "./TenderShell.jsx";
import VendorDetails from "./VendorDetails.jsx";
import { Banner, Field, LoadError, Loading, PageHead, StatusChip, Toast } from "./ui.jsx";
import { ENTITY_TYPES } from "./vendorFields.js";

const ENTITY_LABEL = Object.fromEntries(ENTITY_TYPES);

const ACTIONS = {
  approve: {
    label: "Approve",
    tone: "is-blue",
    noteLabel: "Note to the vendor",
    noteHint: "Optional. Included in the approval email.",
    run: (id, note) => tenderAdminApi.approveVendor(id, note),
    done: "Approved. The vendor can now sign in and bid.",
  },
  reject: {
    label: "Reject",
    tone: "is-danger",
    noteLabel: "Reason",
    noteHint: "Sent to the vendor, who can fix the registration and resubmit.",
    required: true,
    run: (id, note) => tenderAdminApi.rejectVendor(id, note),
    done: "Rejected. The vendor has been emailed the reason.",
  },
  suspend: {
    label: "Suspend",
    tone: "is-danger",
    noteLabel: "Reason",
    noteHint: "Recorded on the vendor and shown to them.",
    required: true,
    run: (id, note) => tenderAdminApi.suspendVendor(id, note),
    done: "Suspended. The vendor can no longer see tenders or bid.",
  },
};
const ACTIONS_BY_STATUS = {
  pending: ["approve", "reject"],
  rejected: ["approve"],
  approved: ["suspend"],
  suspended: ["approve"],
};

function ReviewActions({ vendor, onDone }) {
  const [pending, setPending] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const actions = ACTIONS_BY_STATUS[vendor.status] || [];
  const action = pending && ACTIONS[pending];

  const run = async () => {
    if (action.required && !note.trim()) {
      setError(`Enter the ${action.noteLabel.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await action.run(vendor.id, note.trim());
      setPending(null);
      setNote("");
      onDone(action.done);
    } catch (err) {
      setError(errMessage(err, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!pending) {
    return (
      <div className="tp-actions">
        {actions.map((key) => (
          <button key={key} type="button" className={`tp-btn ${ACTIONS[key].tone}`} onClick={() => setPending(key)}>
            {ACTIONS[key].label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="tp-confirm">
      <Field
        id="review-note"
        label={action.noteLabel}
        required={action.required}
        hint={action.noteHint}
        error={error}
      >
        <textarea
          id="review-note"
          className="tp-input tp-textarea"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <div className="tp-actions">
        <button type="button" className={`tp-btn ${action.tone}`} disabled={busy} onClick={run}>
          {busy ? "Working…" : `${action.label} vendor`}
        </button>
        <button
          type="button"
          className="tp-btn is-ghost"
          disabled={busy}
          onClick={() => {
            setPending(null);
            setError(null);
          }}
        >
          Back
        </button>
      </div>
    </div>
  );
}

export default function VendorDetailPage() {
  const { id } = useParams();
  const res = useAsync(() => tenderAdminApi.vendor(id), [id]);
  const [flash, setFlash] = useState(null);
  const v = res.data;

  if (res.loading && !v) {
    return (
      <TenderShell portal="tender_admin" crumb="Vendor">
        <Loading />
      </TenderShell>
    );
  }
  if (res.error) {
    return (
      <TenderShell portal="tender_admin" crumb="Vendor">
        <LoadError error={res.error} onRetry={res.reload} />
      </TenderShell>
    );
  }

  return (
    <TenderShell portal="tender_admin" crumb="Vendor">
      <PageHead
        left={<Link to="/tender-admin?tab=vendors">← Vendor approvals</Link>}
        right={`Vendor · ${VENDOR_STATUS[v.status] || v.status}`}
        title={v.legal_name}
      >
        <div className="tp-meta">
          <StatusChip status={v.status} />
          <span>{ENTITY_LABEL[v.entity_type] || v.entity_type || "—"}</span>
          <span>Submitted {fmtDateTime(v.submitted_at)}</span>
          {v.reviewed_at && <span>Reviewed {fmtDateTime(v.reviewed_at)}</span>}
        </div>
      </PageHead>
      <Toast flash={flash} onClose={() => setFlash(null)} />
      {v.review_note && (
        <Banner tone={v.status === "approved" ? "info" : "warn"} title="Review note">
          <p className="tp-note">{v.review_note}</p>
        </Banner>
      )}

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Decision</h2>
        </div>
        <ReviewActions
          key={v.status}
          vendor={v}
          onDone={(message) => {
            setFlash({ tone: "ok", text: message });
            res.reload();
          }}
        />
      </section>

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Registration</h2>
        </div>
        <VendorDetails vendor={v} />
      </section>

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">
            Bids <span className="tp-count">{v.bids?.length || 0}</span>
          </h2>
        </div>
        <BidsTable bids={v.bids} by="tender" />
      </section>
    </TenderShell>
  );
}
