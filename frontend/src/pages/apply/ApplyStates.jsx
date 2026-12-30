// The wizard's non-question states, in the sign-up design: intake closed,
// re-apply locked, and the finish panel after submitting.

import { Link } from "react-router-dom";

const MY_APPLICATIONS = "/apply/applications";

/** "2027-03-15" or an ISO timestamp → "15 March 2027"; null when missing/invalid. */
export function longDate(v) {
  if (!v) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

function StateCard({ kicker, title, children, actions }) {
  return (
    <div className="sg-closed">
      <div className="sg-card" role="status">
        <div className="sg-kicker">{kicker}</div>
        <h2 className="sg-h">{title}</h2>
        {children}
        <div className="cp-nav">{actions}</div>
      </div>
    </div>
  );
}

export function ClosedCard({ programme, nextOpensOn, signedIn }) {
  const opens = longDate(nextOpensOn);
  return (
    <StateCard
      kicker={`${programme.label} applications`}
      title="Applications are closed right now."
      actions={
        <>
          <a className="btn btn-ghost" href={programme.about}>
            About {programme.label}
          </a>
          {signedIn ? (
            <Link className="btn btn-primary" to={MY_APPLICATIONS}>
              View my past applications <span className="arrow">→</span>
            </Link>
          ) : (
            <Link className="btn btn-primary" to={`/apply/signin?next=${encodeURIComponent(MY_APPLICATIONS)}`}>
              Sign in <span className="arrow">→</span>
            </Link>
          )}
        </>
      }
    >
      <p className="sg-intro">
        {opens
          ? `The next call for ${programme.label} applications opens on ${opens}.`
          : `We'll announce the next call for ${programme.label} applications on artpark.in.`}{" "}
        {signedIn
          ? "Your past applications and their decisions stay in My applications."
          : "If you have applied before, sign in with the email you used to see your applications."}
      </p>
    </StateCard>
  );
}

const LOCK_TITLES = {
  cooldown: (p, date) => (date ? `You can apply to ${p} again from ${date}.` : `You applied to ${p} recently.`),
  active: (p) => `You already have a ${p} application in progress.`,
  selected: (p) => `You're already part of ${p}.`,
};
const LOCK_TEXT = {
  cooldown: (months) => `Each programme accepts one application from you every ${months} months, counted from your last submission.`,
  active: () => "You can start a new one once a decision on it has been made.",
  selected: () => "You were selected for this programme, so there's no need to apply again.",
};

export function LockedCard({ programme, lock, months = 4 }) {
  const date = longDate(lock?.next_eligible_at);
  const reason = LOCK_TITLES[lock?.reason] ? lock.reason : null;
  const title = reason ? LOCK_TITLES[reason](programme.label, date) : `You can't start a new ${programme.label} application right now.`;
  const text = lock?.message || (reason ? LOCK_TEXT[reason](months) : "");
  return (
    <StateCard
      kicker={`${programme.label} applications`}
      title={title}
      actions={
        <>
          <a className="btn btn-ghost" href={programme.about}>
            About {programme.label}
          </a>
          <Link className="btn btn-primary" to={MY_APPLICATIONS}>
            My applications <span className="arrow">→</span>
          </Link>
        </>
      }
    >
      <p className="sg-intro">
        {text}
        {date && reason !== "cooldown" ? ` You can apply again from ${date}.` : ""}
      </p>
    </StateCard>
  );
}

// Finish panel text, as in the design.
const FINISH = {
  tir: {
    title: "Welcome, innovator.",
    text: "The TIR team will review your registration and get in touch about the next cohort. Sign in any time to finish your proposal.",
  },
  sip: {
    title: "Application received.",
    text: "The VIP team will review your application and get in touch about next steps. Sign in any time to check its status.",
  },
};

/**
 * After submitting. `created`: the account was made in this application.
 * "Sign in" opens My applications: the applicant is signed in by now, and the
 * page sends anyone who isn't to sign-in first.
 */
export function FinishPanel({ programme, created = true }) {
  const copy = FINISH[programme.track];
  return (
    <div
      className="sg-done"
      role="status"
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
        {created ? "Account created" : "Application submitted"}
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
        {copy.title}
      </h2>
      <p style={{ margin: "0 auto", fontSize: 17, lineHeight: 1.65, color: "rgba(255,255,255,.9)", maxWidth: 560 }}>
        {copy.text}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 26 }}>
        <Link className="btn sg-done-main" to={MY_APPLICATIONS}>
          Sign in <span className="arrow">→</span>
        </Link>
        <a className="btn sg-done-alt" href={programme.about}>
          About {programme.label}
        </a>
      </div>
    </div>
  );
}
