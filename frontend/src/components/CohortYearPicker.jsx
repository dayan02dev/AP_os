// CohortYearPicker — the cohort year in a staff portal header, as a dropdown.
//
// The year keeps the host header's own typography: `renderYear(year)` returns
// the element the header always used (admin/reviewer `<span class="lp-year">`,
// leadership `<em>`). Clicking it opens a menu of every year from
// `fetchYears()` (GET /<portal>/cohort-years) with its application count and
// state; picking one stores it (lib/cohortYear.js), and every year-scoped
// fetch in the portal refetches. Closes on outside click / Escape.
//
// `fetchYears` must be a stable function (define it at module level).

import { useEffect, useRef, useState } from "react";
import {
  cohortStateLabel,
  setSelectedYear,
  useCohortYears,
  useEffectiveYear,
} from "../lib/cohortYear.js";
import "./CohortYearPicker.css";

const defaultRenderYear = (year) => <span className="lp-year">{year}</span>;

function countText(n) {
  return `${n} application${n === 1 ? "" : "s"}`;
}

export default function CohortYearPicker({ fetchYears, renderYear = defaultRenderYear }) {
  const { years } = useCohortYears(fetchYears);
  const year = useEffectiveYear();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (year == null) return null;
  // No list (fetch failed / single unknown year): the plain year, as before.
  if (years.length === 0) return renderYear(year);

  return (
    <span className="cy-picker" ref={rootRef}>
      <button
        type="button"
        className="cy-picker-btn"
        aria-haspopup="listbox"
        aria-expanded={open ? "true" : "false"}
        aria-label={`Application year ${year}. Change year`}
        onClick={() => setOpen((o) => !o)}
      >
        {renderYear(year)}
        <i className="cy-caret" aria-hidden="true">▾</i>
      </button>
      {open && (
        <div className="cy-menu" role="listbox" aria-label="Application year">
          {years.map((y) => {
            const on = y.year === year;
            return (
              <button
                key={y.year}
                type="button"
                role="option"
                aria-selected={on ? "true" : "false"}
                className={on ? "on" : ""}
                onClick={() => { setSelectedYear(y.year); setOpen(false); }}
              >
                <span>Applications {y.year}</span>
                <small>
                  {countText(y.counts?.total ?? 0)}
                  {cohortStateLabel(y) ? ` · ${cohortStateLabel(y)}` : ""}
                </small>
              </button>
            );
          })}
        </div>
      )}
    </span>
  );
}
