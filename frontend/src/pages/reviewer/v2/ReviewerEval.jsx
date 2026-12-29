// Reviewer evaluation screen — ported from REVIEWER-UI/os/reviewer.jsx
// (ReviewerEval loader + ReviewerEvalForm + RubricModal).
//
// Seam wiring (plan Task 12 rule 2):
//   * content  ← reviewerApi.getContent(track, appId)
//                 { id, applicationId, track, name, aiSummary, fields[],
//                   sections[], attachments[], evaluation (raw review row|null),
//                   assignment { assignment_id, assigned_at } }
//   * AI numeric block ← content.ai (the content endpoint serves the full
//                 {overall,conf,problem,solution,tech,founders,commit} block,
//                 or null if the app was never AI-scored). Used for the
//                 AI-baseline panel AND the client-side |score−AI|>1.0
//                 disagreement gate. Sourced from the content response so a
//                 deep link works even when the app isn't in the active queue.
//   * first save  → submitReview({...payload, draft:true})  (POST; captures id)
//   * later saves → patchReview(reviewId, {...patch})        (PATCH)
//   * submit      → patchReview(reviewId, {...patch, draft:false})
//                   (or submitReview({...payload, draft:false}) if no draft yet)
//   * rubric      → reviewerApi.getRubric(track)
//
// Read-only (contract C5 / REV-03 / REV-11): content.read_only is true when the
// reviewer is no longer assigned (read_only_reason "unassigned") or the admin
// has already decided the app ("decided"); the form is locked with a banner and
// the backend 409s any write. Track chip + rubric use the EFFECTIVE track.
//
// Countdown (rule 3): derived from editWindowExpiresAt (server locked_at) vs
// Date.now(), ticking locally. Expired → fields locked, Submit disabled,
// Re-open hidden. No review yet / draft → no lock, fields open.
//
// Prev/Next + auto-advance: the queue is walked exactly as the reviewer
// filtered and sorted it in My Queue (lib/reviewerQueueFilters.js, reading
// the queue's sticky filters), never into closed or unassigned rows. The queue
// is refetched on every app change and after a submit; a first submit then
// auto-opens the next app still to review in that filter.
//
// Panel feedback (contract C2): once the reviewer has submitted, the other
// reviewers' feedback and the admins' comments are shown
// (reviewerApi.getPanelFeedback); before that, only a muted note.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import AiSections from "../../../components/AiSections.jsx";
import FullApplication from "../../../components/FullApplication.jsx";
import { pyRound } from "../../../lib/reviewScore.js";
import VipMemoPreview from "../../../components/VipMemoPreview.jsx";
import VipNavigatorMemo from "../../../components/VipNavigatorMemo.jsx";
import { saveBlob, useVipMemoV2, vipMemoV2Filename } from "../../../lib/vipMemoV2.js";
import ProfilePills from "../../../components/ProfilePills.jsx";
import ReviewerFeedback, { AdminDecisionList } from "../../../components/ReviewerFeedback.jsx";
import {
  describeQueueFilters,
  queueNavigation,
  readQueueFilters,
} from "../../../lib/reviewerQueueFilters.js";
import ReviewTabs, { VIP_MEMO_TABS } from "../../leadership/review/ReviewTabs.jsx";
import { useAsync } from "../../../hooks/useAsync.js";
import { reviewerApi } from "../../../lib/reviewerApi.js";
import { relabelDisplayId, trackLabel, isRdi } from "../../../lib/trackLabel.js";
import { applicationsYearLabel, getEffectiveYear } from "../../../lib/cohortYear.js";
import RdiChip from "../../../components/RdiChip.jsx";
import { withRdi } from "../../leadership/applicationSchemas.js";
import { readVipMemo, writeVipMemo } from "../../../lib/vipMemoCache.js";
import { moveBadgeText } from "../../../lib/trackMove";
import {
  LoadingState,
  ErrorState,
  Chip,
  ScoreBar,
  Slider,
  CRIT_LABELS,
  DIM_KEYS,
  AI_DIM_KEYS,
  weightedOverall,
  reviewRowToEvaluation,
  evaluationToPayload,
  evaluationToPatch,
} from "./ui.jsx";
import { DECISION_LABEL } from "./ReviewerHistory.jsx";

// v1-only: the legacy auto-generate memo effect stays limited to the two
// original pilot apps. The v2 (Navigator) memo is not gated by this.
const V1_PILOT_IDS = new Set([
  "0117bc80-98c1-4172-bccd-af61327ac580",
  "c8e45451-b9eb-4bed-8293-7a6782237168",
]);

const MAX_FLAGS = 8;

// Admin's AI Memo / Application strip, minus Reviews: other reviewers'
// feedback is shown only after the reviewer submits (Panel feedback below).
const REVIEWER_MEMO_TABS = VIP_MEMO_TABS.filter((t) => t.id !== "reviews");

// Server codes meaning "this review can no longer be written" (reviewer.py).
// not_your_assignment is the 403 a write gets once the assignment row is gone.
const LOCK_CODES = {
  application_decided: "decided",
  assignment_removed: "unassigned",
  not_your_assignment: "unassigned",
};

// How long "Submitted ✓ — opening next…" stays up before moving on.
const ADVANCE_DELAY_MS = 2500;

// Fallback labels when the server sends no admin_decision bucket (e.g. a 409
// lock discovered mid-session). Never show a raw DB status to the reviewer.
const STATUS_LABEL = {
  rejected: "Rejected",
  jury_review: "Final round",
  offered: "Offered",
  onboarded: "Onboarded",
};

function readOnlyBanner(reason, appStatus, adminDecision, hasSubmitted) {
  if (reason === "decided") {
    const label = DECISION_LABEL[adminDecision] || STATUS_LABEL[appStatus] || "decided";
    return `Decision already made (${label}) — this evaluation is read-only.`;
  }
  return hasSubmitted
    ? "This application is no longer assigned to you — your submitted review is kept and shown read-only."
    : "This application is no longer assigned to you — it can no longer be edited.";
}

// ── Loader ─────────────────────────────────────────────────────────────
export default function ReviewerEval({ track, appId, onBack, onOpen, advanceDelayMs = ADVANCE_DELAY_MS }) {
  const { data: content, loading, error, reload } = useAsync(
    () => reviewerApi.getContent(track, appId),
    [track, appId],
  );
  // AI numeric block is served by the content endpoint itself (content.ai) —
  // no queue lookup, so deep links work regardless of queue membership.
  const aiBlock = content ? content.ai : null;

  // Separate concern: the reviewer's queue, only to place the current app for
  // Prev/Next and the post-submit advance. Refetched on every app change (the
  // component stays mounted across /eval/:a -> /eval/:b) and after a submit,
  // so statuses and removed assignments are current. Failures are quiet: the
  // nav simply stays hidden.
  const [queue, setQueue] = useState(null);
  const queueReq = useRef(0);
  const refreshQueue = useCallback(async () => {
    const id = ++queueReq.current;
    try {
      const rows = await reviewerApi.getQueue();
      const list = Array.isArray(rows) ? rows : [];
      if (id === queueReq.current) setQueue(list);
      return list;
    } catch {
      return null;
    }
  }, []);
  useEffect(() => { refreshQueue(); }, [appId, refreshQueue]);

  // The current app's row as it was when it was opened: its position anchors
  // Prev/Next, so a fresh row that now sorts elsewhere (e.g. by status after
  // submitting) does not move the reviewer's place in the list.
  const anchorRef = useRef({ appId: null, row: null });
  const anchorFor = (rows) => {
    const id = String(appId);
    if (anchorRef.current.appId !== id) {
      const row = (rows || []).find((q) => String(q.id) === id) || null;
      if (!row) return null;
      anchorRef.current = { appId: id, row };
    }
    return anchorRef.current.row;
  };

  const nav = useMemo(() => {
    if (!queue || !onOpen) return { prev: null, next: null, hasPosition: false, remaining: 0, filterLabel: "" };
    const filters = readQueueFilters();
    // Queue row click opens /reviewer/eval/{track}/{row.id}, so the route
    // appId matches row.id.
    const n = queueNavigation(queue, filters, appId, { anchorRow: anchorFor(queue) });
    return { ...n, filterLabel: describeQueueFilters(filters) };
  }, [queue, appId, onOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // After a successful first submit: refetch the queue and find the next app
  // still to review in the reviewer's filter.
  const findNextAfterSubmit = async () => {
    const fresh = await refreshQueue();
    const rows = fresh || queue;
    const filters = readQueueFilters();
    const n = queueNavigation(rows, filters, appId, { anchorRow: anchorFor(rows) });
    return { ...n, filtered: Boolean(describeQueueFilters(filters)) };
  };

  if (loading)
    return (
      <div style={{ padding: "48px 0" }}>
        <LoadingState label="Loading application…" />
      </div>
    );
  if (error)
    return (
      <div style={{ padding: "48px 0" }}>
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  if (!content) return null;

  // Remount per application → isolated form state.
  return (
    <ReviewerEvalForm
      key={track + ":" + appId}
      content={content}
      aiBlock={aiBlock}
      onBack={onBack}
      onPrev={nav.prev && onOpen ? () => onOpen(nav.prev.track, nav.prev.id) : null}
      onNext={nav.next && onOpen ? () => onOpen(nav.next.track, nav.next.id) : null}
      showNav={nav.hasPosition}
      navHint={nav.hasPosition && nav.filterLabel
        ? `Filtered: ${nav.filterLabel}${nav.browsing ? "" : ` — ${nav.remaining} left`}`
        : null}
      onOpenApp={onOpen}
      findNextAfterSubmit={onOpen ? findNextAfterSubmit : null}
      advanceDelayMs={advanceDelayMs}
    />
  );
}

// ── Panel feedback (other reviewers + admin comments, after submit) ─────
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function PanelFeedback({ submitted, panel }) {
  const head = <div className="os-card-title os-mb-sm">Panel feedback</div>;
  if (!submitted || (panel && panel.available === false)) {
    return (
      <div className="os-card soft">
        {head}
        <div className="os-text-sm os-text-dim">Visible after you submit your review.</div>
      </div>
    );
  }
  // Loading, 404 or any error: stay quiet.
  if (!panel || panel === "error") return null;
  const reviews = Array.isArray(panel.reviews) ? panel.reviews : [];
  const decisions = Array.isArray(panel.admin_decisions) ? panel.admin_decisions : [];
  return (
    <div className="os-card soft" data-testid="panel-feedback">
      {head}
      {reviews.length === 0 && decisions.length === 0 && (
        <div className="os-text-sm os-text-dim">No feedback from other reviewers or admins yet.</div>
      )}
      {reviews.map((r) => (
        <article key={r.id} className="review-card" style={{ marginBottom: 12 }}>
          <header className="os-row between" style={{ alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 600 }}>{r.reviewer_name || "Reviewer"}</span>
            <span className="os-text-xs os-text-dim">
              {typeof r.overall === "number" && (
                <span style={{ fontWeight: 700, color: "var(--ink)", marginRight: 6 }}>{pyRound(r.overall, 1).toFixed(1)}</span>
              )}
              {fmtDate(r.submitted_at)}
            </span>
          </header>
          <ReviewerFeedback review={r} />
        </article>
      ))}
      <AdminDecisionList decisions={decisions} title="Admin comments" />
    </div>
  );
}

// ── Rubric modal (fed by reviewerApi.getRubric(track)) ──────────────────
function RubricModal({ onClose, track, cohortYear }) {
  const cohort = track === "sip" ? "VIP" : "TIR";
  const year = cohortYear ?? getEffectiveYear();
  const { data, loading, error, reload } = useAsync(() => reviewerApi.getRubric(track), [track]);
  // Backend rubric shape (rubric.py): { dimensions: [{ key, name, weight,
  // anchors: { "10": "...", "8": "...", ... } }], notes: [] }. The anchors are
  // an OBJECT keyed by score — normalise to entries sorted high→low here.
  const dims = (data && data.dimensions) || [];
  const notes = (data && data.notes) || [];
  const anchorEntries = (anchors) =>
    Object.entries(anchors || {})
      .map(([score, desc]) => ({ score, desc }))
      .sort((a, b) => Number(b.score) - Number(a.score));

  return (
    <div className="os-modal-backdrop" onClick={onClose}>
      <div className="os-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 880 }}>
        <div className="os-modal-head">
          <div>
            <div className="os-text-xs os-text-dim os-uppercase">{cohort}{year ? ` ${year}` : ""} rubric</div>
            <div className="os-h1" style={{ fontSize: 22 }}>Reviewer rubric</div>
          </div>
          <button className="os-btn ghost" onClick={onClose}>Close ✕</button>
        </div>
        <div className="os-modal-body">
          {loading && <LoadingState label="Loading rubric…" />}
          {error && <ErrorState error={error} onRetry={reload} />}
          {!loading && !error && (
            <div className="rubric">
              <p className="rubric-intro">Score each dimension 0–10 using the anchors below.</p>
              {dims.map((v) => (
                <div className="rubric-cat" key={v.key || v.name}>
                  <div className="rubric-cat-name">{v.name}</div>
                  <div className="rubric-anchors">
                    {anchorEntries(v.anchors).map((a) => {
                      const n = String(a.score);
                      const tier = +n >= 8 ? "hi" : +n >= 6 ? "mid" : +n >= 4 ? "lo" : "weak";
                      return (
                        <div className="rubric-anchor" key={n}>
                          <span className={"rubric-score rubric-" + tier}>{n}</span>
                          <span className="rubric-desc">{a.desc}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {notes.length > 0 && (
                <div className="rubric-cat">
                  <div className="rubric-cat-name">Notes</div>
                  <ul className="rubric-notes">
                    {notes.map((nt, i) => <li key={i}>{nt}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Eval form ───────────────────────────────────────────────────────────
function ReviewerEvalForm({
  content, aiBlock, onBack, onPrev, onNext, showNav, navHint,
  onOpenApp, findNextAfterSubmit, advanceDelayMs = ADVANCE_DELAY_MS,
}) {
  // The application object the form reads from. We adapt the content payload
  // to the fields the prototype referenced (name/track/id/assignmentId for the
  // payload; sections/attachments for the full view; ai for the baseline panel).
  const application = {
    id: content.id,
    applicationId: content.applicationId,
    track: content.track,
    assignmentId: content.assignment?.assignment_id,
    name: content.name,
  };

  const initial = reviewRowToEvaluation(content.evaluation);

  const [scores, setScores] = useState(initial.scores);
  const [reco, setReco] = useState(initial.recommendation);
  const [notes, setNotes] = useState(initial.notes);
  const [flags, setFlags] = useState(initial.flags);
  // Disagreement reasons are no longer collected in the UI (the backend no
  // longer requires them). The state is retained as a constant `{}`-style value
  // so the eval→payload/patch mapping keeps emitting `disagree_with_ai`.
  const [disagreements] = useState(initial.disagreements);
  const [reviewId, setReviewId] = useState(initial.reviewId);
  const [submitted, setSubmitted] = useState(initial.status === "submitted");
  const [reopened, setReopened] = useState(false);
  const [expiresAt, setExpiresAt] = useState(initial.editWindowExpiresAt);

  // Local UI-only state.
  const [showRubric, setShowRubric] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [viewApp, setViewApp] = useState(false);
  const [vipMemo, setVipMemo] = useState(null);
  const [vipMemoBusy, setVipMemoBusy] = useState(false);
  const [flagInput, setFlagInput] = useState("");
  const [saveState, setSaveState] = useState("idle");
  const [fieldErrors, setFieldErrors] = useState({ notes: false, dimensions: [] });
  // Set when a write comes back 409 application_decided / assignment_removed
  // (or 403 not_your_assignment).
  const [serverLock, setServerLock] = useState(null);
  // Post-submit auto-advance: { kind: "pending", target, filtered } while the
  // "opening next…" banner is up, { kind: "done", filtered } when nothing is
  // left in the filter.
  const [advance, setAdvance] = useState(null);

  // Panel feedback is fetched only once this reviewer has submitted.
  const [panel, setPanel] = useState(null);
  useEffect(() => {
    if (!submitted) return undefined;
    let live = true;
    Promise.resolve()
      .then(() => reviewerApi.getPanelFeedback(content.track, content.id))
      .then((d) => { if (live) setPanel(d || "error"); }, () => { if (live) setPanel("error"); });
    return () => { live = false; };
  }, [submitted, content.track, content.id]);

  const expired = false; // edit lock removed 2026-06-29 — reviewers edit anytime

  const readOnlyReason = serverLock || (content.read_only ? content.read_only_reason || "decided" : null);
  const readOnly = Boolean(readOnlyReason);
  const effTrack = content.moved_to_track || content.track;
  const cohortYear = content.cohort_year ?? content.application?.cohort_year ?? null;
  const rdiApp = isRdi(content);
  const fullApplication = withRdi(content.application, content.rdi);

  const lockedSubmitted = submitted && !reopened;
  const editable = !lockedSubmitted && !expired && !readOnly;

  // Autosave runs only after a real user edit. Hydrating state from the loaded
  // review (or StrictMode re-running effects) must never write.
  const dirtyRef = useRef(false);
  const edit = (setter) => (v) => {
    dirtyRef.current = true;
    setter(v);
  };
  const setScore = (k) => edit((v) => setScores((prev) => ({ ...prev, [k]: v })));
  const overall = weightedOverall(scores);

  const downloadVipMemo = async (format) => {
    const blob = await reviewerApi.downloadVipMemo(content.track, content.id, format);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vip-memo-${content.id}.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const generateVipMemo = async () => {
    if (content.track !== "sip") return;
    setVipMemoBusy(true);
    try {
      const result = await reviewerApi.generateVipMemo(content.track, content.id);
      setVipMemo(result.memo || null);
      writeVipMemo(content.id, result.memo);
    } finally {
      setVipMemoBusy(false);
    }
  };

  // VIP memo v2 (Navigator) for every effective-VIP app (404 = no memo yet).
  const memoV2 = useVipMemoV2(
    effTrack === "sip" ? content.id : null,
    (appId) => reviewerApi.getVipMemoV2("sip", appId),
  );

  const [memoDownloadError, setMemoDownloadError] = useState(null);
  const [memoTab, setMemoTab] = useState("memo");
  useEffect(() => { setMemoTab("memo"); }, [content.id]);

  const downloadVipMemoV2 = async (format) => {
    try {
      setMemoDownloadError(null);
      const blob = await reviewerApi.downloadVipMemoV2("sip", content.id, format);
      saveBlob(blob, vipMemoV2Filename(memoV2.memo, format));
    } catch (err) {
      setMemoDownloadError(err?.message || "Could not download the VIP memo.");
    }
  };

  useEffect(() => {
    if (content.track !== "sip" || !V1_PILOT_IDS.has(content.id)) return;
    if (memoV2.status !== "missing") return;
    const cached = readVipMemo(content.id);
    if (cached) {
      setVipMemo(cached);
      return;
    }
    generateVipMemo();
    // Memo generation is intentionally automatic only for the two pilot apps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content.track, content.id, memoV2.status]);
  const removeFlag = (i) => edit(setFlags)((prev) => prev.filter((_, j) => j !== i));
  const addFlag = () => {
    const value = flagInput.trim();
    if (!editable || !value || flags.length >= MAX_FLAGS) return;
    edit(setFlags)((prev) => [...prev, value]);
    setFlagInput("");
  };

  const currentEval = { scores, recommendation: reco, notes, flags, disagreements };

  // ── Autosave (debounced 800 ms) ──────────────────────────────────────
  const reviewIdRef = useRef(reviewId);
  reviewIdRef.current = reviewId;
  const savingRef = useRef(false);
  // Bumped when a save finishes while newer edits are pending, so the effect
  // below re-runs and schedules a follow-up save.
  const [flushTick, setFlushTick] = useState(0);

  // Warn before leaving the page with unsaved edits.
  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (dirtyRef.current || savingRef.current) { e.preventDefault(); e.returnValue = ""; }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Auto-advance: open the next app after a short pause — but never while an
  // autosave is still in flight (it would be dropped by the navigation).
  // The parent's onOpen is a fresh function each render; a ref keeps the
  // countdown from restarting when the shell re-renders.
  const openAppRef = useRef(onOpenApp);
  openAppRef.current = onOpenApp;
  useEffect(() => {
    if (!advance || advance.kind !== "pending") return undefined;
    let t;
    const tick = () => {
      if (savingRef.current || dirtyRef.current) { t = setTimeout(tick, 250); return; }
      if (openAppRef.current) openAppRef.current(advance.target.track, advance.target.id);
    };
    t = setTimeout(tick, advanceDelayMs);
    return () => clearTimeout(t);
  }, [advance, advanceDelayMs]);

  // Bumped by "Re-open to edit" so a queue lookup still in flight cannot start
  // an advance for a review the reviewer has since re-opened.
  const advanceGenRef = useRef(0);
  const startAdvance = async () => {
    if (!findNextAfterSubmit) return;
    const gen = advanceGenRef.current;
    let res = null;
    try { res = await findNextAfterSubmit(); } catch { res = null; }
    if (gen !== advanceGenRef.current) return;
    if (!res || !res.hasPosition) return;
    setAdvance(res.upNext
      ? { kind: "pending", target: res.upNext, filtered: res.filtered }
      : { kind: "done", filtered: res.filtered });
  };

  useEffect(() => {
    if (!dirtyRef.current || !editable) return undefined;
    setSaveState("saving");
    const t = setTimeout(async () => {
      if (savingRef.current) return;
      savingRef.current = true;
      dirtyRef.current = false;
      try {
        if (!reviewIdRef.current) {
          // No draft yet → POST a draft and capture the new review id.
          const res = await reviewerApi.submitReview(
            evaluationToPayload(currentEval, { application, draft: true }),
          );
          const newId = res?.review?.id;
          if (newId) setReviewId(newId);
        } else {
          await reviewerApi.patchReview(
            reviewIdRef.current,
            evaluationToPatch(currentEval, {}),
          );
        }
        if (dirtyRef.current) {
          // Edited while this save was in flight → save again.
          setFlushTick((n) => n + 1);
        } else {
          setSaveState("saved");
        }
      } catch (err) {
        // A draft already exists (e.g. created in another tab) — recover its id
        // from the 409 body and switch to PATCH on the next save.
        if (LOCK_CODES[err?.code]) setServerLock(LOCK_CODES[err.code]);
        if (err?.code === "notes_required") setFieldErrors((p) => ({ ...p, notes: true }));
        if (err?.status === 409 && err?.details?.review_id) {
          setReviewId(err.details.review_id);
        }
        setSaveState("error");
      } finally {
        savingRef.current = false;
      }
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scores, reco, notes, flags, disagreements, editable, flushTick]);

  // ── Explicit "Save draft" ────────────────────────────────────────────
  // Flushes the current evaluation immediately using the SAME path the
  // debounced autosave uses (POST draft if no review yet, else PATCH).
  // Reuses the shared saveState ("Saving…/✓ Saved") indicator.
  const saveDraftNow = async () => {
    if (!editable || savingRef.current) return;
    savingRef.current = true;
    setSaveState("saving");
    try {
      if (!reviewIdRef.current) {
        const res = await reviewerApi.submitReview(
          evaluationToPayload(currentEval, { application, draft: true }),
        );
        const newId = res?.review?.id;
        if (newId) setReviewId(newId);
      } else {
        await reviewerApi.patchReview(
          reviewIdRef.current,
          evaluationToPatch(currentEval, {}),
        );
      }
      setSaveState("saved");
    } catch (err) {
      if (LOCK_CODES[err?.code]) setServerLock(LOCK_CODES[err.code]);
      if (err?.status === 409 && err?.details?.review_id) {
        setReviewId(err.details.review_id);
      }
      setSaveState("error");
    } finally {
      savingRef.current = false;
    }
  };

  // ── Submit ───────────────────────────────────────────────────────────
  const validateForSubmit = () => {
    const errs = { notes: false, dimensions: [] };
    if (!notes.trim()) errs.notes = true;
    setFieldErrors(errs);
    return !errs.notes;
  };

  const [submitError, setSubmitError] = useState(null);
  const applyServerError = (err) => {
    if (LOCK_CODES[err?.code]) {
      setServerLock(LOCK_CODES[err.code]);
    } else if (err?.code === "incomplete_review") {
      const missing = err?.details?.missing ?? err?.details?.detail?.missing;
      setSubmitError(
        Array.isArray(missing) && missing.length
          ? `Can't submit yet. Missing: ${missing.join(", ")}.`
          : "Can't submit yet. The evaluation is incomplete (a recommendation is required).",
      );
    } else if (err?.code === "notes_required") {
      setFieldErrors((p) => ({ ...p, notes: true }));
    } else if (err?.status === 423 || err?.code === "review_locked") {
      // Edit window closed server-side — lock the UI.
      setExpiresAt((cur) => cur || new Date(Date.now() - 1000).toISOString());
    }
  };

  const submitEval = async () => {
    if (!validateForSubmit()) return;
    // Only a FIRST submit moves on; re-submitting an edit stays put.
    const firstSubmit = !submitted;
    setSubmitError(null);
    setSaveState("saving");
    // Never run two writes on the same review at once: let an in-flight
    // autosave land first so it cannot overwrite the submitted content.
    while (savingRef.current) await new Promise((r) => setTimeout(r, 50));
    const rid = reviewIdRef.current;
    try {
      if (rid) {
        const res = await reviewerApi.patchReview(
          rid,
          evaluationToPatch(currentEval, { draft: false }),
        );
        if (res?.editWindowExpiresAt) setExpiresAt(res.editWindowExpiresAt);
      } else {
        const res = await reviewerApi.submitReview(
          evaluationToPayload(currentEval, { application, draft: false }),
        );
        if (res?.review?.id) setReviewId(res.review.id);
        if (res?.editWindowExpiresAt) setExpiresAt(res.editWindowExpiresAt);
      }
      dirtyRef.current = false;
      setSubmitted(true);
      setReopened(false);
      setSaveState("saved");
      setFieldErrors({ notes: false, dimensions: [] });
      if (firstSubmit) startAdvance();
    } catch (err) {
      setSaveState("error");
      // If a draft already exists, retry the submit as a PATCH on its id.
      if (err?.status === 409 && err?.details?.review_id) {
        const id = err.details.review_id;
        setReviewId(id);
        try {
          const res = await reviewerApi.patchReview(id, evaluationToPatch(currentEval, { draft: false }));
          if (res?.editWindowExpiresAt) setExpiresAt(res.editWindowExpiresAt);
          dirtyRef.current = false;
          setSubmitted(true);
          setReopened(false);
          setSaveState("saved");
          setFieldErrors({ notes: false, dimensions: [] });
          if (firstSubmit) startAdvance();
          return;
        } catch (err2) {
          applyServerError(err2);
          return;
        }
      }
      applyServerError(err);
    }
  };

  const reopenForEdit = () => {
    advanceGenRef.current += 1;
    setAdvance(null);
    setReopened(true);
  };

  if (viewApp) {
    return (
      <div>
        {/* Pinned below the sticky 60px topbar so the back button stays reachable
            while scrolling, without overlapping the logo / role line. */}
        <div
          style={{
            position: "fixed", top: 60, left: 0, right: 0, zIndex: 29,
            height: 48, boxSizing: "border-box",
            display: "flex", alignItems: "center", padding: "0 20px",
            background: "var(--paper, #fff)",
            borderBottom: "1px solid var(--line, #e3e3e8)",
            boxShadow: "0 2px 8px rgba(15,23,42,0.06)",
          }}
        >
          <button className="os-btn ghost sm" onClick={() => setViewApp(false)}>
            ← Back to evaluation
          </button>
        </div>
        {/* Spacer offsets the fixed back bar so the first section isn't hidden. */}
        <div style={{ height: 48 }} aria-hidden="true" />
        <FullApplication
          track={content.track}
          application={fullApplication}
          applicationId={content.id}
          signedUrl={(id, path) => reviewerApi.fileSignedUrl(content.track, id, path)}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="lp-section-head">
        <div>
          <div className="lp-breadcrumb">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                onBack();
              }}
              style={{ color: "#4a4a52", textDecoration: "none" }}
            >
              My queue
            </a>
            <span style={{ margin: "0 8px", color: "#c8c8d0" }}>/</span>
            <span style={{ color: "#8a8a92" }}>{application.name}</span>
          </div>
          <span className="lp-section-eyebrow" style={{ marginTop: 12 }}>R-2 · ACTIVE EVALUATION</span>
          <h2 className="lp-section-title">
            {application.name} <span className="lp-muted">· scoring</span>
          </h2>
          {(content.applicationId || cohortYear) && (
            <div className="os-text-xs os-text-dim" style={{ marginTop: 4, fontFamily: "var(--font-code)" }}>
              {[relabelDisplayId(content.applicationId), applicationsYearLabel(cohortYear)].filter(Boolean).join(" · ")}
            </div>
          )}
          {moveBadgeText(content.track, content.moved_to_track) && (
            <span style={{ marginLeft: 10, fontSize: 10, fontWeight: 700, letterSpacing: '0.05em',
              background: '#fff4d6', border: '1px solid #e6c34d', color: '#8a6d00',
              borderRadius: 999, padding: '2px 9px' }}>
              {moveBadgeText(content.track, content.moved_to_track)}
            </span>
          )}
          {rdiApp && <RdiChip label="RDI application" style={{ marginLeft: 10, fontSize: 10, padding: "2px 9px" }} />}
          <div className="lp-section-sub">
            Read the application, then score each dimension 0–10. Notes are required to submit.
          </div>
          {readOnly && (
            <div
              role="status"
              style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, fontSize: 13,
                background: "#fff4d6", border: "1px solid #e6c34d", color: "#5c4800" }}
            >
              {readOnlyBanner(readOnlyReason, content.app_status, content.admin_decision, submitted)}
            </div>
          )}
          {advance && (
            <div
              role="status"
              className="rv-advance-banner"
              style={{ marginTop: 10, padding: "8px 12px", borderRadius: 8, fontSize: 13,
                background: "#eaf6ef", border: "1px solid #9fd3b4", color: "#1d5a37",
                display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}
            >
              {advance.kind === "pending" ? (
                <>
                  <span>Submitted ✓ — opening next in your {advance.filtered ? "filter" : "queue"}…</span>
                  <button className="os-btn ghost sm" onClick={() => setAdvance(null)}>Stay here</button>
                  <a href="#" onClick={(e) => { e.preventDefault(); onBack(); }}>Back to queue</a>
                </>
              ) : (
                <>
                  <span>Submitted ✓ — All done in this {advance.filtered ? "filter" : "queue"}.</span>
                  <button className="os-btn sm" onClick={onBack}>Back to queue</button>
                </>
              )}
            </div>
          )}
        </div>
        <div className="lp-section-actions">
          {/* Top line — navigate between applications in the queue. Hidden on
              deep links where the current app isn't in the reviewer's queue. */}
          {showNav && (
            <div className="os-row gap-sm" style={{ alignItems: "center", flexWrap: "wrap" }}>
              {navHint && <span className="os-text-xs os-text-dim rv-nav-hint">{navHint}</span>}
              <button className="os-btn ghost sm" onClick={onPrev} disabled={!onPrev}>
                ← Prev application
              </button>
              <button className="os-btn ghost sm" onClick={onNext} disabled={!onNext}>
                Next application →
              </button>
            </div>
          )}
          {/* Bottom line — actions for the current application */}
          <div className="os-row gap-sm" style={{ alignItems: "center" }}>
            <button className="os-btn secondary" onClick={onBack}>↩ My queue</button>
            {editable && saveState !== "idle" && (
              <span className="saved" style={{ opacity: saveState === "saving" ? 0.5 : 1 }}>
                {saveState === "saving" ? "Saving…" : saveState === "error" ? "⚠ Save failed" : "✓ Saved"}
              </span>
            )}
            {lockedSubmitted ? (
              <>
                <Chip tone="green">Submitted ✓</Chip>
                {!readOnly && <button className="os-btn" onClick={reopenForEdit}>Re-open to edit</button>}
              </>
            ) : (
              <>
                <button className="os-btn ghost" disabled={!editable} onClick={saveDraftNow}>
                  Save draft
                </button>
                <button
                  className="os-btn"
                  disabled={!editable || !notes.trim() || !reco}
                  title={!notes.trim() ? "Add notes to submit" : !reco ? "Choose a recommendation to submit" : ""}
                  onClick={submitEval}
                >
                  {submitted ? "Re-submit evaluation →" : "Submit evaluation →"}
                </button>
                {editable && notes.trim() && !reco && (
                  <span className="saved" role="note">Choose a recommendation to submit</span>
                )}
                {submitError && <span className="inline-error" role="alert">{submitError}</span>}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="os-grid-evaluation">
        {/* LEFT — application */}
        <div className="os-stack">
          {effTrack === "sip" && memoV2.status === "ready" ? (
            /* Same AI Memo / Application tabs as the admin detail page; they
               replace the application card (no AI summary / sections). */
            <div>
              <ReviewTabs tab={memoTab} onChange={setMemoTab} tabs={REVIEWER_MEMO_TABS} className="vipnav-tabs" />
              {memoTab === "memo" && (
                <>
                  {memoDownloadError && <div className="inline-error" role="alert">{memoDownloadError}</div>}
                  <VipNavigatorMemo key={content.id} memo={memoV2.memo} appId={content.id} onDownload={downloadVipMemoV2} />
                </>
              )}
              {memoTab === "application" && (
                <FullApplication
                  track={content.track}
                  application={fullApplication}
                  applicationId={content.id}
                  signedUrl={(id, path) => reviewerApi.fileSignedUrl(content.track, id, path)}
                />
              )}
            </div>
          ) : (
          <div className="os-card">
            <div className="os-card-head">
              <div className="os-card-title">Application · {application.name}</div>
              <div className="os-row gap-sm" style={{ alignItems: "center" }}>
                <ProfilePills
                  alsoInTrack={content.also_in_track ? trackLabel(content.also_in_track) : null}
                  resumeFile={content.application?.resume_file}
                  linkedinUrl={content.application?.linkedin_url}
                  onOpenResume={async () => {
                    const rf = content.application.resume_file;
                    const { url } = await reviewerApi.fileSignedUrl(
                      content.track, content.id, rf.storage_path,
                    );
                    window.open(url, "_blank", "noopener,noreferrer");
                  }}
                />
                <Chip>{trackLabel(effTrack)}</Chip>
                {rdiApp && <RdiChip style={{ marginLeft: 0 }} />}
              </div>
            </div>
            <div className="os-stack">
              {content.aiSummary && (
                <div className="ps-ai-summary">
                  <div className="ps-ai-label">AI summary</div>
                  <p className="ps-ai-text">{content.aiSummary}</p>
                </div>
              )}

              <AiSections variant="dropdown" sections={content.aiSections} />
              {effTrack === "sip" && (
                <div className="vip-memo-actions">
                  {vipMemoBusy && <p className="vip-memo-status">Preparing the investment memo — this can take a moment.</p>}
                  <VipMemoPreview memo={vipMemo} onDownload={downloadVipMemo} generating={vipMemoBusy} />
                </div>
              )}

              <hr className="os-divider" />

              <button className="os-btn secondary os-w-100" onClick={() => setViewApp(true)}>
                View full application →
              </button>
            </div>
          </div>
          )}

          {aiBlock && (
            <div className="os-card soft">
              <div className="os-row between os-mb-sm">
                <div className="os-card-title">AI baseline (for reference only)</div>
                <button
                  className={"os-btn sm " + (showAi ? "ghost" : "highlight")}
                  onClick={() => setShowAi(!showAi)}
                >
                  {showAi ? "Hide AI Scores" : "Show AI Scores"}
                </button>
              </div>
              {showAi ? (
                <div className="os-row gap-lg">
                  <div
                    className="os-num-big"
                    style={{ fontSize: 36, fontFamily: "var(--font-sans)", fontWeight: 800, letterSpacing: "-0.02em", color: "#242424" }}
                  >
                    {aiBlock.overall != null ? Number(aiBlock.overall).toFixed(1) : "—"}
                  </div>
                  <div style={{ flex: 1 }}>
                    {AI_DIM_KEYS.map((k) =>
                      typeof aiBlock[k] === "number" ? (
                        <ScoreBar key={k} label={CRIT_LABELS[k]} kind={k} value={aiBlock[k]} />
                      ) : null,
                    )}
                  </div>
                </div>
              ) : (
                <div className="os-text-sm os-text-dim">
                  AI scores are hidden. Click “Show AI Scores” to reveal them.
                </div>
              )}
              <div className="os-text-xs os-text-dim os-mt-sm">
                AI is a baseline. Score independently — variance is expected and welcome.
              </div>
            </div>
          )}

          <PanelFeedback submitted={submitted} panel={panel} />
        </div>

        {/* RIGHT — scoring */}
        <div className="os-stack">
          <div className="os-card">
            <div className="os-card-head">
              <div className="os-card-title">Your scores</div>
              <button className="os-btn sm ghost" onClick={() => setShowRubric(true)}>Open rubric →</button>
            </div>

            {DIM_KEYS.map((k) => (
              <div key={k} style={{ marginBottom: 16 }}>
                <Slider
                  label={CRIT_LABELS[k]}
                  kind={k}
                  value={scores[k]}
                  onChange={setScore(k)}
                  disabled={!editable}
                />
              </div>
            ))}

            <hr className="os-divider" />

            <div className="os-row between">
              <span className="os-text-xs os-text-dim os-uppercase">Your overall</span>
              <span
                className="os-num-big"
                style={{ fontSize: 34, fontFamily: "var(--font-sans)", fontWeight: 800, letterSpacing: "-0.02em", color: "#3213b7" }}
              >
                {pyRound(overall, 2).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="os-card">
            <div className="os-card-title os-mb-sm">Recommendation</div>
            <div className="os-reco-group">
              <button className={"os-reco-btn yes " + (reco === "yes" ? "active" : "")} disabled={!editable} onClick={() => edit(setReco)("yes")}>
                YES
              </button>
              <button className={"os-reco-btn maybe " + (reco === "maybe" ? "active" : "")} disabled={!editable} onClick={() => edit(setReco)("maybe")}>
                MAYBE
              </button>
              <button className={"os-reco-btn no " + (reco === "no" ? "active" : "")} disabled={!editable} onClick={() => edit(setReco)("no")}>
                NO
              </button>
            </div>
          </div>

          <div className="os-card">
            <div className="os-row between os-mb-sm" style={{ alignItems: "center" }}>
              <div className="os-card-title">
                Notes{" "}
                <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 600, color: "var(--artblue)" }}>
                  (required)
                </span>
              </div>
            </div>
            <textarea
              className="notes-area"
              placeholder="What stood out in your assessment? Key strengths, concerns, or context behind your scores."
              value={notes}
              maxLength={10000}
              onChange={(e) => edit(setNotes)(e.target.value)}
              disabled={!editable}
              style={fieldErrors.notes ? { borderColor: "var(--bad)" } : undefined}
            />
            <div
              className="os-text-xs os-mt-sm"
              style={{ color: notes.trim() && !fieldErrors.notes ? "var(--ink-dim)" : "var(--artblue)" }}
            >
              {notes.trim() ? "Saved automatically as you type." : "Notes are required before you can submit."}
            </div>
          </div>

          <div className="os-card soft">
            <div className="os-row between os-mb-sm">
              <div className="os-card-title">Risk flags raised</div>
              <span className="os-text-xs os-text-dim">
                {flags.length} / {MAX_FLAGS}
              </span>
            </div>
            <div className="os-stack gap-sm">
              {flags.length === 0 && <div className="os-text-sm os-text-dim">No flags raised yet.</div>}
              {flags.map((f, i) => (
                <div key={i} className="os-row gap-sm" style={{ alignItems: "center" }}>
                  <span className="os-chip amber">⚐</span>
                  <span className="os-text-sm" style={{ flex: 1 }}>{f}</span>
                  {editable && (
                    <button
                      className="os-btn sm ghost"
                      style={{ padding: "2px 8px", lineHeight: 1 }}
                      title="Remove flag"
                      onClick={() => removeFlag(i)}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              {editable && flags.length < MAX_FLAGS ? (
                <div className="os-row gap-sm os-mt-sm" style={{ alignItems: "center" }}>
                  <input
                    className="os-input"
                    style={{ flex: 1, fontSize: 13 }}
                    placeholder="Add a short risk flag…"
                    maxLength={80}
                    value={flagInput}
                    onChange={(e) => setFlagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addFlag();
                      }
                    }}
                  />
                  <button className="os-btn sm ghost" onClick={addFlag} disabled={!flagInput.trim()}>
                    + Add flag
                  </button>
                </div>
              ) : flags.length >= MAX_FLAGS ? (
                <div className="os-text-xs os-text-dim os-mt-sm">Maximum of {MAX_FLAGS} flags reached.</div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {showRubric && <RubricModal onClose={() => setShowRubric(false)} track={effTrack} cohortYear={cohortYear} />}
    </div>
  );
}
