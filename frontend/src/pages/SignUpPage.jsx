// SignUpPage: one page to create any ARTPARK account ("Engage with ARTPARK").
// The visitor picks who they are, then creates the account right here:
//
//   Innovator (TIR) / Startup (VIP): email → 6-digit code → password → the
//     application wizard. Offered only while that intake is open
//     (GET /auth/signup-options); otherwise the tile explains it is closed.
//   Careers: email → code → password → continue to ARTPARK Careers, where
//     the same email and password sign in.
//   Vendor: email → code → company details, documents and password
//     (POST /vendor/register) → waits for procurement's approval.
//
// The page also carries the decision helper (Innovator or Startup?).
// Deep links: ?as=innovator|startup|careers|vendor; the older ?track=tir|sip
// and /apply-sip/signup preselect Innovator / Startup.

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../lib/api.js";
import { signupOptions } from "../lib/auth.js";
import { vendorApi } from "../lib/tendersApi.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { usePageTheme } from "../hooks/usePageTheme.jsx";
import { checkPasswordRules, isPasswordValid } from "../validators.jsx";
import VendorProfileForm from "./tenders/VendorProfileForm.jsx";
import "../styles/auth.css";
import "../styles/tenders.css";
import "../styles/signup.css";

const CAREERS_URL = (import.meta.env.VITE_CAREERS_URL || "https://www.artpark.in/careers").replace(/\/+$/, "");
const SITE = "https://www.artpark.in";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TRACKS = {
  innovator: {
    name: "Innovator",
    sub: "Technology Innovator in Residence",
    img: "/signup/prog-soldering.jpg",
    otp: "tir",
    intake: "tir_open",
    program: "TIR",
    home: "/apply",
    about: `${SITE}/about/programs/tir`,
    steps: ["Your email", "Confirm it", "Password"],
  },
  startup: {
    name: "Startup",
    sub: "Startups joining ARTPARK, including the Venture Incubation Programme",
    img: "/signup/startup-lab.jpg",
    otp: "sip",
    intake: "sip_open",
    program: "VIP",
    home: "/apply-sip",
    about: `${SITE}/about/programs/vip`,
    steps: ["Your email", "Confirm it", "Password"],
  },
  careers: {
    name: "Careers",
    sub: "Looking for a role at ARTPARK or its startups",
    img: "/signup/team-painted-white.jpg",
    otp: "careers",
    steps: ["Your email", "Confirm it", "Password"],
  },
  vendor: {
    name: "Vendor",
    sub: "Suppliers and service providers to ARTPARK, for purchase requests and tenders",
    img: "/signup/vendor-expo.jpg",
    otp: "vendor",
    steps: ["Your email", "Confirm it", "Company details"],
  },
};
const STEP_INDEX = { email: 0, code: 1, password: 2, vendor: 2 };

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
function helperScores(answers) {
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

export default function SignUpPage() {
  const { requestOtp, verifyOtp, setPassword, signInWithPassword } = useAuth();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  usePageTheme(false);

  const nextParam = params.get("next") || "";
  const [track, setTrack] = useState(() => initialTrack(params, pathname));
  const [step, setStep] = useState("email"); // email | code | password | vendor | done
  const [done, setDone] = useState(null); // { title, text, href?, to?, label }
  const [options, setOptions] = useState(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState({ pw1: "", pw2: "", show: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [resendIn, setResendIn] = useState(0);
  const [helperOpen, setHelperOpen] = useState(false);
  const [answers, setAnswers] = useState({});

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

  const t = track ? TRACKS[track] : null;
  const closed = !!(t?.intake && options && options[t.intake] === false);
  const trimmed = email.trim().toLowerCase();

  const pick = (key) => {
    setTrack(key);
    setStep("email");
    setDone(null);
    setError(null);
    setNote(null);
    setCode("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sendCode = async (again = false) => {
    setError(null);
    setNote(null);
    if (!EMAIL_RE.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    setBusy(true);
    try {
      await requestOtp(trimmed, t.otp);
      setStep("code");
      setResendIn(30);
      if (again) setNote(`We sent a new code to ${trimmed}.`);
    } catch (err) {
      setError(errorText(err, "Couldn't send the code. Try again."));
    } finally {
      setBusy(false);
    }
  };

  // Where an application account goes once it has a password.
  const finishApplicant = () => {
    const nextOk = nextParam && (nextParam === t.home || nextParam.startsWith(`${t.home}/`));
    navigate(nextOk ? nextParam : t.home, { replace: true });
  };

  const finishCareers = () =>
    setDone({
      title: "Your account is ready.",
      text: `Sign in to ARTPARK Careers with ${trimmed} and your password to build your profile and apply to roles.`,
      href: `${CAREERS_URL}/signin`,
      label: "Continue to Careers",
    });

  const afterVerify = async (me) => {
    if (track === "vendor") {
      const { vendor } = await vendorApi.me();
      if (vendor) {
        setDone({
          title: "You're already registered.",
          text: VENDOR_STATUS[vendor.status] || VENDOR_STATUS.pending,
          to: "/vendor",
          label: "Open the vendor portal",
        });
        setStep("done");
      } else {
        setStep("vendor");
      }
      return;
    }
    if (!me?.password_set) {
      setStep("password");
      return;
    }
    if (track === "careers") {
      finishCareers();
      setStep("done");
    } else finishApplicant();
  };

  const verify = async (e) => {
    e.preventDefault();
    setError(null);
    setNote(null);
    const token = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(token)) {
      setError("Enter the 6-digit code from the email.");
      return;
    }
    setBusy(true);
    try {
      const me = await verifyOtp(trimmed, token);
      await afterVerify(me);
    } catch (err) {
      setError(
        err instanceof ApiError && (err.status === 400 || err.status === 401)
          ? "That code didn't work. Check it, or send a new one."
          : errorText(err, "Couldn't confirm the code. Try again."),
      );
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setError(null);
    if (!isPasswordValid(pw.pw1)) {
      setError("Use at least 8 characters, with an uppercase letter, a number and a symbol.");
      return;
    }
    if (pw.pw1 !== pw.pw2) {
      setError("The passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      await setPassword(pw.pw1);
      if (track === "careers") {
        finishCareers();
        setStep("done");
      } else finishApplicant();
    } catch (err) {
      setError(errorText(err, "Couldn't save your password. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const vendorRegistered = async (password) => {
    // Registration sets the password, which ends the current session: sign in
    // again so the vendor portal opens without another sign-in.
    try {
      await signInWithPassword(trimmed, password);
    } catch {
      /* the portal asks them to sign in instead */
    }
    setDone({
      title: "Registration received.",
      text: "ARTPARK procurement will check your details and documents. We'll email you when your registration is approved; then you can see open tenders and bid.",
      to: "/vendor",
      label: "Open the vendor portal",
    });
    setStep("done");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scores = helperScores(answers);
  const answered = Object.keys(answers).length;
  const signInHref = nextParam ? `/apply/signin?next=${encodeURIComponent(nextParam)}` : "/apply/signin";
  const stepAt = STEP_INDEX[step];

  return (
    <div className="ap-auth su">
      <main className="su-hero">
        <div className="su-col">
          <div className="ap-auth-eyebrows">
            <span className="ap-auth-eyebrow">ARTPARK</span>
            <span className="ap-auth-eyebrow">Sign up · One account for every program</span>
          </div>
          <h1 className="ap-auth-title">
            Engage with <span className="tt">ARTPARK.</span>
          </h1>

          {!t && (
            <>
              <p className="ap-auth-lede">I'm signing up as</p>
              <div className="su-pick">
                {Object.entries(TRACKS).map(([key, tr]) => (
                  <button key={key} type="button" className="su-tile" onClick={() => pick(key)}>
                    <img src={tr.img} alt="" loading="lazy" />
                    <b>{tr.name}</b>
                    <span>{tr.sub}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {t && (
            <div className="su-chosen">
              <span className="su-sub">
                <b>{t.name}</b> · {t.sub}
                {(step === "email" || closed) && !done && (
                  <>
                    {" · "}
                    <button type="button" className="su-change" onClick={() => setTrack(null)}>
                      Change
                    </button>
                  </>
                )}
              </span>
            </div>
          )}
        </div>

        {t && closed && (
          <div className="su-card su-narrow">
            <div className="su-kicker">{t.program} applications</div>
            <h2 className="su-h">Applications are closed right now.</h2>
            <p className="su-intro">
              New {t.program} accounts open with the next call for applications. If you have already applied, sign in
              with the email you used to see your application.
            </p>
            <div className="su-actions">
              <Link className="ap-auth-btn" to={`/apply/signin${t.otp === "sip" ? "?track=sip" : ""}`}>
                Sign in <span className="ap-auth-arrow" aria-hidden="true">→</span>
              </Link>
              <a className="su-ghost" href={t.about}>
                About {t.program}
              </a>
            </div>
          </div>
        )}

        {t && !closed && step !== "done" && (
          <div className={`su-card${step === "vendor" ? "" : " su-narrow"}`}>
            <ol className="su-steps" aria-label="Steps">
              {t.steps.map((name, i) => (
                <li
                  key={name}
                  className={i < stepAt ? "is-done" : i === stepAt ? "is-on" : ""}
                  aria-current={i === stepAt ? "step" : undefined}
                >
                  <i>{i < stepAt ? "✓" : i + 1}</i>
                  <span>{name}</span>
                </li>
              ))}
            </ol>

            {step === "email" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendCode();
                }}
              >
                <h2 className="su-h">What's your email?</h2>
                <p className="su-intro">
                  We'll send a 6-digit code to confirm it. This email is your ARTPARK sign-in for every program.
                </p>
                <input
                  type="email"
                  className="ap-auth-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  aria-label="Email"
                  autoComplete="email"
                  autoFocus
                  required
                />
                <div className="su-actions">
                  <button type="submit" className="ap-auth-btn" disabled={busy || !email}>
                    {busy ? "Sending…" : "Send 6-digit code"}
                    {!busy && <span className="ap-auth-arrow" aria-hidden="true">→</span>}
                  </button>
                </div>
              </form>
            )}

            {step === "code" && (
              <form onSubmit={verify}>
                <h2 className="su-h">Check your inbox.</h2>
                <p className="su-intro">
                  Enter the 6-digit code we sent to <strong>{trimmed}</strong>. It can take a minute to arrive; check
                  spam too.
                </p>
                <input
                  className="ap-auth-input ap-auth-otp"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  aria-label="6-digit code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  autoFocus
                />
                <div className="su-actions">
                  <button type="submit" className="ap-auth-btn" disabled={busy || !code}>
                    {busy ? "Checking…" : "Confirm"}
                    {!busy && <span className="ap-auth-arrow" aria-hidden="true">→</span>}
                  </button>
                  <button
                    type="button"
                    className="ap-auth-link"
                    disabled={busy || resendIn > 0}
                    onClick={() => sendCode(true)}
                  >
                    {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
                  </button>
                  <button
                    type="button"
                    className="ap-auth-link"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError(null);
                      setNote(null);
                    }}
                  >
                    Use a different email
                  </button>
                </div>
              </form>
            )}

            {step === "password" && (
              <form onSubmit={savePassword}>
                <h2 className="su-h">Set your password.</h2>
                <p className="su-intro">
                  Next time, sign in with <strong>{trimmed}</strong> and this password.
                </p>
                <div className="ap-auth-password">
                  <input
                    type={pw.show ? "text" : "password"}
                    className="ap-auth-input"
                    value={pw.pw1}
                    onChange={(e) => setPw((p) => ({ ...p, pw1: e.target.value }))}
                    placeholder="Password"
                    aria-label="Password"
                    autoComplete="new-password"
                    autoFocus
                  />
                  <button
                    type="button"
                    className="ap-auth-show"
                    onClick={() => setPw((p) => ({ ...p, show: !p.show }))}
                    tabIndex={-1}
                  >
                    {pw.show ? "Hide" : "Show"}
                  </button>
                </div>
                <input
                  type={pw.show ? "text" : "password"}
                  className="ap-auth-input su-gap"
                  value={pw.pw2}
                  onChange={(e) => setPw((p) => ({ ...p, pw2: e.target.value }))}
                  placeholder="Confirm password"
                  aria-label="Confirm password"
                  autoComplete="new-password"
                />
                <ul className="su-rules">
                  {checkPasswordRules(pw.pw1).map((r) => (
                    <li key={r.id} className={r.passed ? "is-ok" : ""}>
                      {r.label}
                    </li>
                  ))}
                </ul>
                <div className="su-actions">
                  <button type="submit" className="ap-auth-btn" disabled={busy || !pw.pw1}>
                    {busy ? "Saving…" : "Create my account"}
                    {!busy && <span className="ap-auth-arrow" aria-hidden="true">→</span>}
                  </button>
                </div>
              </form>
            )}

            {step === "vendor" && (
              <div className="tp-root su-vendor">
                <h2 className="su-h">Tell us about your company.</h2>
                <p className="su-intro">
                  Registration is needed before ARTPARK can raise a purchase request or accept your bids. Procurement
                  checks these details before approving you.
                </p>
                <VendorProfileForm vendor={null} onSaved={vendorRegistered} />
              </div>
            )}

            {(error || note) && (
              <p className={error ? "ap-auth-error" : "su-note"} role={error ? "alert" : "status"}>
                {error || note}
              </p>
            )}
          </div>
        )}

        {done && (
          <div className="su-done su-narrow">
            <div className="su-done-eyebrow">Account created</div>
            <h2>{done.title}</h2>
            <p>{done.text}</p>
            <div className="su-actions">
              {done.href ? (
                <a className="su-done-btn" href={done.href}>
                  {done.label} <span aria-hidden="true">→</span>
                </a>
              ) : (
                <Link className="su-done-btn" to={done.to}>
                  {done.label} <span aria-hidden="true">→</span>
                </Link>
              )}
            </div>
          </div>
        )}

        <div className="su-col">
          <div className="ap-auth-alt">
            <p className="ap-auth-alt-line">
              Already have an account? <Link to={signInHref}>Sign in ↗</Link>
            </p>
            <p className="ap-auth-terms">By continuing you agree to our terms and data policy</p>
          </div>
        </div>
      </main>

      <section className="su-dq" aria-label="Which program is right for you">
        <div className="su-dq-in">
          <div className="ap-auth-eyebrow">Decision helper</div>
          <h2>Building something? Unsure which program is right for you?</h2>
          <p className="su-dq-lede">A short survey which helps you decide.</p>
          <div className="su-dq-note">
            <b>NOTE:</b>
            <span>Remember, multiple entries in different sections would account for automatic rejections.</span>
          </div>
          <button
            type="button"
            className="ap-auth-btn su-dq-toggle"
            aria-expanded={helperOpen}
            onClick={() => setHelperOpen((o) => !o)}
          >
            {helperOpen ? "Collapse survey ▲" : answered ? "Continue the survey ▼" : "Click here ▼"}
          </button>
          {helperOpen && (
            <div className="su-dq-card">
              {QUESTIONS.map((q, i) => (
                <div key={q} className={`su-dq-q${answers[i] !== undefined ? " is-ans" : ""}`}>
                  <span className="su-dq-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <p>{q}</p>
                  <div className="su-dq-yn" role="group" aria-label={q}>
                    {[
                      [true, "Yes"],
                      [false, "No"],
                    ].map(([v, label]) => (
                      <button
                        key={label}
                        type="button"
                        className={answers[i] === v ? "is-on" : ""}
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
                <p className="su-dq-left">
                  {QUESTIONS.length - answered} question{QUESTIONS.length - answered === 1 ? "" : "s"} left
                </p>
              ) : (
                <div className="su-dq-res" role="status">
                  <div>
                    <div className="su-dq-lab">We suggest you apply as</div>
                    <b>{TRACKS[scores.winner].name}</b>
                    <div className="su-dq-score">
                      <span>
                        Innovator <strong>{scores.innovator}</strong>
                      </span>
                      <span>
                        Startup <strong>{scores.startup}</strong>
                      </span>
                    </div>
                  </div>
                  <div className="su-actions">
                    <button type="button" className="ap-auth-btn" onClick={() => pick(scores.winner)}>
                      Sign up as {TRACKS[scores.winner].name} <span aria-hidden="true">→</span>
                    </button>
                    <button type="button" className="ap-auth-link" onClick={() => setAnswers({})}>
                      Start over
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
