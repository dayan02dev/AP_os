// Pieces shared by My applications and the read-only application view:
// the signed-in gate, the page frame, dates and the programme/status chips.

import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.jsx";
import { usePageTheme } from "../../hooks/usePageTheme.jsx";
import { SitePage } from "../../components/site/SiteChrome.jsx";
import { trackLabel } from "../../lib/trackLabel.js";
import "../../styles/applicant.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "2026-10-02" or an ISO timestamp → "02 Oct 2026" (timestamps in IST). Empty-safe. */
export function fmtDate(value) {
  if (!value) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const p = {};
  for (const { type, value: v } of IST_PARTS.formatToParts(d)) p[type] = v;
  return `${p.day} ${MONTHS[Number(p.month) - 1]} ${p.year}`;
}

// Chip colour from the applicant-facing status label (the backend's status
// as a fallback): selected green, not selected red, in review amber.
const STATUS_TONE = {
  selected: "selected",
  "not selected": "not_selected",
  "under review": "under_review",
  evaluated: "under_review",
  shortlisted: "shortlisted",
};
const STATUS_TONE_BY_STATUS = {
  rejected: "not_selected",
  offered: "selected",
  onboarded: "selected",
  accepted: "selected",
  jury_review: "selected",
  under_review: "under_review",
  evaluated: "under_review",
  shortlisted: "shortlisted",
};
export function statusTone(label, status) {
  return STATUS_TONE[(label || "").toLowerCase()] || STATUS_TONE_BY_STATUS[status] || "";
}

/** Programme chip (effective track), RDI chip, status chip. */
export function AppTags({ app, rdiText = "RDI" }) {
  const track = app.effective_track || app.track;
  const tone = statusTone(app.status_label, app.status);
  return (
    <div className="ma-tags">
      <span className={`ma-tg ${track === "sip" ? "sip" : "tir"}`}>{trackLabel(track)}</span>
      {app.is_rdi && <span className="ma-tg rdi">{rdiText}</span>}
      {app.status_label && <span className={tone ? `ma-st ${tone}` : "ma-st"}>{app.status_label}</span>}
    </div>
  );
}

/** "VIP-27001 · Applications 2027 · submitted 02 Oct 2026", skipping unknown parts. */
export function metaLine(app, displayId) {
  return [
    displayId,
    app.cohort_year ? `Applications ${app.cohort_year}` : "",
    app.submitted_at ? `submitted ${fmtDate(app.submitted_at)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ApplicantFrame({ children }) {
  usePageTheme(false);
  return (
    <SitePage>
      <main className="ma">{children}</main>
    </SitePage>
  );
}

/** Signed-in only: signed-out visitors go to sign-in and come back here. */
export function ApplicantGate({ children }) {
  const { isAuthed, loading, user } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <ApplicantFrame>
        <p className="ma-state">Checking your session…</p>
      </ApplicantFrame>
    );
  }
  if (!isAuthed) {
    const next = location.pathname + (location.search || "");
    return <Navigate to={`/apply/signin?next=${encodeURIComponent(next)}`} replace />;
  }
  return children(user);
}

export function LoadError({ text, onRetry }) {
  return (
    <div className="ma-state is-err" role="alert">
      <p>{text}</p>
      {onRetry && (
        <button type="button" className="ma-pill ghost" onClick={() => onRetry()}>
          Try again
        </button>
      )}
    </div>
  );
}
