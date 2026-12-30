// Wrapper for /reviewer/* endpoints. Mirrors leadershipApi.js shape.
//
// Queue / history / assignments / completed reviews carry the selected cohort
// year (`?year=`, see lib/cohortYear.js); with none picked the backend uses its
// default cohort.

import { api } from "./api.js";
import { withYear } from "./cohortYear.js";

function buildQuery(params) {
  const entries = Object.entries(params).filter(
    ([, v]) => v !== null && v !== undefined && v !== ""
  );
  if (entries.length === 0) return "";
  return `?${new URLSearchParams(entries).toString()}`;
}

export const reviewerApi = {
  listAssignments: () => api.get(`/reviewer/assignments${buildQuery(withYear())}`),
  // { default_year, years: [...] } — counts are this reviewer's assignments.
  getCohortYears: () => api.get("/reviewer/cohort-years"),

  getApplication: (track, id) =>
    api.get(`/reviewer/applications/${track}/${id}`),

  getMyReview: (applicationId) =>
    api.get(`/reviewer/reviews/mine?application_id=${encodeURIComponent(applicationId)}`),

  submitReview: (payload) => api.post("/reviewer/reviews", payload),

  patchReview: (reviewId, patch) =>
    api.patch(`/reviewer/reviews/${reviewId}`, patch),

  declineAssignment: (assignmentId, reason) =>
    api.post(`/reviewer/assignments/${assignmentId}/decline`, { reason }),

  listCompletedReviews: (params = {}) =>
    api.get(`/reviewer/reviews${buildQuery(withYear({ mine: true, locked: true, ...params }))}`),

  getQueue: () => api.get(`/reviewer/queue${buildQuery(withYear())}`),
  getContent: (track, id) =>
    api.get(`/reviewer/applications/${track}/${id}/content`),
  generateVipMemo: (track, id) =>
    api.post(`/reviewer/applications/${track}/${id}/vip-memo`),
  downloadVipMemo: (track, id, format) =>
    api.download(`/reviewer/applications/${track}/${id}/vip-memo/download?format=${format}`),
  // VIP memo v2 (Navigator): pre-built JSON for assigned pilot apps; 404 otherwise.
  getVipMemoV2: (track, id) =>
    api.get(`/reviewer/applications/${track}/${id}/vip-memo-v2`),
  downloadVipMemoV2: (track, id, format) =>
    api.download(`/reviewer/applications/${track}/${id}/vip-memo-v2/download?format=${format}`),
  fileSignedUrl: (track, id, storagePath) =>
    api.get(
      `/reviewer/applications/${track}/${id}/files/signed-url?storage_path=${encodeURIComponent(storagePath)}`,
    ),
  getHistory: () => api.get(`/reviewer/history${buildQuery(withYear())}`),
  // Other reviewers' submitted feedback + human admin comments, once the
  // caller has submitted their own review (contract C2).
  getPanelFeedback: (track, id) =>
    api.get(`/reviewer/applications/${track}/${id}/panel-feedback`),
  getRubric: (track) =>
    api.get(`/reviewer/rubric?track=${encodeURIComponent(track)}`),
};
