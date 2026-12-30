// Wrapper for /admin/platform/* endpoints. Mirrors reviewerApi.js shape.
//
// Every method maps 1:1 to a backend route built + tested in Tasks 8–13:
//   GET  /admin/platform/applications
//   GET  /admin/platform/applications/{track}/{id}
//   POST /admin/platform/applications/{track}/{id}/decision
//   POST /admin/platform/decisions/bulk
//   PATCH /admin/platform/applications/{track}/{id}/meta
//   GET/POST /admin/platform/batches
//   PATCH /admin/platform/batches/{id}
//   POST /admin/platform/batches/{id}/applications
//   GET  /admin/platform/reviewers
//   PATCH /admin/platform/reviewers/{id}
//   POST /admin/platform/reviewers/rebalance
//   GET  /admin/platform/audit-log
//   GET  /admin/platform/analytics/reviewer-calibration
//   GET  /admin/platform/stats
//   GET  /admin/platform/cohort-years
//
// Year scope: every list / count read (pipeline, stats, batches, reviewers,
// jurors, calibration, audit log) and the rebalance call carry the portal's
// selected cohort year (lib/cohortYear.js) — `?year=` on reads, `year` /
// `cohort_year` in the rebalance / batch-create bodies. With no year picked
// nothing is sent and the backend uses its default cohort. Single-application
// reads (detail, memos) are by id and never year-scoped.

import { api } from "./api.js";
import { getSelectedYear, withYear } from "./cohortYear.js";

function buildQuery(params) {
  const entries = Object.entries(params || {}).filter(
    ([, v]) => v !== null && v !== undefined && v !== ""
  );
  if (entries.length === 0) return "";
  return `?${new URLSearchParams(entries).toString()}`;
}

export const adminPlatformApi = {
  getPipeline: (params) =>
    api.get(`/admin/platform/applications${buildQuery(withYear(params))}`),

  getCohortYears: () => api.get(`/admin/platform/cohort-years`),

  getApplication: (track, id) =>
    api.get(`/admin/platform/applications/${track}/${id}`),

  generateVipMemo: (track, id) =>
    api.post(`/admin/platform/applications/${track}/${id}/vip-memo`, {}),
  downloadVipMemo: (track, id, format) =>
    api.download(`/admin/platform/applications/${track}/${id}/vip-memo/download?format=${format}`),
  // VIP memo v2 (Navigator): pre-built JSON for the pilot apps; 404 memo_not_available otherwise.
  getVipMemoV2: (track, id) =>
    api.get(`/admin/platform/applications/${track}/${id}/vip-memo-v2`),
  downloadVipMemoV2: (track, id, format) =>
    api.download(`/admin/platform/applications/${track}/${id}/vip-memo-v2/download?format=${format}`),

  decide: (track, id, body) =>
    api.post(`/admin/platform/applications/${track}/${id}/decision`, body),

  moveTrack: (track, id) =>
    api.post(`/admin/platform/applications/${track}/${id}/move-track`, {}),

  bulkDecide: (body) => api.post(`/admin/platform/decisions/bulk`, body),

  patchMeta: (track, id, body) =>
    api.patch(`/admin/platform/applications/${track}/${id}/meta`, body),

  getBatches: () => api.get(`/admin/platform/batches${buildQuery(withYear())}`),
  createBatch: (body) => {
    const year = getSelectedYear();
    return api.post(`/admin/platform/batches`,
      year == null || body?.cohort_year != null ? body : { ...body, cohort_year: year });
  },
  renameBatch: (id, body) => api.patch(`/admin/platform/batches/${id}`, body),
  assignBatch: (id, body) =>
    api.post(`/admin/platform/batches/${id}/applications`, body),
  removeAppFromBatch: (id, items) =>
    api.post(`/admin/platform/batches/${id}/applications/remove`, { items }),
  unassignBatch: (items) =>
    api.post(`/admin/platform/batches/unassign`, { items }),
  deleteBatch: (id) => api.del(`/admin/platform/batches/${id}`),

  assignBatchReviewers: (batchId, body) =>
    api.post(`/admin/platform/batches/${batchId}/reviewers`, body),
  unassignBatchReviewer: (batchId, reviewerId) =>
    api.del(`/admin/platform/batches/${batchId}/reviewers/${reviewerId}`),

  getReviewers: () => api.get(`/admin/platform/reviewers${buildQuery(withYear())}`),
  getReviewerApplications: (userId) =>
    api.get(`/admin/platform/reviewers/${encodeURIComponent(userId)}/applications${buildQuery(withYear())}`),
  bulkAssignReviewerApps: (userId, items) =>
    api.post(`/admin/platform/reviewers/${encodeURIComponent(userId)}/applications`, { items }),
  bulkRemoveReviewerApps: (userId, items) =>
    api.post(`/admin/platform/reviewers/${encodeURIComponent(userId)}/applications/remove`, { items }),
  patchReviewer: (id, body) =>
    api.patch(`/admin/platform/reviewers/${id}`, body),
  // De-roster a reviewer: revokes the role, releases THEIR assignments only,
  // and keeps every review they submitted. See services/roster_removal.py.
  deleteReviewer: (id) =>
    api.del(`/admin/platform/reviewers/${encodeURIComponent(id)}`),
  rebalance: (body) => api.post(`/admin/platform/reviewers/rebalance`, withYear(body)),

  getAuditLog: (params) =>
    api.get(`/admin/platform/audit-log${buildQuery(withYear(params))}`),

  getCalibration: () =>
    api.get(`/admin/platform/analytics/reviewer-calibration${buildQuery(withYear())}`),

  getStats: () => api.get(`/admin/platform/stats${buildQuery(withYear())}`),

  // ─── Jury v2 ───────────────────────────────────────────────────────────
  getJurors: () => api.get(`/admin/platform/jurors${buildQuery(withYear())}`),
  getJurorApplications: (userId) =>
    api.get(`/admin/platform/jurors/${encodeURIComponent(userId)}/applications${buildQuery(withYear())}`),
  patchJuror: (id, body) => api.patch(`/admin/platform/jurors/${id}`, body),
  // De-roster a jury member: revokes the role, releases their assignments +
  // picks, and clears their invite so the address can be invited again.
  deleteJuror: (id) =>
    api.del(`/admin/platform/jurors/${encodeURIComponent(id)}`),
  createJuryInvites: (invites) =>
    api.post(`/admin/platform/jury/invites`, { invites }),
  enrichJuror: (userId) =>
    api.post(`/admin/platform/jurors/${encodeURIComponent(userId)}/enrich`, {}),
  recomputeRecommendations: (jurorUserId) =>
    api.post(`/admin/platform/jury/recommendations/recompute`,
             jurorUserId ? { juror_user_id: jurorUserId } : {}),
  autoAssignJury: (jurorUserId) =>
    api.post(`/admin/platform/jury/auto-assign`,
             jurorUserId ? { juror_user_id: jurorUserId } : {}),
  decideGate2: (track, id, body) =>
    api.post(`/admin/platform/applications/${track}/${id}/decision`,
             { ...body, gate_stage: "gate2" }),
};
