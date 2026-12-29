import { weightedReviewScore, pyRound } from "./reviewScore.js";

export const STATUS_TO_CHIP = {
  submitted: "NEW", ai_screening: "PROCESSING", under_review: "IN REVIEW",
  evaluated: "EVALUATED", shortlisted: "SHORTLISTED", jury_review: "JURY REVIEW", interview: "JURY REVIEW",
  on_hold: "HOLD", offered: "ACCEPTED", onboarded: "ONBOARDED",
  rejected: "REJECTED", waitlisted: "WAITLISTED", withdrawn: "WITHDRAWN",
};

// Single source of truth for how an admin-portal chip renders: its human label,
// its filter id, and its colour tone. Keyed by the chip value STATUS_TO_CHIP
// produces above. The admin screens (AdminPipeline, AdminDetail, …) MUST read
// their labels/ids/tones from here rather than keeping private per-screen maps —
// that duplication is what once let the "JURY REVIEW" chip drift to "Interview"
// on the pipeline table + detail header while the backend status was jury_review.
// An approved application (status jury_review, or the legacy `interview`) is
// therefore labelled "Accepted" — never "Interview". (It was "Jury review"; the
// 2026 round had no jury, so it reads as the admin Accepted tab it sits in.)
export const CHIP_META = {
  NEW:           { label: "Submitted",    statusId: "submitted",    tone: "" },
  PROCESSING:    { label: "AI screening", statusId: "ai-screening", tone: "" },
  "IN REVIEW":   { label: "Under review", statusId: "under-review", tone: "amber" },
  EVALUATED:     { label: "Evaluated",    statusId: "evaluated",    tone: "purple" },
  SHORTLISTED:   { label: "Shortlisted",  statusId: "shortlisted",  tone: "green" },
  "JURY REVIEW": { label: "Accepted",     statusId: "jury_review",  tone: "blue" },
  ACCEPTED:      { label: "Offered",      statusId: "offered",      tone: "green" },
  ONBOARDED:     { label: "Onboarded",    statusId: "onboarded",    tone: "green" },
  REJECTED:      { label: "Rejected",     statusId: "not-selected", tone: "red" },
  WAITLISTED:    { label: "Waitlisted",   statusId: "waitlisted",   tone: "" },
  HOLD:          { label: "Hold",         statusId: "hold",         tone: "amber" },
  WITHDRAWN:     { label: "Withdrawn",    statusId: "withdrawn",    tone: "" },
};

// Chip → friendly label. Unknown chips fall back to the uppercased chip itself,
// and a missing chip reads "Submitted" — matching the prototype's original
// getFriendlyStatus() exactly (only the JURY REVIEW label changed — now "Accepted").
export function chipLabel(chip) {
  if (!chip) return "Submitted";
  const c = String(chip).toUpperCase();
  return CHIP_META[c]?.label ?? c;
}

// Chip → status-filter id (the id the pipeline STATUSES filter options key on).
export function chipStatusId(chip) {
  if (!chip) return "submitted";
  const c = String(chip).toUpperCase();
  return CHIP_META[c]?.statusId ?? "submitted";
}

// Chip → Chip-component colour tone ("", green, blue, purple, amber, red).
export function chipTone(chip) {
  const c = chip ? String(chip).toUpperCase() : "NEW";
  return CHIP_META[c]?.tone ?? "";
}
export const DECISION_TO_ADMIN = {
  shortlisted: "APPROVED", jury_review: "APPROVED", on_hold: "HOLD", rejected: "REJECTED", waitlisted: "WAITLISTED",
};
export const BUTTON_TO_DECISION = {
  approve: "jury_review", hold: "on_hold", reject: "rejected", waitlist: "waitlisted",
};

function flagColor(status) {
  if (["shortlisted", "interview", "jury_review", "offered", "onboarded"].includes(status)) return "darkgreen";
  if (["under_review", "evaluated"].includes(status)) return "green";
  return "orange";
}

export function adaptPipelineRow(row) {
  return {
    id: row.id,
    applicationId: row.applicationId,
    track: row.track,
    // Native (physical) track for the track-move overlay: `track` above is the
    // effective/display track, but move/decide calls target the native table.
    nativeTrack: row.native_track || row.track,
    name: row.name,
    // TIR organisation (basic_org) — searched by the Applications search box.
    // Needs the backend fetch_pipeline row to send `org`; absent → null.
    org: row.org || null,
    founders: row.founder ? [row.founder] : [],
    email: row.email || null,
    domain: row.industry || "—",
    stage: row.stage || "—",
    ai: { overall: row.ai_score_overall ?? null },
    rev: row.reviewer_score != null ? { overall: row.reviewer_score } : undefined,
    flags: Array.isArray(row.flags) ? row.flags : [],
    variance: null,
    chip: STATUS_TO_CHIP[row.status] || "NEW",
    flag: flagColor(row.status),
    adminDecision: row.decision ? DECISION_TO_ADMIN[row.decision] : undefined,
    hidden: !!row.isHidden,
    archived: !!row.isArchived,
    batch: row.batch || "Unassigned",
    batches: Array.isArray(row.batches)
      ? row.batches
      : (row.batch ? [{ name: row.batch }] : []),
    sub: row.submitted_at ? row.submitted_at.slice(0, 10) : "",
    movedToTrack: row.moved_to_track || null,
    // RDI Scheme application (effective VIP + rdi_apply Yes) and its cohort.
    isRdi: Boolean(row.is_rdi),
    cohortYear: row.cohort_year ?? null,
    jury_assigned: row.jury_assigned ?? 0,
    jury_assigned_names: row.jury_assigned_names || [],
    picked_by: row.picked_by || [],
    picks_ready: Boolean(row.picks_ready),
    gate2_decision: row.gate2_decision ?? null,
    recommendation: row.recommendation || null,
    reviewers: row.reviewers || null,
    reco: row.reco || null,
    // Contract C2 — absent on older backends (callers fall back to the tally).
    reviewCount: row.review_count ?? null,
    gate1_decision: row.gate1_decision,   // undefined = backend predates C2
    // Gate-1 History shows the 1st-gate decision date; `decided_at` is the
    // latest decision of ANY gate, so prefer gate1_decided_at when present.
    decidedAt: row.gate1_decided_at || row.decided_at || null,
    // Raw admin decision (adminDecision above collapses shortlisted/jury_review).
    decision: row.decision || null,
  };
}

export function adaptStats(api) {
  return {
    totals: api.totals || {},
    funnel: api.funnel || {},
    statusCounts: api.status_counts || [],
    // Same counts split per track ([{id, label, tir, sip}]) — drives the
    // per-track jury tab badges. Empty on older backends.
    statusCountsByTrack: api.status_counts_by_track || [],
    aiScores: api.ai_score_overalls || [],
    decisions: api.decisions || {},
    // Contract C1: mutually exclusive stage counts (SUM(stages) == total).
    // null on older backends — callers fall back to totals/funnel.
    pipelineBreakdown: api.pipeline_breakdown || null,
    aiComponentMeans: api.ai_component_means || null,
    aiScoredCount: api.ai_scored_count ?? null,
  };
}

const AI_CAT = { score_problem: "problem", score_completeness: "solution", score_tech: "tech",
  score_founders: "founders", score_commitment: "commit", score_integrity: "integrity" };
// Reviews carry their OWN columns — there is NO score_completeness / score_integrity
// on a review. The reviewer's "Solution" score lives in score_solution.
// Rubric v3.2: reviewer "Commitment" (score_commitment) is no longer a reviewer
// criterion — historical rows still carry it, but it is neither shown nor
// counted. (AI_CAT above keeps commitment: that is the AI screening score.)
const REVIEW_CAT = { score_problem: "problem", score_solution: "solution", score_tech: "tech",
  score_founders: "founders" };

function adaptAi(scr) {
  if (!scr) return { overall: null };
  const out = { overall: scr.score_overall ?? null, conf: null };
  for (const [k, v] of Object.entries(AI_CAT)) if (scr[k] != null) out[v] = scr[k];
  return out;
}
function adaptOneReview(rv) {
  const out = {
    reco: rv.recommendation || rv.reco || null,
    notes: rv.quick_notes || rv.notes || rv.comments || "",
    strengths: rv.strengths || null,
    concerns: rv.concerns || null,
    comments: rv.comments || null,
    disagreements: rv.disagree_with_ai && typeof rv.disagree_with_ai === "object" ? rv.disagree_with_ai : {},
    flags: Array.isArray(rv.flags) ? rv.flags : [],
    reviewerId: rv.reviewer_user_id || null,
    reviewerName: rv.reviewer_name || null,
    submittedAt: rv.submitted_at || null,
    // The raw row, for the shared ReviewerFeedback renderer.
    raw: rv,
  };
  for (const [k, v] of Object.entries(REVIEW_CAT)) if (rv[k] != null) out[v] = rv[k];
  // Overall: the 4-criterion weighted score (22/30/22/14 over 88) — the same
  // number the reviewer and leadership portals show. Commitment is ignored.
  out.overall = weightedReviewScore(rv);
  return out;
}

// Consensus reviewer score for a detail payload: the backend's weighted
// reviewer_score when sent (the same number as the pipeline list), else the
// reviewer-weighted mean of each review's weighted overall. Never a single
// review's score — the Admin Review card merges this over the list row.
function consensusRev(reviews, backendScore, weights) {
  if (typeof backendScore === "number") return { overall: backendScore };
  let num = 0, den = 0;
  for (const rv of reviews) {
    if (typeof rv.overall !== "number") continue;
    const w = typeof weights?.[rv.reviewerId] === "number" ? weights[rv.reviewerId] : 1;
    num += w * rv.overall;
    den += w;
  }
  // 1 dp, like backend admin_query.reviewer_score.
  return den ? { overall: pyRound(num / den, 1) } : undefined;
}

export const adaptReviewer = (r) => ({
  id: r.user_id, name: r.name, email: r.email, weight: r.weight ?? 1.0,
  domains: r.domains || [], domain: (r.domains || []).join(", "), batch: r.batch || "Unassigned",
  batches: r.batches || [],
  assigned: r.assigned, completed: r.completed, progress: r.progress || "0 / 0",
  consistency: r.consistency, last: r.lastActivity, startups: [],
});
export const adaptReviewerApplication = (a) => ({
  id: a.id,
  track: a.track,
  project: a.project || "—",
  industry: a.industry || "—",
  status: a.status,
  chip: STATUS_TO_CHIP[a.status] || "NEW",
  batch: a.batch || null,               // null → UI shows "Random allotment"
  reviewStatus: a.reviewStatus || "pending",
  assignmentId: a.assignment_id || null,
  // Effective (display) track + display ID for the drawer row, and `detached`:
  // a submitted review whose assignment is gone (reviewed, then unassigned).
  effective_track: a.effective_track || null,
  display_id: a.display_id || null,
  detached: Boolean(a.detached),
  isRdi: Boolean(a.is_rdi),
});
// ─── Jury v2 ──────────────────────────────────────────────────────────────
export function adaptJuror(r) {
  return {
    id: r.user_id, name: r.name, email: r.email,
    weight: r.weight ?? 1.0,
    domains: r.domains || [], domain: (r.domains || []).join(", "),
    enrichmentStatus: r.enrichmentStatus || "pending",
    linkedinUrl: r.linkedin_url || null,
    picks: r.picks || "0 / 3", picksSubmitted: r.picksSubmitted ?? 0,
    assigned: r.assigned ?? 0, last: r.lastActivity,
    invite: r.invite || null,
    matchedAt: r.matchedAt || null,
  };
}
export function adaptJurorApplication(r) {
  return {
    id: r.id, track: r.track, project: r.project, industry: r.industry,
    status: r.status, picked: Boolean(r.picked),
  };
}

export const adaptCalibrationRow = (r) => ({
  id: r.user_id, name: r.name, nReviews: r.n_reviews, avgScore: r.avg_score,
  variance: r.avg_variance_vs_ai,
});
export const adaptAuditEntry = (e) => ({ ts: e.ts, actor: e.actor, action: e.action,
  target: e.target, detail: e.detail });
export const adaptBatch = (b) => ({ id: b.id, name: b.name, phase: b.phase || "",
  created: b.created_at, updated: b.updated_at });

export function adaptDetail(d) {
  const founders = [];
  if (d.founder?.name) founders.push(d.founder.name);
  if (d.founder?.affiliation) founders.push(d.founder.affiliation);
  const reviews = Array.isArray(d.reviews) ? d.reviews.filter(r => r.submitted_at) : [];
  const adaptedReviews = reviews.map(adaptOneReview);
  return {
    id: d.id,
    application: d.application || null,
    track: d.track,
    applicationId: d.display_id,
    name: d.project_name,
    founders,
    domain: d.industry?.label || "—",
    stage: d.stage || "—",
    trl: d.application?.tir_trl ?? d.application?.sip_trl ?? "—",
    sub: d.application?.submitted_at ? d.application.submitted_at.slice(0, 10) : "",
    chip: STATUS_TO_CHIP[d.application?.status] || "NEW",
    flag: flagColor(d.application?.status),
    ai: adaptAi(d.ai_screening),
    aiSummary: d.ai_screening?.summary || "",
    aiSections: d.aiSections || null,
    rev: consensusRev(adaptedReviews, d.reviewer_score, d.reviewer_weights),
    reviews: adaptedReviews,
    // Backend reviewer score (weighted like the pipeline list) when sent.
    reviewerScore: d.reviewer_score ?? null,
    // Reviewer weights behind reviewerScore (same weighting for category means).
    reviewerWeights: d.reviewer_weights || null,
    flags: reviews.flatMap((r) => (Array.isArray(r.flags) ? r.flags : [])),
    variance: null,
    adminDecision: d.decision?.decision ? DECISION_TO_ADMIN[d.decision.decision] : undefined,
    adminRationale: d.decision?.rationale || "",
    // Contract C1: every admin_decisions row, newest first (absent → []).
    adminDecisions: Array.isArray(d.admin_decisions) ? d.admin_decisions : [],
    batch: d.batch?.name || "Unassigned",
    assignedReviewers: (d.reviewer_assignments || []).map(a => a.reviewer_user_id),
    // Full enriched assignment rows (carry reviewer_name + reviewer_status from
    // the backend) so the detail card can show names + real status, not IDs.
    reviewerAssignments: Array.isArray(d.reviewer_assignments) ? d.reviewer_assignments : [],
    statusHistory: d.status_history || [],
    hidden: !!d.meta?.is_hidden,
    archived: !!d.meta?.is_archived,
    alsoInTrack: d.also_in_track || null,
    movedToTrack: d.moved_to_track || d.application?.moved_to_track || null,
    nativeTrack: d.native_track || d.track,
    isRdi: Boolean(d.is_rdi),
    cohortYear: d.cohort_year ?? d.application?.cohort_year ?? null,
    // RDI answers + AI extraction (sip apps) and the applicant's other
    // submissions — staff detail contract.
    rdi: d.rdi || null,
    otherApplications: Array.isArray(d.other_applications) ? d.other_applications : [],
  };
}
