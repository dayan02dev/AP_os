import { useState, useEffect, useCallback, useRef } from "react";
import { adminPlatformApi } from "../lib/adminPlatformApi";
import { icDocumentsApi } from "../lib/icDocumentsApi";
import { useSelectedYear } from "../lib/cohortYear.js";
import {
  adaptPipelineRow, adaptStats, adaptDetail, adaptReviewer,
  adaptReviewerApplication, adaptCalibrationRow, adaptAuditEntry, adaptBatch,
  adaptJuror, adaptJurorApplication,
} from "../lib/adminDataAdapter";

const LOADERS = {
  pipeline: async (params) => {
    const r = await adminPlatformApi.getPipeline(params);
    return { startups: (r.applications || []).map(adaptPipelineRow), total: r.total };
  },
  stats: async () => adaptStats(await adminPlatformApi.getStats()),
  reviewers: async () => {
    const r = await adminPlatformApi.getReviewers();
    return { reviewers: (r.reviewers || []).map(adaptReviewer) };
  },
  reviewerApplications: async ({ userId }) => {
    const r = await adminPlatformApi.getReviewerApplications(userId);
    return { applications: (r.applications || []).map(adaptReviewerApplication) };
  },
  audit: async (params) => {
    const r = await adminPlatformApi.getAuditLog(params);
    return { entries: (r.entries || []).map(adaptAuditEntry) };
  },
  calibration: async () => {
    const r = await adminPlatformApi.getCalibration();
    return { reviewers: (r.reviewers || []).map(adaptCalibrationRow) };
  },
  batches: async () => {
    const r = await adminPlatformApi.getBatches();
    return { batches: (r.batches || []).map(adaptBatch) };
  },
  jurors: async () => {
    const r = await adminPlatformApi.getJurors();
    return { jurors: (r.jurors || []).map(adaptJuror),
             pendingInvites: r.pending_invites || [] };
  },
  jurorApplications: async ({ userId }) => {
    const r = await adminPlatformApi.getJurorApplications(userId);
    return { applications: (r.applications || []).map(adaptJurorApplication) };
  },
  // IC documents, keyed by "<track>:<application_id>" for O(1) row lookup.
  // An application can hold several: `listByKey` has all of them (oldest
  // first); `byKey` keeps the newest one for single-document readers.
  icDocuments: async ({ track } = {}) => {
    const r = await icDocumentsApi.list(track);
    const listByKey = {};
    for (const d of r.documents || []) {
      if (!d || !d.application_id) continue;
      (listByKey[`${d.track}:${d.application_id}`] ||= []).push(d);
    }
    const byKey = {};
    for (const [k, list] of Object.entries(listByKey)) {
      list.sort((a, b) => String(a.uploaded_at || "").localeCompare(String(b.uploaded_at || "")));
      byKey[k] = list[list.length - 1];
    }
    return { documents: r.documents || [], byKey, listByKey };
  },
};

// Every load is scoped to the selected cohort year (the API wrappers add
// `?year=`), so every load refetches when the year changes.
//
// `retries`: re-run a failed load (a timed-out / aborted request) up to that
// many times, `retryDelayMs` apart, before surfacing the error.
export function useAdminData(kind, params, { retries = 0, retryDelayMs = 1500 } = {}) {
  // Data is tagged with the year it was loaded for: right after the year
  // changes, the previous year's rows are not shown (data is null → screens
  // show their loading state) until the new year's load lands. Reloads within
  // the same year keep showing the current rows.
  const [loaded, setLoaded] = useState({ year: undefined, data: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const year = useSelectedYear();
  // Latest-request-wins: an older load that resolves after a newer one must not
  // overwrite the newer data.
  const reqId = useRef(0);
  const reload = useCallback(() => {
    const myReq = ++reqId.current;
    setLoading(true);
    const attempt = (left) => LOADERS[kind](params || {}).catch((e) => {
      if (left <= 0) throw e;
      return new Promise((r) => setTimeout(r, retryDelayMs)).then(() => attempt(left - 1));
    });
    return attempt(retries)
      .then((d) => { if (myReq === reqId.current) { setLoaded({ year, data: d }); setError(null); } })
      .catch((e) => { if (myReq === reqId.current) setError(e); })
      .finally(() => { if (myReq === reqId.current) setLoading(false); });
  }, [kind, key, year, retries, retryDelayMs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { reload(); }, [reload]);
  const data = loaded.year === year ? loaded.data : null;
  return { data, loading: loading || data == null && error == null, error, reload };
}

export async function loadDetail(track, id) {
  return adaptDetail(await adminPlatformApi.getApplication(track, id));
}
