// SignUpPage: one page to create any ARTPARK account ("Engage with ARTPARK"),
// in the website design (sign-up design: artpark-signup.html).
//
// The visitor picks who they are and fills that track's steps (tracks.js);
// the last step is always "Your login". Creating the account confirms the
// email with a 6-digit code first, then:
//   Careers: sets the password and saves the answers as the live ARTPARK
//     Careers profile (careersProfile.js).
//   Vendor: uploads the documents and registers (vendorSubmit.js); the
//     registration then waits for procurement's approval.
//   Innovator (TIR) / Startup (VIP): offered only while that intake is open
//     (GET /auth/signup-options); the account then continues to the
//     application portal. While closed, the track explains it.
//
// The page also carries the decision helper (Innovator or Startup?).
// Deep links: ?as=innovator|startup|careers|vendor; the older ?track=tir|sip
// and /apply-sip/signup preselect Innovator / Startup.

import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../lib/api.js";
import { signupOptions } from "../lib/auth.js";
import { vendorApi } from "../lib/tendersApi.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { usePageTheme } from "../hooks/usePageTheme.jsx";
import { SitePage } from "../components/site/SiteChrome.jsx";
import StepFields from "./signup/StepFields.jsx";
import { TRACKS, TRACK_KEYS, stepErrors } from "./signup/tracks.js";
import { saveCareersProfile } from "./signup/careersProfile.js";
import { registerVendor } from "./signup/vendorSubmit.js";
import "../styles/signup.css";

const SITE = "https://www.artpark.in";
const CAREERS_URL = (import.meta.env.VITE_CAREERS_URL || `${SITE}/careers`).replace(/\/+$/, "");

const VENDOR_STATUS = {
  pending: "Your vendor registration is with us and waiting for approval. We'll email you when it's approved.",
  approved: "Your vendor registration is approved. Open the vendor portal to see open tenders and bid.",
  rejected: "Your vendor registration needs changes. Open the vendor portal to see why, update it and send it again.",
  suspended: "Your vendor account is suspended. Write to connect@artpark.in to find out more.",
};

// Decision helper: Innovator or Startup?
const QUESTIONS = [
  "Do you have a team figured out?",
  "Do you have some knowledge of the problem you are addressing and the product you are building?",
  "Do you have an early prototype of your solution ready?",
  "Have you spoken to and identified your first customer or industry?",
];
export function helperScores(answers) {
  let innovator = 0;
  let startup = 0;
  QUESTIONS.forEach((_, i) => {
    const a = answers[i];
    if (a === undefined) return;
    if (i === 1) {
      if (a) {
        innovator += 1;
        startup += 1;
      }
    } else if (a) startup += 1;
    else innovator += 1;
  });
  return { innovator, startup, winner: startup > innovator ? "startup" : "innovator" };
}

function initialTrack(params, pathname) {
  const as = params.get("as");
  if (TRACKS[as]) return as;
  const track = params.get("track");
  if (track === "sip" || pathname.startsWith("/apply-sip")) return "startup";
  if (track === "tir") return "innovator";
  return null;
}

function errorText(err, fallback) {
  if (err instanceof ApiError && err.status === 429) return "Too many tries. Wait a few minutes and try again.";
  return err?.message || fallback;
}

const scrollTop = () => {
  try {
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch {
    /* jsdom */
  }
};

export default function SignUpPage() {
  const { requestOtp, verifyOtp, setPassword, signInWithPassword } = useAuth();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  usePageTheme(false);

  const nextParam = params.get("next") || "";
  const [track, setTrack] = useState(() => initialTrack(params, pathname));
  const [step, setStep] = useState(1);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [options, setOptions] = useState(null);
  const [codeSentTo, setCodeSentTo] = useState(null); // email the 6-digit code went to
  const [code, setCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [busy, setBusy] = useState(null); // status text while working
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [done, setDone] = useState(null); // { title, text, main: {label, href|to}, alt: {label, href} }
  const [dqOpen, setDqOpen] = useState(false);
  const [answers, setAnswers] = useState({});
  const cardRef = useRef(null);
  // The confirmed account ({ email, me }) once its code was accepted, so a
  // retry after a later failure doesn't ask for a new code.
  const verifiedRef = useRef(null);

  useEffect(() => {
    let live = true;
    signupOptions()
      .then((o) => live && setOptions(o))
      // Unknown: offer the tracks; request-otp still refuses closed ones.
      .catch(() => live && setOptions({ tir_open: true, sip_open: true }));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const tr = track ? TRACKS[track] : null;
  const closed = !!(tr?.intake && options && options[tr.intake] === false);
  const steps = tr?.steps || [];
  const n = steps.length;
  const cur = steps[step - 1];
  const isLogin = !!cur && step === n;
  const loginEmail = String(values.login_email || "").trim().toLowerCase();

  const resetFlow = () => {
    verifiedRef.current = null;
    setStep(1);
    setValues({});
    setErrors({});
    setCodeSentTo(null);
    setCode("");
    setError(null);
    setNote(null);
    setDone(null);
  };
  const pick = (key) => {
    setTrack(key);
    resetFlow();
    scrollTop();
  };
  const change = () => {
    setTrack(null);
    resetFlow();
  };

  const setValue = (key, v) => {
    setValues((all) => ({ ...all, [key]: v }));
    if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => rest);
    if (key === "login_email" && codeSentTo) {
      setCodeSentTo(null);
      setCode("");
    }
  };

  const goTo = (s) => {
    setStep(s);
    setErrors({});
    setError(null);
    setNote(null);
    // The login email defaults to the email given earlier in the form.
    if (s === n && !values.login_email) {
      const earlier = values.email || values.contact_email;
      if (earlier) setValues((all) => ({ ...all, login_email: String(earlier).trim() }));
    }
    cardRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  const back = () => (step > 1 ? goTo(step - 1) : change());

  const sendCode = async (again = false) => {
    setError(null);
    setNote(null);
    setBusy("Sending the code…");
    try {
      await requestOtp(loginEmail, tr.otp);
      setCodeSentTo(loginEmail);
      setResendIn(30);
      if (again) setNote(`We sent a new code to ${loginEmail}.`);
    } catch (err) {
      setError(errorText(err, "Couldn't send the code. Try again."));
    } finally {
      setBusy(null);
    }
  };

  const finishCareers = async (me) => {
    const password = values.password;
    if (!me?.password_set) {
      setBusy("Saving your password…");
      await setPassword(password);
      // Setting the password ends the session: sign in again with it.
      await signInWithPassword(loginEmail, password);
    }
    setBusy("Saving your Careers profile…");
    let profileError = null;
    try {
      await saveCareersProfile(values);
    } catch (err) {
      profileError = err?.message || "Something went wrong.";
    }
    const passwordNote = me?.password_set ? " This email already had an ARTPARK account, so its existing password stays." : "";
    setDone({
      title: profileError ? "Your account is ready." : "Your profile is live.",
      text: profileError
        ? `We couldn't save your Careers profile (${profileError}). Sign in to ARTPARK Careers with ${loginEmail} to finish it.${passwordNote}`
        : `Founders and recruiters across the ARTPARK ecosystem can now find you. Apply to any role in one click.${passwordNote}`,
      main: { label: "Sign in", href: `${CAREERS_URL}/signin` },
      alt: { label: "Browse open roles", href: `${CAREERS_URL}/roles` },
    });
  };

  const finishVendor = async () => {
    const { vendor } = await vendorApi.me();
    if (vendor) {
      setDone({
        title: "You're already registered.",
        text: VENDOR_STATUS[vendor.status] || VENDOR_STATUS.pending,
        main: { label: "Sign in", to: "/vendor" },
        alt: { label: "See open tenders", href: `${SITE}/tenders` },
      });
      return;
    }
    setBusy("Uploading your documents…");
    await registerVendor(values, values.password);
    // Registration sets the password, which ends the session: sign in again
    // so the vendor portal opens without another sign-in.
    try {
      await signInWithPassword(loginEmail, values.password);
    } catch {
      /* the portal asks them to sign in instead */
    }
    setDone({
      title: "Registration received.",
      text: "ARTPARK procurement will verify your documents. Once approved, you can submit details and apply for tenders, and Purchase Requests can be raised against your registration.",
      main: { label: "Sign in", to: "/vendor" },
      alt: { label: "See open tenders", href: `${SITE}/tenders` },
    });
  };

  const finishApplicant = async (me) => {
    if (!me?.password_set) {
      setBusy("Saving your password…");
      await setPassword(values.password);
    }
    const nextOk = nextParam && (nextParam === tr.home || nextParam.startsWith(`${tr.home}/`));
    navigate(nextOk ? nextParam : tr.home, { replace: true });
  };

  const finish = async (me) => {
    if (track === "careers") await finishCareers(me);
    else if (track === "vendor") await finishVendor();
    else await finishApplicant(me);
  };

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
    try {
      try {
        await finish(me);
      } catch (err) {
        // A retry whose session ended once the password was saved: sign in
        // with that password and carry on.
        if (!(err instanceof ApiError && err.status === 401)) throw err;
        await signInWithPassword(loginEmail, values.password);
        await finish({ ...me, password_set: true });
      }
      if (track === "careers" || track === "vendor") scrollTop();
    } catch (err) {
      const fields = err instanceof ApiError ? err.details?.fields : null;
      const detail = fields ? Object.values(fields).join(" ") : "";
      setError(`${errorText(err, "Couldn't create your account. Try again.")}${detail ? ` ${detail}` : ""}`);
    } finally {
      setBusy(null);
    }
  };

  const next = () => {
    const errs = stepErrors(cur, values);
    setErrors(errs);
    if (Object.keys(errs).length) {
      setError("Check the highlighted fields.");
      requestAnimationFrame(() =>
        cardRef.current?.querySelector(".cp-f.has-err")?.scrollIntoView?.({ behavior: "smooth", block: "center" }),
      );
      return;
    }
    setError(null);
    if (!isLogin) {
      goTo(step + 1);
      return;
    }
    if (codeSentTo === loginEmail) createAccount();
    else sendCode();
  };

  const scores = helperScores(answers);
  const answered = Object.keys(answers).length;
  const signInHref = nextParam ? `/apply/signin?next=${encodeURIComponent(nextParam)}` : "/apply/signin";
  const pct = n ? `${(step / n) * 100}%` : "0%";
  const stepsLeft = step < n ? `${n - step} ${n - step === 1 ? "step" : "steps"} left` : "Last step";
  const nextLabel = !isLogin ? "Continue" : codeSentTo === loginEmail ? "Confirm and create account" : "Create my account";

  return (
    <SitePage>
      <section className="sg-bg" style={{ padding: "clamp(40px,7vw,88px) 0 clamp(56px,9vw,112px)" }}>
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
              Engage with <span className="tt">ARTPARK.</span>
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
              I'm signing up as
            </p>

            {tr ? (
              <div style={{ textAlign: "center" }}>
                <span className="sg-sub">
                  <b style={{ fontFamily: "var(--font-display)" }}>{tr.name}</b> · {tr.chipSub || tr.sub}
                  {!done && (
                    <>
                      {" · "}
                      <button
                        type="button"
                        onClick={change}
                        style={{ all: "unset", cursor: "pointer", color: "var(--artblue)", fontWeight: 700, textDecoration: "underline" }}
                      >
                        Change
                      </button>
                    </>
                  )}
                </span>
              </div>
            ) : (
              <div className="sg-pick">
                {TRACK_KEYS.map((key) => (
                  <button key={key} type="button" className="sg-tile" onClick={() => pick(key)}>
                    <img src={TRACKS[key].img} alt="" />
                    <b>{TRACKS[key].name}</b>
                    <span>{TRACKS[key].sub}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {tr && closed && (
            <div className="sg-closed">
              <div className="sg-card">
                <div className="sg-kicker">{tr.program} applications</div>
                <h2 className="sg-h">Applications are closed right now.</h2>
                <p className="sg-intro">
                  New {tr.program} accounts open with the next call for applications. If you have already applied, sign in with
                  the email you used to see your application.
                </p>
                <div className="cp-nav">
                  <a className="btn btn-ghost" href={tr.about}>
                    About {tr.program}
                  </a>
                  <Link className="btn btn-primary" to={`/apply/signin${tr.otp === "sip" ? "?track=sip" : ""}`}>
                    Sign in <span className="arrow">→</span>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {tr && !closed && !done && cur && (
            <div className="sg-shell" ref={cardRef}>
              <aside className="sg-side" aria-label="Application steps">
                <div className="sg-side-hd">
                  <span>{tr.name}</span>
                  <b>{Math.round(((step - 1) / n) * 100)}% complete</b>
                </div>
                <div className="sg-bar" aria-hidden="true">
                  <i style={{ width: pct }} />
                </div>
                <ol className="sg-steps">
                  {steps.map((s, i) => {
                    const idx = i + 1;
                    const cls = idx < step ? "done" : idx === step ? "on" : "";
                    return (
                      <li key={s.name} className={cls}>
                        {idx < step ? (
                          <button type="button" onClick={() => goTo(idx)} disabled={!!busy}>
                            <i>✓</i>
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
                <form
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!busy) next();
                  }}
                >
                  <StepFields step={cur} values={values} errors={errors} onChange={setValue} idPrefix={`su-${track}`} />

                  {isLogin && codeSentTo === loginEmail && (
                    <div className="sg-code">
                      <label htmlFor="su-code" className="q">
                        Check your inbox <span className="req">*</span>
                      </label>
                      <span className="hint">
                        Enter the 6-digit code we sent to <strong>{loginEmail}</strong> to confirm it. It can take a minute to
                        arrive; check spam too.
                      </span>
                      <input
                        id="su-code"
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
                      disabled={!!busy}
                      style={{ minHeight: 52, padding: "12px 28px", borderRadius: 999 }}
                    >
                      {busy ? "Working…" : nextLabel} {!busy && <span className="arrow">→</span>}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          <div style={{ maxWidth: 760, margin: "0 auto" }}>
            {done && (
              <div
                className="sg-done"
                style={{
                  marginTop: 40,
                  padding: "clamp(28px,4vw,48px)",
                  background: "var(--artblue)",
                  color: "#fff",
                  textAlign: "center",
                  borderRadius: 24,
                }}
              >
                <div className="eyebrow" style={{ color: "var(--artlight)" }}>
                  Account created
                </div>
                <h2
                  style={{
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: "clamp(28px,3.6vw,44px)",
                    lineHeight: 1.08,
                    margin: "12px 0",
                    color: "#fff",
                  }}
                >
                  {done.title}
                </h2>
                <p style={{ margin: "0 auto", fontSize: 17, lineHeight: 1.65, color: "rgba(255,255,255,.9)", maxWidth: 560 }}>
                  {done.text}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 26 }}>
                  {done.main.to ? (
                    <Link className="btn sg-done-main" to={done.main.to}>
                      {done.main.label} <span className="arrow">→</span>
                    </Link>
                  ) : (
                    <a className="btn sg-done-main" href={done.main.href}>
                      {done.main.label} <span className="arrow">→</span>
                    </a>
                  )}
                  <a className="btn sg-done-alt" href={done.alt.href}>
                    {done.alt.label}
                  </a>
                </div>
              </div>
            )}

            <div style={{ borderTop: "1px dashed var(--line-strong)", marginTop: 40, paddingTop: 24 }}>
              <p style={{ margin: 0, fontSize: 16, textAlign: "center" }}>
                Already have an account? <Link to={signInHref}>Sign in ↗</Link>
              </p>
              <p className="eyebrow" style={{ margin: "28px 0 0", textAlign: "center" }}>
                By continuing you agree to our terms and data policy
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="dq" aria-label="Which program is right for you">
        <div className="dq-in">
          <div className="eyebrow-rule">Decision helper</div>
          <h2>Building something? Unsure which program is right for you?</h2>
          <p style={{ margin: 0, fontSize: 19, lineHeight: 1.65, color: "var(--ink-soft)" }}>
            A short survey which helps you decide.
          </p>
          <div className="dq-note">
            <b style={{ flex: "none" }}>NOTE:</b>
            <span>Remember, multiple entries in different sections would account for automatic rejections.</span>
          </div>
          {!dqOpen ? (
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => setDqOpen(true)}
              aria-expanded="false"
              style={{ marginTop: 26, minHeight: 52, padding: "12px 28px", fontSize: 16 }}
            >
              {answered ? "Continue the survey" : "Click here"} <span aria-hidden="true">▼</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDqOpen(false)}
                aria-expanded="true"
                style={{ marginTop: 26, minHeight: 48, fontSize: 15.5 }}
              >
                Collapse survey <span aria-hidden="true">▲</span>
              </button>
              <div className="dq-card">
                {QUESTIONS.map((q, i) => (
                  <div key={q} className={`dq-q${answers[i] !== undefined ? " ans" : ""}`}>
                    <span className="dq-num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <p>{q}</p>
                    <div className="dq-yn" role="group" aria-label={q}>
                      {[
                        [true, "Yes"],
                        [false, "No"],
                      ].map(([v, label]) => (
                        <button
                          key={label}
                          type="button"
                          className={answers[i] === v ? "on" : ""}
                          aria-pressed={answers[i] === v}
                          onClick={() => setAnswers((a) => ({ ...a, [i]: v }))}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {answered < QUESTIONS.length ? (
                  <p className="dq-left">
                    {QUESTIONS.length - answered} {QUESTIONS.length - answered === 1 ? "question" : "questions"} left
                  </p>
                ) : (
                  <div className="dq-res" role="status">
                    <div>
                      <div className="lab">We suggest you apply as</div>
                      <b>{TRACKS[scores.winner].name}</b>
                      <div className="dq-score">
                        <span>
                          Innovator <strong>{scores.innovator}</strong>
                        </span>
                        <span>
                          Startup <strong>{scores.startup}</strong>
                        </span>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      <button
                        type="button"
                        className="btn btn-dark"
                        onClick={() => pick(scores.winner)}
                        style={{ minHeight: 50, fontSize: 15.5 }}
                      >
                        Sign up as {TRACKS[scores.winner].name} <span className="arrow">→</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setAnswers({})}
                        style={{ minHeight: 50, fontSize: 15.5 }}
                      >
                        Start over
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </SitePage>
  );
}
