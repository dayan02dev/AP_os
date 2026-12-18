// Small building blocks shared by the vendor and Tender Admin pages. Styles
// live in styles/tenders.css under the .tp- prefix.

import { useEffect } from "react";
import {
  BID_FILE_LABEL,
  BID_STATUS,
  DOC_ROLE_LABEL,
  STAGES,
  TENDER_STATUS,
  VENDOR_STATUS,
  fmtBytes,
  fmtDate,
} from "../../lib/tenderFormat.js";

const STATUS_LABEL = { ...TENDER_STATUS, ...VENDOR_STATUS, ...BID_STATUS };
const STATUS_TONE = {
  draft: "dim",
  published: "green",
  closed: "amber",
  awarded: "blue",
  cancelled: "coral",
  pending: "amber",
  approved: "green",
  rejected: "coral",
  suspended: "dim",
  submitted: "green",
  withdrawn: "dim",
};

export function StatusChip({ status }) {
  if (!status) return null;
  return (
    <span className={`tp-chip is-${STATUS_TONE[status] || "dim"}`}>
      <i aria-hidden="true" />
      {STATUS_LABEL[status] || status}
    </span>
  );
}

// Eyebrow row over a hairline, a Trebuchet title and an optional lede: the
// sign-in pages' page head.
export function PageHead({ left, right, title, lede, children }) {
  return (
    <div className="tp-head">
      <div className="tp-eyebrows">
        <span className="tp-eyebrow">{left}</span>
        {right && <span className="tp-eyebrow">{right}</span>}
      </div>
      <h1 className="tp-title">{title}</h1>
      {lede && <p className="tp-lede">{lede}</p>}
      {children}
    </div>
  );
}

export function Banner({ tone = "info", title, children }) {
  return (
    <div className={`tp-banner is-${tone}`} role={tone === "error" ? "alert" : "status"}>
      {title && <p className="tp-banner-title">{title}</p>}
      {children && <div className="tp-banner-body">{children}</div>}
    </div>
  );
}

// Page-level outcome ({tone, text}) pinned to the bottom of the viewport, so
// it is seen wherever the action was taken. Errors stay until dismissed.
export function Toast({ flash, onClose }) {
  useEffect(() => {
    if (!flash || flash.tone === "error") return undefined;
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [flash]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!flash) return null;
  return (
    <div className={`tp-toast is-${flash.tone || "ok"}`} role={flash.tone === "error" ? "alert" : "status"}>
      <span>{flash.text}</span>
      <button type="button" className="tp-toast-x" aria-label="Dismiss" onClick={onClose}>
        ×
      </button>
    </div>
  );
}

export function Loading({ label = "Loading…" }) {
  return <p className="tp-loading">{label}</p>;
}

export function LoadError({ error, onRetry }) {
  return (
    <Banner tone="error" title="Couldn't load this page">
      <p>{error?.message || "Something went wrong."}</p>
      {onRetry && (
        <button type="button" className="tp-link" onClick={() => onRetry()}>
          Try again
        </button>
      )}
    </Banner>
  );
}

export function Req() {
  return (
    <span className="tp-req" aria-hidden="true">
      {" "}
      *
    </span>
  );
}

// Label + control + hint/error. The control must carry id={id}.
export function Field({ id, label, required, hint, error, wide, children }) {
  return (
    <div className={`tp-field${wide ? " is-wide" : ""}${error ? " has-error" : ""}`}>
      <label className="tp-label" htmlFor={id}>
        {label}
        {required && <Req />}
      </label>
      {children}
      {error ? (
        <p className="tp-error" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="tp-hint">{hint}</p>
      )}
    </div>
  );
}

// File picker: a hidden native input behind a square button. onFiles gets an
// array; the input is reset so choosing the same file again still fires.
export function FilePick({
  id,
  label,
  required,
  accept,
  multiple,
  disabled,
  fileName,
  buttonText = "Choose file",
  hint,
  error,
  wide,
  onFiles,
}) {
  return (
    <div className={`tp-field${wide ? " is-wide" : ""}${error ? " has-error" : ""}`}>
      <span className="tp-label" id={`${id}-label`}>
        {label}
        {required && <Req />}
      </span>
      <label className={`tp-filepick${disabled ? " is-disabled" : ""}`} htmlFor={id}>
        <input
          id={id}
          type="file"
          className="tp-sr"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          aria-labelledby={`${id}-label`}
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            if (files.length) onFiles(files);
          }}
        />
        <span className="tp-filepick-btn">{buttonText}</span>
        <span className="tp-filepick-name">{fileName || "No file chosen"}</span>
      </label>
      {error ? (
        <p className="tp-error" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="tp-hint">{hint}</p>
      )}
    </div>
  );
}

// Definition list. items: [label, value, wide?]; empty values show a dash.
export function Dl({ items }) {
  return (
    <dl className="tp-dl">
      {items.map(([label, value, wide]) => (
        <div key={label} className={wide ? "is-wide" : undefined}>
          <dt>{label}</dt>
          <dd>{value === null || value === undefined || value === "" ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}

// The website's stage track. With onPick each stage is a button.
export function StageTrack({ phase = 0, onPick }) {
  return (
    <ol className="tp-track">
      {STAGES.map((label, i) => (
        <li key={label} className={i <= phase ? "is-done" : ""} aria-current={i === phase ? "step" : undefined}>
          <i aria-hidden="true" />
          {onPick ? (
            <button type="button" onClick={() => onPick(i)}>
              {label}
            </button>
          ) : (
            <span>{label}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

function kindClass(kind) {
  const k = String(kind || "").toLowerCase();
  if (k === "pdf") return " is-pdf";
  if (k === "drive") return " is-drive";
  if (k === "docx" || k === "doc") return " is-doc";
  return "";
}

// Tender documents ({id, label, role, kind, url}) as cards.
export function DocCards({ docs }) {
  if (!docs?.length) return <p className="tp-empty">No documents yet.</p>;
  return (
    <div className="tp-docs">
      {docs.map((d) => (
        <a key={d.id || d.url} className="tp-doc" href={d.url} target="_blank" rel="noopener noreferrer">
          <em className={`tp-kind${kindClass(d.kind)}`}>{d.kind || "Link"}</em>
          <b>{d.label}</b>
          <small>{DOC_ROLE_LABEL[d.role] || d.role}</small>
          <span>Open ↗</span>
        </a>
      ))}
    </div>
  );
}

// Bid files ({kind, name, size, url}) as links.
export function BidFileLinks({ files }) {
  if (!files?.length) return <span className="tp-dim">No files</span>;
  return (
    <ul className="tp-files">
      {files.map((f, i) => (
        <li key={`${f.kind}-${i}`}>
          <a href={f.url} target="_blank" rel="noopener noreferrer">
            {BID_FILE_LABEL[f.kind] || f.kind} ↗
          </a>
          <span className="tp-dim">
            {" "}
            {f.name}
            {f.size ? ` · ${fmtBytes(f.size)}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

// KYC documents ({kind, name, size, uploaded_at, url}) with labels by kind.
export function KycDocList({ docs, labels }) {
  if (!docs?.length) return <p className="tp-empty">No documents uploaded.</p>;
  return (
    <ul className="tp-kyc">
      {docs.map((d) => (
        <li key={d.kind}>
          <span className="tp-kyc-kind">{labels[d.kind] || d.kind}</span>
          {d.url ? (
            <a href={d.url} target="_blank" rel="noopener noreferrer">
              {d.name || "Open"} ↗
            </a>
          ) : (
            <span>{d.name}</span>
          )}
          <span className="tp-dim">
            {[fmtBytes(d.size), d.uploaded_at ? `uploaded ${fmtDate(d.uploaded_at)}` : ""].filter(Boolean).join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}
