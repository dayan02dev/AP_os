// The vendor's bid on one tender: technical and financial PDFs (required), up
// to three other PDFs, an optional quoted amount and note. Submitting again
// replaces the previous bid's files. `previous` (the vendor's existing bid,
// submitted or withdrawn) prefills the amount and note.

import { useState } from "react";
import { vendorApi } from "../../lib/tendersApi.js";
import { acceptingBids, errMessage, fmtBytes, parseAmount } from "../../lib/tenderFormat.js";
import { Banner, Field, FilePick } from "./ui.jsx";

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_OTHERS = 3;
const NOTE_MAX = 2000;
const PDF_ACCEPT = "application/pdf,.pdf";

const isPdf = (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

function fileProblem(file) {
  if (!isPdf(file)) return `"${file.name}" isn't a PDF.`;
  if (file.size > MAX_BYTES) return `"${file.name}" is larger than 20 MB.`;
  return null;
}

const describe = (file) => (file ? `${file.name} · ${fmtBytes(file.size)}` : "");

export default function BidForm({ tender, previous, onDone, onCancel }) {
  const replacing = previous?.status === "submitted";
  const [technical, setTechnical] = useState(null);
  const [financial, setFinancial] = useState(null);
  const [others, setOthers] = useState([]);
  const [amount, setAmount] = useState(previous?.quoted_amount != null ? String(previous.quoted_amount) : "");
  const [note, setNote] = useState(previous?.note || "");
  const [errors, setErrors] = useState({});
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const busy = progress !== null;

  const pick = (key, setter) => ([file]) => {
    const problem = fileProblem(file);
    setErrors((e) => ({ ...e, [key]: problem }));
    if (!problem) setter(file);
  };

  const addOthers = (files) => {
    const problem = files.map(fileProblem).find(Boolean);
    if (problem) {
      setErrors((e) => ({ ...e, others: problem }));
      return;
    }
    if (others.length + files.length > MAX_OTHERS) {
      setErrors((e) => ({ ...e, others: `Attach at most ${MAX_OTHERS} other documents.` }));
      return;
    }
    setErrors((e) => ({ ...e, others: null }));
    setOthers((list) => [...list, ...files]);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const found = {};
    if (!technical) found.technical = "Attach the technical bid.";
    if (!financial) found.financial = "Attach the financial bid.";
    const quoted = parseAmount(amount);
    if (Number.isNaN(quoted) || quoted < 0) found.amount = "Enter the amount in rupees, e.g. 1250000.";
    if (note.length > NOTE_MAX) found.note = `Keep the note under ${NOTE_MAX} characters.`;
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!acceptingBids(tender)) {
      setError("Bids for this tender are closed.");
      return;
    }

    const files = [
      { kind: "technical", file: technical },
      { kind: "financial", file: financial },
      ...others.map((file) => ({ kind: "other", file })),
    ];
    setProgress({ index: 0, total: files.length, name: technical.name });
    try {
      await vendorApi.submitBid(tender.id, { files, quotedAmount: quoted, note: note.trim() }, setProgress);
      onDone(replacing ? "Your bid is replaced." : "Your bid is in. We've emailed you a receipt.");
    } catch (err) {
      setError(errMessage(err, "Couldn't submit your bid."));
    } finally {
      setProgress(null);
    }
  };

  return (
    <form className="tp-form tp-card" onSubmit={submit} noValidate>
      {replacing && (
        <p className="tp-hint">Submitting again replaces your previous files. Attach every document again.</p>
      )}
      <div className="tp-grid">
        <FilePick
          id="bid-technical"
          label="Technical bid (PDF)"
          required
          accept={PDF_ACCEPT}
          disabled={busy}
          fileName={describe(technical)}
          error={errors.technical}
          onFiles={pick("technical", setTechnical)}
        />
        <FilePick
          id="bid-financial"
          label="Financial bid (PDF)"
          required
          accept={PDF_ACCEPT}
          disabled={busy}
          fileName={describe(financial)}
          error={errors.financial}
          onFiles={pick("financial", setFinancial)}
        />
        <div className="tp-field is-wide">
          <FilePick
            id="bid-others"
            label={`Other documents (PDF, up to ${MAX_OTHERS})`}
            accept={PDF_ACCEPT}
            multiple
            disabled={busy || others.length >= MAX_OTHERS}
            fileName={others.length ? `${others.length} attached` : ""}
            buttonText="Add files"
            error={errors.others}
            onFiles={addOthers}
          />
          {others.length > 0 && (
            <ul className="tp-files">
              {others.map((file, i) => (
                <li key={`${file.name}-${i}`}>
                  {describe(file)}{" "}
                  <button
                    type="button"
                    className="tp-link"
                    disabled={busy}
                    onClick={() => setOthers((list) => list.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field id="bid-amount" label="Quoted amount (₹)" hint="Optional" error={errors.amount}>
          <input
            id="bid-amount"
            className="tp-input"
            inputMode="decimal"
            placeholder="e.g. 1250000"
            value={amount}
            disabled={busy}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field
          id="bid-note"
          label="Note"
          hint={`Optional · ${note.length}/${NOTE_MAX}`}
          error={errors.note}
          wide
        >
          <textarea
            id="bid-note"
            className="tp-input tp-textarea"
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="tp-actions">
        <button type="submit" className="tp-btn is-blue" disabled={busy}>
          {busy
            ? progress.index < progress.total
              ? `Uploading ${progress.index + 1} of ${progress.total}…`
              : "Submitting…"
            : replacing
              ? "Replace bid"
              : "Submit bid"}
        </button>
        {onCancel && (
          <button type="button" className="tp-btn is-ghost" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
