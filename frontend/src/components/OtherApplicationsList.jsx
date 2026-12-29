// OtherApplicationsList — the applicant's other submissions (any year, both
// programmes), from a staff detail payload's `other_applications`:
//   [{ track, effective_track, id, display_id, cohort_year, status, is_rdi }]
// One line each: ID · programme [RDI] · Applications YYYY · status.
// `statusLabel(status)` maps the raw status to the portal's own wording;
// `onOpen(app)` (optional) makes each line open that application.

import RdiChip from "./RdiChip.jsx";
import { relabelDisplayId, trackLabel, isRdi } from "../lib/trackLabel.js";
import { applicationsYearLabel } from "../lib/cohortYear.js";

const ITEM_STYLE = {
  display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
  padding: "8px 12px", fontSize: 13,
  background: "var(--paper-soft, #fafafc)",
  border: "1px solid var(--line, #e3e3e8)",
  borderRadius: 4,
};

export default function OtherApplicationsList({ apps, statusLabel = (s) => s, onOpen }) {
  const list = Array.isArray(apps) ? apps : [];
  if (list.length === 0) return null;
  return (
    <ul
      data-testid="other-applications"
      style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}
    >
      {list.map((a) => {
        const body = (
          <>
            <span style={{ fontFamily: "var(--font-code, var(--font-mono, monospace))", fontWeight: 600 }}>
              {relabelDisplayId(a.display_id) || (a.id || "").slice(0, 8)}
            </span>
            <span>
              {trackLabel(a.effective_track || a.track)}
              {isRdi(a) && <RdiChip />}
            </span>
            {a.cohort_year && (
              <span style={{ color: "var(--ink-dim, #8a8a92)" }}>{applicationsYearLabel(a.cohort_year)}</span>
            )}
            <span style={{ marginLeft: "auto", fontWeight: 600 }}>{a.status ? statusLabel(a.status) : "—"}</span>
          </>
        );
        return (
          <li key={`${a.track}:${a.id}`} style={ITEM_STYLE}>
            {onOpen ? (
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); onOpen(a); }}
                style={{ display: "contents", color: "inherit", textDecoration: "none" }}
              >
                {body}
              </a>
            ) : body}
          </li>
        );
      })}
    </ul>
  );
}
