// SignInPage — for existing applicants returning with a password.
//
// Flow:
//   - User types email + password → "Sign in" → /auth/sign-in-password
//   - "Email me a 6-digit code instead" → OTP fallback (covers users who
//     started with OTP and never set a password yet)
//   - "Forgot password?" link → same OTP flow, with ?reset=1 hint so
//     VerifyPage routes to /apply/set-password afterward
//   - "Sign up" link → /apply/signup for new applicants

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError } from "../lib/api.js";
import { canOpenNext, isApplyHiddenFor, landingPathFor } from "../lib/landing.js";
import { founderApi } from "../lib/founderApi.js";
import {
  hiringHandoffForPassword,
  hiringHandoffForSession,
  openHiringPortal,
} from "../lib/hiringPortal.js";
import { useAuth } from "../hooks/useAuth.jsx";
import { useToast } from "../hooks/useToast.jsx";
import { usePageTheme } from "../hooks/usePageTheme.jsx";
import { SitePage } from "../components/site/SiteChrome.jsx";
import "../styles/signin.css";

const WHO = [
  ["Innovator", "/signup/prog-soldering.jpg"],
  ["Startup", "/signup/startup-lab.jpg"],
  ["Careers", "/signup/team-painted-white.jpg"],
  ["Vendor", "/signup/vendor-expo.jpg"],
  ["ARTPARK team", "/signup/artpark-team.jpg"],
];

export default function SignInPage() {
  const { requestOtp, signInWithPassword } = useAuth();
  const { push } = useToast();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const nextParam = params.get("next") || "";
  const trackParam = params.get("track") || "";
  const isSip = trackParam === "sip" || nextParam.startsWith("/apply-sip");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [localError, setLocalError] = useState(null);

  usePageTheme(isSip);

  const trimmedEmail = email.trim().toLowerCase();
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  // Password sign-in path — used when the user fills the password field.
  const onPasswordSubmit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    if (!isEmailValid) {
      setLocalError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setLocalError("Enter your password, or click 'Email me a code' below.");
      return;
    }
    setLoading(true);
    try {
      const me = await signInWithPassword(trimmedEmail, password);
      // Role-first redirect: leadership/admin/reviewer go to their dashboards;
      // applicants (no special role) get the track-aware /apply or /apply-sip.
      // Honour ?next= only when it points at a known protected surface AND the
      // user is allowed to land there (leadership/admin accounts are gated
      // out of the wizard).
      const roles = me?.roles || [];
      const roleTarget = landingPathFor(roles);
      // For pure applicants, prefer the track-aware destination so a VIP
      // signin lands on /apply-sip instead of generic /apply.
      let target =
        roleTarget === "/apply"
          ? (isSip ? "/apply-sip" : "/apply")
          : roleTarget;
      // Founders (a TIR applicant whose application is offered/onboarded) land
      // in their Founder Portal, not the application wizard. GET /founder/me
      // returns 200 only for founders; 403 otherwise → keep the wizard target.
      if (roleTarget === "/apply") {
        try {
          await founderApi.me();
          target = "/founder";
        } catch {
          /* not a founder — keep /apply(-sip) */
        }
      }
      // Hiring staff (HR, TIR hiring managers) with no other destination here
      // continue to the hiring portal, already signed in.
      if (!nextParam && target === (isSip ? "/apply-sip" : "/apply")) {
        const code = await hiringHandoffForSession();
        if (code) {
          openHiringPortal(code);
          return;
        }
      }
      const nextAllowedByRole =
        nextParam &&
        (nextParam.startsWith("/apply/") ||
          nextParam.startsWith("/apply-sip/") ||
          nextParam === "/apply" ||
          nextParam === "/apply-sip" ||
          nextParam.startsWith("/founder") ||
          nextParam.startsWith("/admin/") ||
          nextParam.startsWith("/leadership") ||
          nextParam.startsWith("/reviewer/") ||
          nextParam.startsWith("/tender-admin") ||
          nextParam.startsWith("/vendor")) &&
        !(isApplyHiddenFor(roles) && nextParam.startsWith("/apply")) &&
        canOpenNext(roles, nextParam);
      navigate(nextAllowedByRole ? nextParam : target, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        // Not this identity's password — it may be an HR-issued hiring-staff
        // password, which keeps working under single login.
        const code = await hiringHandoffForPassword(trimmedEmail, password);
        if (code) {
          openHiringPortal(code);
          return;
        }
        setLocalError(
          "Invalid email or password. New here? Use the 6-digit code option.",
        );
      } else if (err instanceof ApiError && err.status === 429) {
        setLocalError("Too many sign-in attempts. Try again in a few minutes.");
      } else {
        setLocalError(err?.message || "Couldn't sign in. Try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // OTP fallback — used by both "Email me a 6-digit code" and "Forgot password".
  // The `?reset=1` flag makes VerifyPage continue to /apply/set-password instead
  // of /apply, so the user is forced through the set-password screen.
  const onSendCode = async (resetMode = false) => {
    setLocalError(null);
    if (!isEmailValid) {
      setLocalError("Enter a valid email address first.");
      return;
    }
    setOtpLoading(true);
    try {
      await requestOtp(trimmedEmail);
      const qs = new URLSearchParams();
      qs.set("email", trimmedEmail);
      if (nextParam) qs.set("next", nextParam);
      else if (isSip) qs.set("next", "/apply-sip");
      if (isSip) qs.set("track", "sip");
      if (resetMode) qs.set("reset", "1");
      navigate(`/apply/verify?${qs.toString()}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        push({
          kind: "error",
          message: "Too many requests. Try again in a few minutes.",
        });
      } else {
        push({
          kind: "error",
          message: err?.message || "Couldn't send the code. Try again.",
        });
      }
      setLocalError(err?.message || "Couldn't send the code.");
    } finally {
      setOtpLoading(false);
    }
  };

  const signUpTo = nextParam
    ? `/apply/signup?next=${encodeURIComponent(nextParam)}${isSip ? "&track=sip" : ""}`
    : isSip
      ? "/apply/signup?track=sip"
      : "/apply/signup";

  return (
    <SitePage>
      <section style={{ padding: "clamp(40px,7vw,88px) 0 clamp(56px,9vw,112px)" }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "0 24px" }}>
          <div style={{ maxWidth: 760, margin: "0 auto" }}>
            <h1
              style={{
                fontSize: "clamp(36px,6.4vw,80px)",
                lineHeight: 1.05,
                marginTop: 0,
                textAlign: "center",
                textWrap: "balance",
              }}
            >
              One sign-in for <span className="tt">all of these.</span>
            </h1>
            {/* Illustrative only: the account's roles decide where sign-in lands. */}
            <div className="si-whos">
              {WHO.map(([label, img]) => (
                <figure key={label} className="si-who">
                  <img src={img} alt="" />
                  <figcaption>{label}</figcaption>
                </figure>
              ))}
            </div>
            <form
              onSubmit={onPasswordSubmit}
              noValidate
              style={{ marginTop: 36, display: "flex", flexDirection: "column", gap: 28 }}
            >
              <input
                className="si-in"
                type="email"
                autoComplete="username"
                aria-label="Email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
              <div style={{ position: "relative" }}>
                <input
                  className="si-in"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  aria-label="Password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: 72 }}
                />
                <button
                  type="button"
                  className="si-show"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  style={{ position: "absolute", right: 0, top: 20 }}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <div style={{ textAlign: "center" }}>
                <button type="submit" className="btn btn-dark" disabled={loading}>
                  {loading ? "Signing in…" : "Sign in"} {!loading && <span className="arrow">→</span>}
                </button>
                {localError && (
                  <p role="alert" style={{ margin: "14px 0 0", fontSize: 14, color: "#c8343a" }}>
                    {localError}
                  </p>
                )}
              </div>
            </form>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22, marginTop: 48 }}>
              <button
                type="button"
                className="si-ul si-ul-btn"
                onClick={() => onSendCode(false)}
                disabled={otpLoading}
              >
                {otpLoading ? "Sending…" : "Email me a 6-digit code instead ↗"}
              </button>
              <button
                type="button"
                className="si-ul si-ul-btn"
                onClick={() => onSendCode(true)}
                disabled={otpLoading}
              >
                Forgot password? ↗
              </button>
            </div>
            <div style={{ borderTop: "1px dashed var(--line-strong)", marginTop: 28, paddingTop: 24 }}>
              <p style={{ margin: 0, fontSize: 16, textAlign: "center" }}>
                New to ARTPARK? <Link to={signUpTo}>Create an account ↗</Link>
              </p>
              <p className="eyebrow" style={{ margin: "28px 0 0", textAlign: "center" }}>
                By continuing you agree to our terms and data policy
              </p>
            </div>
          </div>
        </div>
      </section>
    </SitePage>
  );
}
