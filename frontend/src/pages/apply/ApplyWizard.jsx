// ApplyWizard: the TIR (/apply) and VIP + RDI (/apply-sip) applications, in
// the website design (ARTPARK-TIR-Application.html / -VIP-RDI-Application.html).
//
// Signed in: the draft (GET …/me) loads and resumes at its saved step; each
// Continue saves that step (PATCH …/me); files upload when picked. An
// applicant who already has a submission lands on My applications unless the
// link says ?start=1.
// Not signed in: answers stay in this browser (localStorage, files in memory)
// until the account exists: VIP creates it at step 2, TIR at the last step
// ("Your login"), each with a 6-digit email code. Then everything is saved,
// files uploaded, and (TIR) submitted.
// Intake closed (GET /auth/signup-options) and re-apply locked (403
// reapply_locked, or the overview says not eligible) show their own cards.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../../lib/api.js";
import { signupOptions } from "../../lib/auth.js";
import {
  applicantOverview,
  applyCvToDraft,
  getCv,
  getDraft,
  parseCvPreview,
  removeAttachment,
  saveDraft,
  submitDraft,
  uploadAttachment,
  uploadCv,
  uploadRdiProjectFile,
} from "../../lib/applicationsApi.js";
import { useAuth } from "../../hooks/useAuth.jsx";
import { usePageTheme } from "../../hooks/usePageTheme.jsx";
import { SitePage } from "../../components/site/SiteChrome.jsx";
import StepFields from "../signup/StepFields.jsx";
import { PROGRAMMES, stepsFor } from "./spec.js";
import {
  firstInvalidStep,
  patchFor,
  prefillFromCv,
  stepErrors,
  stepIndexFor,
  stepOfKey,
  storableValues,
  valuesFromRow,
} from "./answers.js";
import { ClosedCard, FinishPanel, LockedCard } from "./ApplyStates.jsx";
import "../../styles/signup.css";

const CV_FILL = {
  tir: ["basic_full_name", "basic_email", "basic_phone", "basic_org", "basic_degree", "linkedin_url", "github_url"],
  sip: ["basic_full_name", "basic_email", "basic_phone", "basic_degree", "linkedin_url", "github_url"],
};
const storeKey = (track) => `ap.apply.${track}`;
const isLocked = (err) => err instanceof ApiError && err.status === 403 && err.code === "reapply_locked";
const isClosedErr = (err) => err instanceof ApiError && err.status === 403 && /submissions_closed$/.test(err.code || "");
const ext = (name) => String(name || "").split(".").pop().toLowerCase();

function errorText(err, fallback) {
  if (err instanceof ApiError && err.status === 429) return "Too many tries. Wait a few minutes and try again.";
  if (err instanceof ApiError && err.status === 0) return "We couldn't reach ARTPARK. Check your connection and try again.";
  return err?.message && err.message !== "Request failed" ? err.message : fallback;
}

function readLocal(track) {
  try {
    return JSON.parse(localStorage.getItem(storeKey(track)) || "null");
  } catch {
    return null;
  }
}

const scrollTo = (el, block = "start") => {
  try {
    el?.scrollIntoView?.({ behavior: "smooth", block });
  } catch {
    /* jsdom */
  }
};

export default function ApplyWizard({ track }) {
  const programme = PROGRAMMES[track];
  const { user, loading, requestOtp, verifyOtp, setPassword, signInWithPassword } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  usePageTheme(false);
  const start = params.get("start") === "1";
  const rdiLink = track === "sip" && params.get("rdi") === "1";

  const [phase, setPhase] = useState("loading"); // loading | wizard | closed | locked | done | redirect | failed
  const [options, setOptions] = useState(null);
  const [lock, setLock] = useState(null);
  const [signedIn, setSignedIn] = useState(false);
  const [values, setValues] = useState({});
  const [step, setStep] = useState(1);
  const [furthest, setFurthest] = useState(1);
  const [errors, setErrors] = useState({});
  const [notes, setNotes] = useState({});
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [restored, setRestored] = useState(false);
  const [codeSentTo, setCodeSentTo] = useState(null);
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [result, setResult] = useState(null);
  const cardRef = useRef(null);
  const startedRef = useRef(false);
  const verifiedRef = useRef(null);

  const rdi = options?.features?.rdi !== false;
  const months = options?.reapply_cooldown_months || 4;
  const steps = useMemo(() => stepsFor(programme, { signedIn, rdi }), [programme, signedIn, rdi]);
  const n = steps.length;
  const cur = steps[Math.min(step, n) - 1];
  // TIR's login step shows the Basic-details email, read-only.
  const view = useMemo(() => ({ ...values, login_email: values.basic_email || "" }), [values]);
  const loginEmail = String(values.basic_email || "").trim().toLowerCase();
  const accountStep = !signedIn && !!cur?.fields.some((f) => f.key === "password");
  const codeStage = accountStep && codeSentTo === loginEmail;

  // ── Loading ──────────────────────────────────────────────────────────────

  const loadSignedIn = useCallback(
    async (account, opts) => {
      const signedSteps = stepsFor(programme, { signedIn: true, rdi: opts?.features?.rdi !== false });
      try {
        const ov = await applicantOverview();
        if (!start && ov?.applications?.length) return setPhase("redirect");
        const p = ov?.programmes?.[track === "sip" ? "vip" : "tir"];
        if (p && p.eligible === false && p.reason !== "closed") {
          setLock(p);
          return setPhase("locked");
        }
      } catch {
        /* overview unavailable: the draft read below still enforces the gate */
      }
      let row;
      try {
        row = await getDraft(track);
      } catch (err) {
        if (isLocked(err)) {
          setLock(err.details);
          return setPhase("locked");
        }
        if (isClosedErr(err)) return setPhase("closed");
        setError(errorText(err, "We couldn't open your application."));
        return setPhase("failed");
      }
      const next = valuesFromRow(signedSteps, row);
      next.basic_email = account?.email || next.basic_email || "";
      if (row?.resume_file_id) {
        const rec = await getCv(track).catch(() => null);
        next.cv = { name: rec?.original_filename || "Your CV", size: rec?.file_size_bytes, resume_id: row.resume_file_id };
      }
      const at = stepIndexFor(signedSteps, row?.current_section) + 1;
      setValues(next);
      setStep(at);
      setFurthest(at);
      setSignedIn(true);
      setPhase("wizard");
    },
    [programme, start, track],
  );

  useEffect(() => {
    if (loading || startedRef.current) return;
    startedRef.current = true;
    const account = user;
    (async () => {
      let opts;
      try {
        opts = await signupOptions();
      } catch {
        // Unknown: offer the form; saving and submitting still check the intake.
        opts = { tir_open: true, sip_open: true };
      }
      setOptions(opts);
      if (opts[programme.intake] === false) return setPhase("closed");
      if (account) return loadSignedIn(account, opts);
      const saved = readLocal(track);
      if (saved?.values) {
        setValues(saved.values);
        setStep(saved.step || 1);
        setFurthest(saved.furthest || saved.step || 1);
        setRestored(Object.values(saved.values).some((v) => (Array.isArray(v) ? v.some((it) => it?.missing) : v?.missing)));
      }
      setPhase("wizard");
    })();
  }, [loading, user, programme, track, loadSignedIn]);

  // Anonymous answers survive a reload (files can't: they are re-attached).
  useEffect(() => {
    if (phase !== "wizard" || signedIn) return;
    try {
      localStorage.setItem(storeKey(track), JSON.stringify({ values: storableValues(values), step, furthest }));
    } catch {
      /* storage full or blocked: the answers stay in memory */
    }
  }, [phase, signedIn, values, step, furthest, track]);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  // ── Answers and files ────────────────────────────────────────────────────

  const fieldOf = (key) => steps.flatMap((s) => s.fields).find((f) => f.key === key);
  const setNoteFor = (key, text) => setNotes((all) => ({ ...all, [key]: text }));
  const setErrorFor = (key, text) => setErrors((all) => ({ ...all, [key]: text }));
  const clearErrorFor = (key) => setErrors(({ [key]: _gone, ...rest }) => rest);

  const lockedNow = (err) => {
    if (isLocked(err)) {
      setLock(err.details);
      setPhase("locked");
      return true;
    }
    if (isClosedErr(err)) {
      setPhase("closed");
      return true;
    }
    return false;
  };

  // Upload one picked file into its slot; resolves to the slot's new value.
  const uploadOne = async (f, file) => {
    if (f.slot === "cv") {
      const rec = await uploadCv(track, file);
      const resumeId = rec?.resume_id || rec?.id;
      // Link it directly (works even when parsing failed), then let the
      // backend copy what it parsed into the profile.
      await saveDraft(track, { resume_file_id: resumeId });
      await applyCvToDraft(track).catch(() => null);
      return { value: { name: rec?.original_filename || file.name, size: file.size, resume_id: resumeId }, parsed: rec?.parsed_data };
    }
    if (f.slot === "rdi") {
      const row = await uploadRdiProjectFile(file);
      return { value: row?.rdi_project_file || { name: file.name, size: file.size } };
    }
    return { value: await uploadAttachment(f.key, file) };
  };

  const pickFiles = async (f, next) => {
    const before = values[f.key];
    const incoming = f.multi ? next.filter((x) => x instanceof File) : next instanceof File ? [next] : [];
    const kept = f.multi ? next.filter((x) => !(x instanceof File)) : [];
    for (const file of incoming) {
      if (f.exts && !f.exts.includes(ext(file.name))) {
        setErrorFor(f.key, `${file.name} isn't an accepted file type (${f.exts.join(", ").toUpperCase()}).`);
        return;
      }
      if (f.maxMb && file.size > f.maxMb * 1024 * 1024) {
        setErrorFor(f.key, `${file.name} is larger than ${f.maxMb}MB.`);
        return;
      }
    }
    if (f.multi && f.maxFiles && kept.length + incoming.length > f.maxFiles) {
      setErrorFor(f.key, `You can attach up to ${f.maxFiles} files.`);
      return;
    }
    clearErrorFor(f.key);
    const pending = incoming.map((file) => ({ name: file.name, size: file.size, file }));

    if (!signedIn) {
      setValues((all) => ({ ...all, [f.key]: f.multi ? [...kept, ...pending] : pending[0] || null }));
      if (f.slot === "cv" && incoming[0]) {
        setNoteFor(f.key, "Reading your CV…");
        try {
          const res = await parseCvPreview(incoming[0]);
          setValues((all) => prefillFromCv(all, res?.parsed, CV_FILL[track]));
          setNoteFor(f.key, "We've pre-filled what we could from your CV. You'll review it in the next step.");
        } catch {
          setNoteFor(f.key, "We couldn't read this CV, so fill in your details yourself. It is still attached.");
        }
      }
      return;
    }

    // Signed in: removals first, then uploads.
    if (f.multi) {
      const removed = (Array.isArray(before) ? before : []).filter((it) => it.file_uuid && !kept.some((k) => k.file_uuid === it.file_uuid));
      for (const it of removed) {
        try {
          const list = await removeAttachment(f.key, it.file_uuid);
          setValues((all) => ({ ...all, [f.key]: list ?? (all[f.key] || []).filter((x) => x.file_uuid !== it.file_uuid) }));
        } catch (err) {
          setErrorFor(f.key, errorText(err, `Couldn't remove ${it.name}. Try again.`));
          return;
        }
      }
    }
    if (!incoming.length) return;
    setValues((all) => ({ ...all, [f.key]: f.multi ? [...(all[f.key] || []).filter((x) => !x.file), ...pending] : pending[0] }));
    setUploading((c) => c + 1);
    setNoteFor(f.key, f.slot === "cv" ? "Uploading and reading your CV…" : "Uploading…");
    try {
      for (const file of incoming) {
        const { value, parsed } = await uploadOne(f, file);
        setValues((all) => {
          const next2 = { ...all, [f.key]: f.multi ? value ?? all[f.key].filter((x) => x.file !== file) : value };
          return parsed ? prefillFromCv(next2, parsed, CV_FILL[track].filter((k) => k !== "basic_email")) : next2;
        });
      }
      setNoteFor(f.key, f.slot === "cv" ? "We've pre-filled what we could from your CV. You'll review it in the next step." : null);
    } catch (err) {
      if (lockedNow(err)) return;
      setValues((all) => ({ ...all, [f.key]: f.multi ? (all[f.key] || []).filter((x) => !x.file) : before ?? null }));
      setNoteFor(f.key, null);
      setErrorFor(f.key, errorText(err, "The upload didn't go through. Try again."));
    } finally {
      setUploading((c) => c - 1);
    }
  };

  const setValue = (key, v) => {
    const f = fieldOf(key);
    if (f?.kind === "file") {
      pickFiles(f, v);
      return;
    }
    setValues((all) => ({ ...all, [key]: v }));
    if (errors[key]) clearErrorFor(key);
    if (key === "basic_email" && codeSentTo) {
      setCodeSentTo(null);
      setCode("");
    }
  };

  // ── Navigation ───────────────────────────────────────────────────────────

  const goTo = (s) => {
    setStep(s);
    setFurthest((m) => Math.max(m, s));
    setErrors({});
    setError(null);
    setNote(null);
    scrollTo(cardRef.current);
  };

  const showErrors = (errs, message = null) => {
    setErrors(errs);
    setError(message);
    requestAnimationFrame(() => {
      const bad = cardRef.current?.querySelector(".cp-f.has-err");
      scrollTo(bad, "center");
      const input = bad?.querySelector("input:not([type=file]),textarea,select,button");
      if (input) setTimeout(() => input.focus?.({ preventScroll: true }), 350);
    });
  };

  // Save this step's answers (signed in). False when it didn't save.
  const saveSteps = async (list, section) => {
    try {
      await saveDraft(track, { ...patchFor(list, view), current_section: section });
      return true;
    } catch (err) {
      if (lockedNow(err)) return false;
      const fields = err instanceof ApiError ? err.details?.fields : null;
      if (fields && typeof fields === "object") {
        showErrors(Object.fromEntries(Object.entries(fields).map(([k, m]) => [k, String(m)])), "Some answers need another look.");
      } else setError(errorText(err, "Couldn't save your answers. Try again."));
      return false;
    }
  };

  const jump = (s) => {
    if (busy) return;
    // Keep what was typed here; Continue and submit check it again.
    if (signedIn && s !== step) saveDraft(track, { ...patchFor([cur], view), current_section: steps[s - 1].slug }).catch(() => null);
    goTo(s);
  };

  const submit = async (list) => {
    const bad = firstInvalidStep(list, view);
    if (bad) {
      goTo(bad.index + 1);
      showErrors(bad.errors, "Some answers need another look before you can submit.");
      return;
    }
    setBusy("Submitting your application…");
    try {
      const res = await submitDraft(track);
      setResult(res);
      setPhase("done");
      scrollTo(document.body);
    } catch (err) {
      if (lockedNow(err)) return;
      const fields = err instanceof ApiError && err.status === 422 ? err.details?.fields : null;
      if (fields && typeof fields === "object") {
        const keys = Object.keys(fields);
        const at = keys.map((k) => stepOfKey(list, k)).filter((i) => i >= 0);
        const target = at.length ? Math.min(...at) : -1;
        if (target >= 0) {
          goTo(target + 1);
          const errs = {};
          for (const k of keys) errs[k === "resume_file_id" ? "cv" : k] = String(fields[k]);
          showErrors(errs, "Some answers need another look before you can submit.");
          return;
        }
        setError(Object.values(fields).join(" "));
        return;
      }
      setError(errorText(err, "Couldn't submit your application. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const sendCode = async (again = false) => {
    setError(null);
    setNote(null);
    setBusy("Sending the code…");
    try {
      await requestOtp(loginEmail, programme.otp);
      setCodeSentTo(loginEmail);
      setResendIn(30);
      if (again) setNote(`We sent a new code to ${loginEmail}.`);
    } catch (err) {
      if (!lockedNow(err)) setError(errorText(err, "Couldn't send the code. Try again."));
    } finally {
      setBusy(null);
    }
  };

  // Upload what was picked before the account existed; returns the values with stored entries.
  const uploadPending = async (vals, list) => {
    let next = vals;
    for (const f of list.flatMap((s) => s.fields)) {
      if (f.kind !== "file") continue;
      const items = Array.isArray(next[f.key]) ? next[f.key] : next[f.key] ? [next[f.key]] : [];
      for (const it of items.filter((x) => x.file)) {
        setBusy(`Uploading ${it.name}…`);
        const { value } = await uploadOne(f, it.file);
        const cur2 = next[f.key];
        next = { ...next, [f.key]: f.multi ? value ?? cur2.filter((x) => x !== it) : value };
      }
    }
    return next;
  };

  // Confirm the code, finish the account, then save everything answered so far.
  const createAccount = async () => {
    setError(null);
    setNote(null);
    let me = verifiedRef.current?.email === loginEmail ? verifiedRef.current.me : null;
    if (!me) {
      const token = code.replace(/\s+/g, "");
      if (!/^\d{6}$/.test(token)) {
        setError("Enter the 6-digit code from the email.");
        return;
      }
      setBusy("Confirming your email…");
      try {
        me = await verifyOtp(loginEmail, token);
        verifiedRef.current = { email: loginEmail, me };
      } catch (err) {
        setBusy(null);
        setError(
          err instanceof ApiError && (err.status === 400 || err.status === 401)
            ? "That code didn't work. Check it, or send a new one."
            : errorText(err, "Couldn't confirm the code. Try again."),
        );
        return;
      }
    }
    const signedSteps = stepsFor(programme, { signedIn: true, rdi });
    try {
      if (!me?.password_set) {
        setBusy("Saving your password…");
        await setPassword(values.password);
        // Setting the password ends the session: sign in again with it.
        await signInWithPassword(loginEmail, values.password);
        verifiedRef.current = { email: loginEmail, me: { ...me, password_set: true } };
      }
      setBusy("Saving your answers…");
      try {
        await getDraft(track);
      } catch (err) {
        if (lockedNow(err)) return;
        throw err;
      }
      const answered = track === "sip" ? signedSteps.slice(0, step) : signedSteps;
      const section = track === "sip" ? signedSteps[step]?.slug : signedSteps[signedSteps.length - 1].slug;
      const saved = { ...values, basic_email: loginEmail };
      const ok = await saveSteps(answered, section);
      if (!ok) return;
      const uploaded = await uploadPending(saved, signedSteps);
      localStorage.removeItem(storeKey(track));
      setValues(uploaded);
      setSignedIn(true);
      setCodeSentTo(null);
      setCode("");
      const kept = me?.password_set ? " This email already had an ARTPARK account, so its existing password stays." : "";
      if (track === "sip") {
        goTo(step + 1);
        if (kept) setNote(`You're signed in.${kept}`);
        return;
      }
      setBusy(null);
      await submit(signedSteps);
    } catch (err) {
      if (!lockedNow(err)) setError(errorText(err, "Couldn't finish creating your account. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const next = async () => {
    if (busy || uploading) return;
    const errs = stepErrors(cur, view);
    if (Object.keys(errs).length) {
      showErrors(errs);
      return;
    }
    setErrors({});
    setError(null);
    if (accountStep) {
      // TIR creates the account last: every earlier answer must be ready first.
      const bad = step === n ? firstInvalidStep(steps.slice(0, -1), view) : null;
      if (bad) {
        goTo(bad.index + 1);
        showErrors(bad.errors, "Some answers need another look before you create your account.");
        return;
      }
      if (codeSentTo === loginEmail) createAccount();
      else sendCode();
      return;
    }
    if (!signedIn) {
      goTo(step + 1);
      return;
    }
    const last = step === n;
    setBusy("Saving…");
    const ok = await saveSteps([cur], last ? cur.slug : steps[step].slug);
    setBusy(null);
    if (!ok) return;
    if (last) submit(steps);
    else goTo(step + 1);
  };

  const back = () => {
    if (step > 1) goTo(step - 1);
    else navigate(signedIn ? "/apply/applications" : "/apply/signup");
  };

  // ── Render ───────────────────────────────────────────────────────────────

  if (phase === "redirect") return <Navigate to="/apply/applications" replace />;

  const pct = `${(step / n) * 100}%`;
  const stepsLeft = step < n ? `${n - step} ${n - step === 1 ? "step" : "steps"} left` : "Last step";
  const nextLabel = codeStage
    ? track === "sip"
      ? "Confirm and continue"
      : "Confirm and submit"
    : accountStep && step === n
      ? "Create my account"
      : signedIn && step === n
        ? "Submit application"
        : "Continue";
  const rdiStep = steps.findIndex((s) => s.rdi) + 1;

  return (
    <SitePage>
      <section className="sg-bg ap-wiz" style={{ padding: "clamp(40px,7vw,88px) 0 clamp(56px,9vw,112px)" }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ maxWidth: 760, margin: "0 auto" }}>
            <h1
              style={{
                position: "relative",
                fontSize: "clamp(36px,6.4vw,80px)",
                lineHeight: 1.05,
                marginTop: 0,
                textAlign: "center",
                textWrap: "balance",
              }}
            >
              {programme.heroLead}
              <span className="tt">{programme.heroTail}</span>
            </h1>
            <p
              style={{
                margin: "22px auto 0",
                maxWidth: 600,
                fontSize: "clamp(16px,2vw,18px)",
                lineHeight: 1.7,
                color: "var(--ink-soft)",
                textAlign: "center",
              }}
            >
              {programme.heroText}
            </p>
          </div>

          {phase === "loading" && (
            <p className="sg-msg" role="status" style={{ textAlign: "center", marginTop: 40 }}>
              Opening your application…
            </p>
          )}
          {phase === "failed" && (
            <div className="sg-closed">
              <div className="sg-card" role="alert">
                <h2 className="sg-h">We couldn't open your application.</h2>
                <p className="sg-intro">{error}</p>
                <div className="cp-nav">
                  <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
                    Try again
                  </button>
                </div>
              </div>
            </div>
          )}
          {phase === "closed" && <ClosedCard programme={programme} nextOpensOn={options?.next_opens_on} signedIn={!!user} />}
          {phase === "locked" && <LockedCard programme={programme} lock={lock} months={months} />}
          {phase === "done" && (
            <div style={{ maxWidth: 760, margin: "0 auto" }}>
              <FinishPanel programme={programme} result={result} />
            </div>
          )}

          {phase === "wizard" && cur && (
            <div className="sg-shell" ref={cardRef}>
              <aside className="sg-side" aria-label="Application steps">
                <div className="sg-side-hd">
                  <span>{programme.sideName}</span>
                  <b>{Math.round(((step - 1) / n) * 100)}% complete</b>
                </div>
                <div className="sg-bar" aria-hidden="true">
                  <i style={{ width: pct }} />
                </div>
                <ol className="sg-steps">
                  {steps.map((s, i) => {
                    const idx = i + 1;
                    const reached = idx <= furthest && idx !== step;
                    const cls = idx === step ? "on" : idx < furthest ? "done" : "";
                    return (
                      <li key={s.slug} className={cls}>
                        {reached ? (
                          <button type="button" onClick={() => jump(idx)} disabled={!!busy}>
                            <i>{idx < furthest ? "✓" : idx}</i>
                            <span>{s.name}</span>
                          </button>
                        ) : (
                          <div aria-current={idx === step ? "step" : undefined}>
                            <i>{idx}</i>
                            <span>{s.name}</span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </aside>
              <div className="sg-card">
                <div className="sg-mtop">
                  <span>
                    <b>
                      Step {step} of {n}
                    </b>{" "}
                    · {cur.name}
                  </span>
                  <span>{stepsLeft}</span>
                </div>
                <div className="sg-bar sg-mbar" aria-hidden="true">
                  <i style={{ width: pct }} />
                </div>
                <div className="sg-kicker">
                  Step {step} of {n}
                </div>
                <h2 className="sg-h">{cur.title}</h2>
                <p className="sg-intro">{cur.intro}</p>
                {step === 1 && (
                  <div className="ap-rule">
                    <p>
                      You can apply to TIR and VIP at the same time. Each programme accepts one application from you every {months}{" "}
                      months.
                    </p>
                    {rdiLink && rdiStep > 0 && (
                      <p>
                        The RDI Scheme is part of this VIP application: say Yes in the RDI Scheme step (step {rdiStep}) to be
                        considered for it.
                      </p>
                    )}
                  </div>
                )}
                {restored && !signedIn && (
                  <p className="sg-msg ap-restored" role="status">
                    Your answers are back. Files aren't kept when the page reloads, so attach them again where asked.
                  </p>
                )}
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    next();
                  }}
                >
                  <StepFields
                    step={cur}
                    values={view}
                    errors={errors}
                    onChange={setValue}
                    idPrefix={`ap-${track}`}
                    notes={notes}
                    disabled={!!busy}
                  />

                  {codeStage && (
                    <div className="sg-code">
                      <label htmlFor="ap-code" className="q">
                        Check your inbox <span className="req">*</span>
                      </label>
                      <span className="hint">
                        Enter the 6-digit code we sent to <strong>{loginEmail}</strong> to confirm it. It can take a minute to
                        arrive; check spam too.
                      </span>
                      <input
                        id="ap-code"
                        className="field sg-code-in"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="000000"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={7}
                        autoFocus
                      />
                      <button type="button" className="sg-link" disabled={!!busy || resendIn > 0} onClick={() => sendCode(true)}>
                        {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
                      </button>
                    </div>
                  )}

                  {(error || note || busy) && (
                    <p className={error ? "sg-msg is-err" : "sg-msg"} role={error ? "alert" : "status"}>
                      {error || busy || note}
                    </p>
                  )}

                  <div className="cp-nav">
                    <button type="button" className="btn btn-ghost" onClick={back} disabled={!!busy}>
                      ← Back
                    </button>
                    <span className="sg-left">{stepsLeft}</span>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={!!busy || uploading > 0}
                      style={{ minHeight: 52, padding: "12px 28px", borderRadius: 999 }}
                    >
                      {busy ? "Working…" : nextLabel} {!busy && <span className="arrow">→</span>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {(phase === "wizard" || phase === "closed") && !user && (
            <div style={{ maxWidth: 760, margin: "0 auto" }}>
              <div style={{ borderTop: "1px dashed var(--line-strong)", marginTop: 40, paddingTop: 24 }}>
                <p style={{ margin: 0, fontSize: 16, textAlign: "center" }}>
                  Already have an account? <Link to={`/apply/signin?next=${encodeURIComponent(programme.path)}`}>Sign in ↗</Link>
                </p>
                <p className="eyebrow" style={{ margin: "28px 0 0", textAlign: "center" }}>
                  By continuing you agree to our terms and data policy
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
    </SitePage>
  );
}
