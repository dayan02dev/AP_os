// Selected cohort (application) year, shared by the admin, leadership and
// reviewer portals.
//
// The year the user picked lives in sessionStorage under `ap.cohortYear`, so it
// survives tab switches and reloads within the browser tab, and every portal
// opened in that tab starts on it. Until a year is picked nothing is stored:
// API calls go out without `?year=` and the backend applies its own default
// (the open cohort, else the latest) — the same year GET /<portal>/cohort-years
// reports as `default_year`, which only labels the header and CSV names.
//
//   getSelectedYear()   picked year or null — what API calls send
//   getEffectiveYear()  picked year, else the API default — what labels show
//   withYear(params)    params + { year } when a year is picked

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export const COHORT_YEAR_KEY = "ap.cohortYear";

const listeners = new Set();
let defaultYear = null;

function emit() {
  for (const fn of listeners) fn();
}

function toYear(v) {
  const n = typeof v === "number" ? v : Number.parseInt(String(v ?? ""), 10);
  return Number.isInteger(n) && n > 2000 && n < 3000 ? n : null;
}

export function getSelectedYear() {
  try {
    return toYear(sessionStorage.getItem(COHORT_YEAR_KEY));
  } catch {
    return null;
  }
}

export function getEffectiveYear() {
  return getSelectedYear() ?? defaultYear;
}

export function setSelectedYear(year) {
  const y = toYear(year);
  if (y == null) return;
  try {
    sessionStorage.setItem(COHORT_YEAR_KEY, String(y));
  } catch {
    // Storage unavailable: nothing to persist, nothing changes.
    return;
  }
  emit();
}

// The API's default year (labels only — API calls never send it).
export function setDefaultYear(year) {
  const y = toYear(year);
  if (y === defaultYear) return;
  defaultYear = y;
  emit();
}

// Forget the picked year and the API default (sign-out / tests).
export function resetCohortYear() {
  try {
    sessionStorage.removeItem(COHORT_YEAR_KEY);
  } catch {
    // ignore
  }
  defaultYear = null;
  emit();
}

export function subscribeCohortYear(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// An explicit `year` in params wins; otherwise the picked year is added.
export function withYear(params) {
  const p = params || {};
  if (p.year != null) return p;
  const y = getSelectedYear();
  return y == null ? p : { ...p, year: y };
}

export function useSelectedYear() {
  return useSyncExternalStore(subscribeCohortYear, getSelectedYear, () => null);
}

export function useEffectiveYear() {
  return useSyncExternalStore(subscribeCohortYear, getEffectiveYear, () => null);
}

const STATE_LABEL = { open: "open now", in_review: "in review", closed: "closed" };

export function cohortStateLabel(entry) {
  return entry?.label || STATE_LABEL[entry?.state] || entry?.state || "";
}

// "Applications 2027" — the context line on an opened application.
export function applicationsYearLabel(year) {
  const y = toYear(year);
  return y == null ? "" : `Applications ${y}`;
}

// GET /<portal>/cohort-years → { default_year, years: [{year, state, label,
// counts:{total,tir,vip,rdi}}] }. Records the default for labels. A failing
// (or missing) fetcher leaves the list empty.
export function useCohortYears(fetchYears) {
  const [years, setYears] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(() => Promise.resolve().then(fetchYears), [fetchYears]);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => {
        if (cancelled) return;
        setYears(Array.isArray(d?.years) ? d.years : []);
        setDefaultYear(d?.default_year);
      })
      .catch(() => { /* the header keeps the plain year */ })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [load]);
  return { years, loaded };
}
