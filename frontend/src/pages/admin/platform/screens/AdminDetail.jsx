// AdminDetail — A-2 Application Detail (Task 10 faithful port).
//
// Receives { startupId, track, onBack, onPrev, onNext, onDecision }.
// On mount / startupId change → loadDetail(track, startupId) via useAdminData.
//
// Writes:
//   • Admin decision — adminPlatformApi.decide(track, id, { decision, rationale })
//     where decision = BUTTON_TO_DECISION[buttonLabel].
//     After success → onDecision(), which advances the preserved sequence.
//
// No jury panel: the 2026 round had no jury (the Jury Portal is closed — see
// JURY_PORTAL_ENABLED in lib/landing.js). An approved application (status
// jury_review) is shown as "Accepted", matching the admin Accepted tab.
//
// IMPORTANT: Do NOT read window.OS_DATA.STARTUPS. All data comes from loadDetail.

import React, { useState, useEffect, useCallback, useReducer, useMemo, useRef } from "react";
import { loadDetail, useAdminData } from "../../../../hooks/useAdminData";
import { adminPlatformApi } from "../../../../lib/adminPlatformApi";
import { leadershipApi } from "../../../../lib/leadershipApi";
import { BUTTON_TO_DECISION, STATUS_TO_CHIP, chipLabel } from "../../../../lib/adminDataAdapter";
import { pyRound } from "../../../../lib/reviewScore.js";
import { AdminDecisionList, isAutoRationale } from "../../../../components/ReviewerFeedback.jsx";
import VipMemoPreview from "../../../../components/VipMemoPreview.jsx";
import { readVipMemo, writeVipMemo } from "../../../../lib/vipMemoCache";
import { saveBlob, useVipMemoV2, vipMemoV2Filename } from "../../../../lib/vipMemoV2.js";
import { ComparativeReviewModel } from "./ComparativeReviewModel";
import FullApplication from "../../../../components/FullApplication";
import ApplicationSummaryCard from "./ApplicationSummaryCard";
import VipNavigatorMemo from "../../../../components/VipNavigatorMemo.jsx";
import ReviewTabs, { VIP_MEMO_TABS } from "../../../leadership/review/ReviewTabs.jsx";
import { trackLabel } from "../../../../lib/trackLabel";
import { moveButtonLabel, moveBadgeText } from "../../../../lib/trackMove";
import { applicationsYearLabel } from "../../../../lib/cohortYear.js";
import { withRdi } from "../../../leadership/applicationSchemas.js";
import RdiChip from "../../../../components/RdiChip.jsx";
import OtherApplicationsList from "../../../../components/OtherApplicationsList.jsx";
import { isSelected, signedDocKeys } from "../../../../lib/selection";

// ── Criteria metadata (mirrors prototype CRIT_LABELS / METRICS) ─────────────
const METRICS = [
  { key: 'problem',  label: 'Problem Statement Impact and Importance' },
  { key: 'solution', label: 'Completeness, Depth of Solution' },
  { key: 'tech',     label: 'Technical Depth' },
  { key: 'founders', label: 'Professional Profile of Founder' },
  // Rubric v3.2: reviewer "Commitment to be fully available" was removed.
];

// v1-only: the legacy auto-generate memo effect stays limited to the two
// original pilot apps. The v2 (Navigator) memo is not gated by this.
const V1_PILOT_IDS = new Set([
  "0117bc80-98c1-4172-bccd-af61327ac580",
  "c8e45451-b9eb-4bed-8293-7a6782237168",
]);
function getTIRSignalScore(st, key) {
  if (st.tirSignals && st.tirSignals[key] != null) return st.tirSignals[key];
  const seed =
    (st.id || '').charCodeAt((st.id || '').length - 1) +
    key.charCodeAt(0) +
    key.charCodeAt(key.length - 1);
  return parseFloat((6.0 + (seed % 36) * 0.1).toFixed(1));
}

function getTIRSignalOverall(st) {
  const sum = METRICS.reduce((acc, m) => acc + getTIRSignalScore(st, m.key), 0);
  return parseFloat((sum / METRICS.length).toFixed(2));
}

// ── Main component ────────────────────────────────────────────────────────────
// Same reviewer score as the pipeline list (backend admin_query): each review's
// overall is its category-weighted score (reviewer_query._SCORE_WEIGHTS, rubric
// v3.2: four criteria, needs all four, normalised by their sum 88 — a
// historical commitment score is ignored), then the reviews are averaged
// weighted by reviewer weight (reviewer_profiles.weight, default 1). Prefer the
// backend's own number.
const REVIEW_SCORE_WEIGHTS = { problem: 22, solution: 30, tech: 22, founders: 14 };
const REVIEW_SCORE_WSUM = Object.values(REVIEW_SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
export function weightedReviewerScore(reviews, weightById = {}, backendScore = null) {
  if (typeof backendScore === 'number') return backendScore;
  let num = 0, den = 0;
  for (const rv of reviews || []) {
    let total = 0, complete = true;
    for (const [k, w] of Object.entries(REVIEW_SCORE_WEIGHTS)) {
      if (typeof rv[k] !== 'number') { complete = false; break; }
      total += rv[k] * w;
    }
    if (!complete || rv.submittedAt === null) continue;
    const w = typeof weightById[rv.reviewerId] === 'number' ? weightById[rv.reviewerId] : 1;
    // Same two roundings as the backend: each review to 2 dp
    // (_weighted_overall), the weighted mean to 1 dp (reviewer_score).
    num += w * pyRound(total / REVIEW_SCORE_WSUM, 2);
    den += w;
  }
  return den ? pyRound(num / den, 1) : null;
}

// One category's mean across submitted reviews, weighted by the same reviewer
// weights as weightedReviewerScore — so the overall can never sit outside the
// category range. Drafts (submittedAt null) don't count. null = no data.
export function weightedCategoryMean(reviews, key, weightById = {}) {
  let num = 0, den = 0;
  for (const rv of reviews || []) {
    if (typeof rv[key] !== 'number' || rv.submittedAt === null) continue;
    const w = typeof weightById[rv.reviewerId] === 'number' ? weightById[rv.reviewerId] : 1;
    num += w * rv[key];
    den += w;
  }
  return den ? num / den : null;
}

// Chips still at (or before) the 1st gate — only these get the Admin Review
// decide panel. Past it (accepted, offered, onboarded, rejected, withdrawn) the
// detail shows a read-only decision summary instead.
const GATE1_OPEN_CHIPS = new Set(['NEW', 'PROCESSING', 'IN REVIEW', 'EVALUATED', 'HOLD', 'WAITLISTED', 'SHORTLISTED']);

export function AdminDetail({ startupId, track, onBack, onPrev, onNext, onDecision, seqPosition }) {
  const [s, setS] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [viewApp, setViewApp] = useState(false);
  const [memoTab, setMemoTab] = useState("memo");
  const [vipMemo, setVipMemo] = useState(null);
  const [vipMemoBusy, setVipMemoBusy] = useState(false);
  // Decision panel
  const [decision, setDecision] = useState(null);   // 'approve' | 'hold' | 'reject' | 'waitlist'
  const [rationale, setRationale] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionError, setDecisionError] = useState(null);
  const [moveBusy, setMoveBusy] = useState(false);

  const [banner, setBanner] = useState(null);
  const [, forceRefresh] = useReducer(x => x + 1, 0);

  // Reviewer roster → reviewer_user_id → display name (for the consensus cards).
  const { data: reviewerData } = useAdminData('reviewers');
  const reviewersById = useMemo(() => {
    const list = reviewerData?.reviewers ?? [];
    return Object.fromEntries(list.map(r => [r.id, r.name]));
  }, [reviewerData]);
  // IC documents → the same "selected" rule as the Accepted tab (lib/selection):
  // a final-round app is Accepted only once every current memo is signed.
  const { data: icDocData } = useAdminData('icDocuments');
  const signedKeys = useMemo(
    () => (icDocData ? signedDocKeys(icDocData.documents) : null), [icDocData]);
  const weightById = useMemo(() => {
    const list = reviewerData?.reviewers ?? [];
    return Object.fromEntries(list.filter(r => typeof r.weight === 'number').map(r => [r.id, r.weight]));
  }, [reviewerData]);

  // Latest-request guard: a slow response for an earlier app must not overwrite
  // the one now on screen.
  const loadSeq = useRef(0);
  const doLoad = useCallback(async () => {
    if (!startupId || !track) return;
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    setBanner(null);
    setDecisionError(null);
    setVipMemo(null);
    try {
      const d = await loadDetail(track, startupId);
      if (seq !== loadSeq.current) return;
      setS(d);
      // Pre-fill decision from existing adminDecision. Only Approve / Reject
      // have buttons; a hold / waitlist decision has none to preselect.
      const ad = (d.adminDecision || '').toLowerCase();
      if (ad === 'approved') setDecision('approve');
      else if (ad === 'rejected') setDecision('reject');
      else setDecision(null);
      setRationale(d.adminRationale || '');
    } catch (e) {
      if (seq !== loadSeq.current) return;
      setError(e);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [startupId, track]);

  useEffect(() => { doLoad(); }, [doLoad]);

  const generateVipMemo = async () => {
    if (track !== "sip" || !s?.id) return;
    setVipMemoBusy(true);
    try {
      const response = await adminPlatformApi.generateVipMemo("sip", s.id);
      setVipMemo(response.memo || null);
      writeVipMemo(s.id, response.memo);
    } catch (e) {
      setBanner({ kind: "error", text: e?.message || "Could not generate VIP memo." });
    } finally {
      setVipMemoBusy(false);
    }
  };

  // VIP memo v2 (Navigator) for every effective-VIP app (404 = no memo yet).
  const memoV2 = useVipMemoV2(
    s?.id && (s.movedToTrack || track) === "sip" ? s.id : null,
    (appId) => adminPlatformApi.getVipMemoV2("sip", appId),
  );

  useEffect(() => { setMemoTab("memo"); }, [s?.id]);

  const downloadVipMemoV2 = async (format) => {
    if (!s?.id) return;
    try {
      const blob = await adminPlatformApi.downloadVipMemoV2("sip", s.id, format);
      saveBlob(blob, vipMemoV2Filename(memoV2.memo, format));
    } catch (e) {
      setBanner({ kind: "error", text: e?.message || "Could not download VIP memo." });
    }
  };

  useEffect(() => {
    if (track !== "sip" || !V1_PILOT_IDS.has(s?.id)) return;
    if (memoV2.status !== "missing") return;
    const cached = readVipMemo(s.id);
    if (cached) {
      setVipMemo(cached);
      return;
    }
    generateVipMemo();
    // Memo generation is intentionally automatic only for the two pilot apps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id, track, memoV2.status]);

  const downloadVipMemo = async (format) => {
    if (!s?.id) return;
    try {
      const blob = await adminPlatformApi.downloadVipMemo("sip", s.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `vip-memo-${s.id}.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setBanner({ kind: "error", text: e?.message || "Could not download VIP memo." });
    }
  };

  const onApplyDecision = async () => {
    if (!decision || !s) return;
    const apiDecision = BUTTON_TO_DECISION[decision];
    if (!apiDecision) return;

    // Validate rationale requirement
    if (decision === 'reject' && !rationale.trim()) {
      setDecisionError(`A rationale is required to reject this application.`);
      return;
    }

    setDecisionBusy(true);
    setDecisionError(null);
    try {
      await adminPlatformApi.decide(track, s.id, {
        decision: apiDecision,
        rationale: rationale.trim() || undefined,
      });
      setBanner({ kind: 'ok', text: `Decision recorded: ${apiDecision}.` });
      (onDecision || onBack)(s.id);
    } catch (err) {
      const code = err?.details?.code || err?.code;
      if (code === 'illegal_transition') {
        const allowed = err?.details?.allowed || [];
        const hint = allowed.length ? ` Allowed: ${allowed.join(', ')}.` : '';
        setDecisionError(`That decision isn't allowed from the current status.${hint}`);
      } else if (code === 'rationale_required') {
        setDecisionError(err?.details?.message || 'A rationale is required for that decision.');
      } else if (err?.status === 403 || code === 'missing_capability') {
        setDecisionError("You don't have permission to record decisions.");
      } else {
        setDecisionError(err?.details?.message || err?.message || 'Failed to record decision.');
      }
    } finally {
      setDecisionBusy(false);
    }
  };

  const onMoveTrack = async () => {
    if (!s) return;
    // The move flag lives on the NATIVE application row; the `track` prop is the
    // effective/display track under the track-move overlay.
    const nat = s.nativeTrack || track;
    if (!s.movedToTrack) {
      const other = trackLabel(nat === 'tir' ? 'sip' : 'tir');
      if (!window.confirm(`Move this application to ${other} and email the applicant?`)) return;
    }
    setMoveBusy(true);
    setBanner(null);
    try {
      await adminPlatformApi.moveTrack(nat, s.id);
      await doLoad();
      setBanner({ kind: 'ok', text: 'Application track updated.' });
    } catch (err) {
      setBanner({ kind: 'error', text: err?.message || 'Failed to move track.' });
    } finally {
      setMoveBusy(false);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 300 }}>
        <span className="os-text-dim">Loading application…</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className="os-banner" style={{ margin: 24, padding: '16px 20px', background: '#fdecec', border: '1px solid #f3c2c4', borderRadius: 4 }}>
        <div style={{ fontWeight: 600, marginBottom: 6, color: '#b3262b' }}>Failed to load application</div>
        <div style={{ fontSize: 13, color: '#b3262b' }}>{error?.message || 'Unknown error'}</div>
        <button className="os-btn sm ghost" style={{ marginTop: 10 }} onClick={doLoad}>Retry</button>
      </div>
    );
  }
  if (!s) return null;

  // An APPROVED application sits at status jury_review (chip "JURY REVIEW") —
  // the final round. Like the Accepted tab it reads "Accepted" only when every
  // current IC memo is signed (final_selected); otherwise "Final pending".
  const isFinalRound = s.chip === 'JURY REVIEW';
  const isAccepted = isFinalRound && isSelected(
    { status: 'jury_review', nativeTrack: s.nativeTrack || track, id: s.id }, signedKeys);
  const stageLabel = !isFinalRound ? chipLabel(s.chip)
    : isAccepted ? chipLabel(s.chip)
    : signedKeys ? 'Final pending' : 'Final round';
  const isRejected = s.chip === 'REJECTED';
  const gate1Open = GATE1_OPEN_CHIPS.has(s.chip || 'NEW');
  const aiData = s.ai || {};

  // ── Reviewer averages — computed from the REAL submitted reviews (s.reviews).
  //    Categories and the overall share one weighting: each reviewer's weight
  //    (backend reviewer_weights, else the roster's). 0 means "no data".
  const realReviews = Array.isArray(s.reviews) ? s.reviews : [];
  const reviewWeights = { ...weightById, ...(s.reviewerWeights || {}) };
  const reviewerCatAvg = (key) => weightedCategoryMean(realReviews, key, reviewWeights) ?? 0;
  const revOverall = weightedReviewerScore(realReviews, reviewWeights, s.reviewerScore) ?? 0;
  // No jury scores this round — the combined overall is the reviewer overall.
  const combinedOverall = revOverall;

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
            ← Back
          </button>
        </div>
        {/* Spacer offsets the fixed back bar so the first section isn't hidden. */}
        <div style={{ height: 48 }} aria-hidden="true" />
        <FullApplication
          track={s.nativeTrack || track}
          application={withRdi(s.application, s.rdi)}
          applicationId={s.id}
          signedUrl={(id, path) => leadershipApi.fileSignedUrl(id, path)}
        />
      </div>
    );
  }

  return (
    <div>
      {/* ── Nav bar ────────────────────────────────────────────────────────
          Back sits hard left, sequence controls hard right. Prev/Next render
          disabled rather than absent at the ends, so the control does not
          jump position as you walk the list. */}
      <div className="adm-detail-nav">
        <button className="os-btn secondary" onClick={onBack}>← Back to applications</button>
        {seqPosition && (
          <div className="os-row gap-sm" style={{ alignItems: 'center' }}>
            <button className="os-btn ghost sm" disabled={!onPrev}
              onClick={() => onPrev && onPrev()}>← Prev</button>
            <span className="adm-detail-seq os-mono">{seqPosition.index} / {seqPosition.total}</span>
            <button className="os-btn ghost sm" disabled={!onNext}
              onClick={() => onNext && onNext()}>Next →</button>
          </div>
        )}
      </div>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="lp-section-head">
        <div>
          <div className="lp-breadcrumb">
            <a href="#" onClick={(e) => { e.preventDefault(); onBack(); }}
              style={{ color: '#6f6f78', textDecoration: 'none' }}>{applicationsYearLabel(s.cohortYear) || 'Applications'}</a>
            <span style={{ margin: '0 8px', color: '#c8c8d0' }}>/</span>
            <span style={{ color: '#8a8a92' }}>{s.name}</span>
          </div>
          <span className="lp-section-eyebrow" style={{ marginTop: 12 }}>APPLICATION DETAIL</span>
          <h2 className="lp-section-title">
            {s.name}
            {/* Status chip — always, so the stage (incl. Rejected) is visible. */}
            {(() => {
              const c = isRejected ? { bg: '#fdecec', bd: '#f3c2c4', fg: '#b3262b' }
                : isFinalRound ? { bg: '#fff8e6', bd: '#f6d98a', fg: '#9a6206' }
                : { bg: '#f3f0fd', bd: '#cfc4f5', fg: '#3213b7' };
              return (
                <span data-testid="detail-status-chip" style={{
                  marginLeft: 12, fontSize: 10.5, fontWeight: 700,
                  letterSpacing: '0.06em', textTransform: 'uppercase',
                  background: c.bg, border: `1px solid ${c.bd}`, color: c.fg,
                  borderRadius: 999, padding: '3px 11px',
                  display: 'inline-flex', alignItems: 'center', gap: 6, verticalAlign: 'middle',
                }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.fg, flexShrink: 0 }} />
                  {stageLabel}
                </span>
              );
            })()}
            {moveBadgeText(s.nativeTrack || track, s.movedToTrack) && (
              <span style={{
                marginLeft: 12, fontSize: 10.5, fontWeight: 700,
                letterSpacing: '0.06em', textTransform: 'uppercase',
                background: '#fff4d6', border: '1px solid #e6c34d', color: '#8a6d00',
                borderRadius: 999, padding: '3px 11px',
                display: 'inline-flex', alignItems: 'center', gap: 6, verticalAlign: 'middle',
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8a6d00', flexShrink: 0 }} />
                {moveBadgeText(s.nativeTrack || track, s.movedToTrack)}
              </span>
            )}
            {s.isRdi && (
              <RdiChip label="RDI application" style={{ marginLeft: 12, fontSize: 10.5, padding: '3px 11px', letterSpacing: '0.06em', textTransform: 'uppercase' }} />
            )}
          </h2>
          <div className="lp-section-sub">
            {(s.founders || []).join(' · ')} · {s.domain} · {s.stage} · Submitted {s.sub}
          </div>
        </div>
      </div>

      {/* ── Banner ──────────────────────────────────────────────────────────── */}
      {banner && (
        <div className={`os-banner${banner.kind === 'error' ? ' danger' : ''}`}
          style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 4, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, background: banner.kind === 'error' ? '#fdecec' : '#e9f6ef', border: `1px solid ${banner.kind === 'error' ? '#f3c2c4' : '#b7ddc8'}`, color: banner.kind === 'error' ? '#b3262b' : '#1d6b45' }}>
          <span>{banner.text}</span>
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, lineHeight: 1, color: 'inherit' }}
            onClick={() => setBanner(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      {/* ── Two-column layout ────────────────────────────────────────────────── */}
      <div className="os-grid-evaluation">
        {/* LEFT — application & score summaries */}
        <div className="os-stack">
          {memoV2.status === "ready" ? (
            /* Pilot VIP apps: AI Memo / Application / Reviews tabs replace the
               summary card (no AI summary) and the reviewer panel below. */
            <div>
              <ReviewTabs tab={memoTab} onChange={setMemoTab} tabs={VIP_MEMO_TABS} className="vipnav-tabs" />
              {memoTab === "memo" && (
                <VipNavigatorMemo key={s.id} memo={memoV2.memo} appId={s.id} onDownload={downloadVipMemoV2} />
              )}
              {memoTab === "application" && (
                <FullApplication
                  track={s.nativeTrack || track}
                  application={withRdi(s.application, s.rdi)}
                  applicationId={s.id}
                  signedUrl={(id, path) => leadershipApi.fileSignedUrl(id, path)}
                />
              )}
              {memoTab === "reviews" && (<>
                <ComparativeReviewModel startup={s} reviewersById={reviewersById} />
                <AdminDecisionList decisions={s.adminDecisions} title="Decision history" />
              </>)}
            </div>
          ) : (<>
          {/* Application Details Card (shared with the gate) */}
          <ApplicationSummaryCard
            startup={s}
            onViewFullApplication={() => setViewApp(true)}
            memo={vipMemo}
            memoBusy={vipMemoBusy}
            onCreateMemo={generateVipMemo}
            onDownloadMemo={downloadVipMemo}
          />

          {/* Comparative review model — real reviewer evaluations — and every
              admin decision with its rationale (open or past gate 1). */}
          <ComparativeReviewModel startup={s} reviewersById={reviewersById} />
          <AdminDecisionList decisions={s.adminDecisions} title="Decision history" />
          </>)}

          {s.otherApplications?.length > 0 && (
            <div className="os-card">
              <div className="os-card-title os-mb-sm">Other applications from this applicant</div>
              <OtherApplicationsList
                apps={s.otherApplications}
                statusLabel={(st) => chipLabel(STATUS_TO_CHIP[st] || 'NEW')}
              />
            </div>
          )}
        </div>

        {/* RIGHT — Averages, Flags, Reviewer Assignment, Decision */}
        <div className="os-stack">
          {/* Reviewer Scores Card */}
          <div className="os-card">
            <div className="os-card-title os-mb-sm">Reviewer Scores</div>
            <div className="os-stack gap-sm">
              {METRICS.map(m => {
                const revVal = reviewerCatAvg(m.key);
                return (
                  <div key={m.key}>
                    <div className="os-row between os-text-sm">
                      <span className="os-text-soft">{m.label}</span>
                      <span className="os-mono font-bold" style={{ fontWeight: 600 }}>
                        {revVal > 0 ? revVal.toFixed(1) : '—'}
                      </span>
                    </div>
                    <div className="os-scorebar-track" style={{ marginTop: 4 }}>
                      <div className="os-scorebar-fill" style={{ width: (revVal * 10) + '%', background: `var(--cat-${m.key})` }} />
                    </div>
                  </div>
                );
              })}
              <hr className="os-divider" style={{ margin: '8px 0' }} />
              <div className="os-stack gap-xs">
                <div className="os-row between os-text-sm">
                  <span className="os-text-soft" title="Each review's category-weighted overall, averaged by reviewer weight — the same score as the Applications list">
                    Reviewer Overall <span className="os-text-xs os-text-dim">(weighted by reviewer)</span>
                  </span>
                  <span className="os-mono font-bold">{revOverall > 0 ? pyRound(revOverall, 1).toFixed(1) : '—'}</span>
                </div>
                <hr className="os-divider" style={{ margin: '4px 0', borderStyle: 'dashed' }} />
                <div className="os-row between">
                  <span className="os-text-xs os-text-dim os-uppercase" style={{ fontWeight: 700, color: 'var(--accent)' }}>Combined Overall</span>
                  <span className="os-num-big" style={{ fontSize: 26, fontFamily: 'var(--font-sans)', fontWeight: 800, color: 'var(--accent)' }}>
                    {combinedOverall > 0 ? combinedOverall.toFixed(1) : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Flags raised card */}
          <div className="os-card">
            <div className="os-card-title os-mb-sm">Flags Raised</div>
            {s.flags && s.flags.length ? s.flags.map((f, i) => (
              <div key={i} className="os-row gap-sm os-mb-sm">
                <span className="os-chip red" style={{ background: '#fff0f0', color: '#d23b40', border: '1px solid #ffe4e4' }}>⚐</span>
                <span className="os-text-sm" style={{ color: '#4a4a52' }}>{f}</span>
              </div>
            )) : <div className="os-text-dim os-text-sm">No flags raised on this application.</div>}
          </div>

          {/* Admin Decision Card — the 1st-gate panel only while the app is
              still at (or before) Admin Review; past it, a read-only summary. */}
          <div className="os-card">
            {!gate1Open ? (
              <div data-testid="decision-summary">
                <div className="os-text-xs os-text-dim os-uppercase os-mb-sm">DECISION</div>
                <div className="os-text-sm" style={{ fontWeight: 600 }}>
                  {stageLabel}{isFinalRound && !isAccepted && signedKeys ? ' · IC memo not yet approved' : ''}{s.adminDecision ? ` · last admin decision: ${s.adminDecision.toLowerCase()}` : ''}
                </div>
                {s.adminRationale && !isAutoRationale(s.adminRationale) && (
                  <div className="os-text-sm os-text-soft" style={{ marginTop: 6 }}>{s.adminRationale}</div>
                )}
                <div className="os-mt-sm" style={{ fontSize: 12, color: '#6f6f78', fontStyle: 'italic' }}>
                  {isFinalRound
                    ? 'Final accept / reject happens on the Accepted tab.'
                    : 'This application is past Admin Review.'}
                </div>
              </div>
            ) : (<>
            <div className="os-text-xs os-text-dim os-uppercase os-mb-sm">DECIDE</div>
            <div className="os-reco-group" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {[
                { id: 'approve', label: 'Approve', activeStyle: { background: '#3213b7', color: '#fff', borderColor: '#3213b7' } },
                { id: 'reject',  label: 'Reject',  activeStyle: {} },
              ].filter(btn => !(btn.id === 'approve' && s.chip === 'WAITLISTED')).map(btn => (
                <button
                  key={btn.id}
                  className={`os-reco-btn${decision === btn.id ? ` active ${btn.id === 'approve' ? 'yes' : btn.id === 'reject' ? 'no' : 'maybe'}` : ''}`}
                  style={decision === btn.id ? btn.activeStyle : {}}
                  disabled={decisionBusy}
                  onClick={() => { setDecision(btn.id); setDecisionError(null); }}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="os-mt-sm" style={{ fontSize: 12, color: '#6f6f78', fontStyle: 'italic' }}>
              Approval moves the application to the Accepted tab.
            </div>

            <textarea
              className="os-input os-w-100 os-mt"
              rows={3}
              style={{ fontSize: 13.5 }}
              placeholder={
                decision === 'reject'
                  ? 'Rationale (required for reject)…'
                  : 'Rationale (optional for approve)…'
              }
              value={rationale}
              onChange={e => { setRationale(e.target.value); setDecisionError(null); }}
              disabled={decisionBusy}
            />

            {decisionError && (
              <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 4, fontSize: 12.5, background: '#fdecec', border: '1px solid #f3c2c4', color: '#b3262b' }}
                role="alert">{decisionError}</div>
            )}

            <button
              className="os-btn os-w-100 os-mt"
              style={{ background: '#3213b7', color: '#fff', fontWeight: 600 }}
              disabled={decisionBusy || !decision}
              onClick={onApplyDecision}
            >
              {decisionBusy ? 'Recording…' : 'Apply decision'}
            </button>
            </>)}

            <button
              className="os-btn os-w-100 os-mt"
              style={{
                background: s.movedToTrack ? '#8a6d00' : '#f3f0fd',
                color: s.movedToTrack ? '#fff' : '#3213b7',
                fontWeight: 600, border: '1px solid #cfc4f5',
              }}
              disabled={moveBusy}
              onClick={onMoveTrack}
            >
              {moveBusy ? 'Moving…' : moveButtonLabel(s.nativeTrack || track, s.movedToTrack)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
