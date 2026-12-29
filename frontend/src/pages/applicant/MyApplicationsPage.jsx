// My applications (/apply/applications): the signed-in applicant's home for
// applying again. One card per programme (TIR, VIP, RDI) says whether they
// can apply now and when they can if not (GET /applicant/overview: the
// re-apply gate, active/selected applications, closed intake), then every
// application they have sent, newest first, each opening a read-only view.

import { Link } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { applicantApi } from "../../lib/applicantApi.js";
import { relabelDisplayId } from "../../lib/trackLabel.js";
import { AppTags, ApplicantFrame, ApplicantGate, LoadError, fmtDate, metaLine } from "./shared.jsx";

const PROGRAMMES = [
  {
    key: "tir",
    kick: "Innovator",
    name: "Technology Innovator in Residence",
    desc: "For innovators translating lab-proven technology that is not a company yet.",
    short: "TIR",
    href: "/apply?start=1",
    cta: "Start TIR application",
  },
  {
    key: "vip",
    kick: "Startup",
    name: "Venture Incubation Programme",
    desc: "For incorporated startups with a working prototype or beyond.",
    short: "VIP",
    href: "/apply-sip?start=1",
    cta: "Start VIP application",
  },
  {
    key: "rdi",
    kick: "Startup · funding",
    name: "RDI Scheme",
    desc: "Apply inside the VIP application: answer Yes in its RDI Scheme step. It follows the VIP timing.",
    // RDI is part of the VIP application, so its gate copy names VIP.
    short: "VIP",
    href: "/apply-sip?start=1&rdi=1",
    cta: "Apply through VIP",
  },
];

/** The card's note and whether its button is live, from the overview's programme gate. */
export function programmeGate(p, { short, cooldownMonths, nextOpensOn }) {
  if (p.intake_open && p.eligible) {
    return {
      open: true,
      text: p.last_submitted_at
        ? `Open to you: your last application was on ${fmtDate(p.last_submitted_at)}.`
        : "Open to you.",
    };
  }
  let text;
  if (p.reason === "active") text = `Your ${short} application is still being reviewed.`;
  else if (p.reason === "selected") text = `You were selected for ${short}.`;
  else if (p.reason === "closed" || !p.intake_open) {
    text = nextOpensOn ? `Applications open on ${fmtDate(nextOpensOn)}.` : "Applications are closed right now.";
  } else if (p.next_eligible_at) {
    text = p.last_submitted_at
      ? `You can apply again from ${fmtDate(p.next_eligible_at)} (${cooldownMonths} months after ${fmtDate(p.last_submitted_at)}).`
      : `You can apply again from ${fmtDate(p.next_eligible_at)}.`;
  } else text = `You can't apply to ${short} right now.`;
  return { open: false, text };
}

function ProgrammeCard({ prog, gate, hasDraft }) {
  const cta = hasDraft ? "Continue your draft" : prog.cta;
  return (
    <div className="ma-card" data-programme={prog.key}>
      <div className="ma-kick">{prog.kick}</div>
      <h3>{prog.name}</h3>
      <p>{prog.desc}</p>
      <div className={gate.open ? "ma-gate" : "ma-gate lock"}>{gate.text}</div>
      <div className="ma-card-cta">
        {gate.open ? (
          <Link className="ma-pill" to={prog.href}>
            {cta} →
          </Link>
        ) : (
          <button type="button" className="ma-pill off" disabled>
            {cta}
          </button>
        )}
      </div>
    </div>
  );
}

function PastApplication({ app }) {
  return (
    <div className="ma-h">
      <div>
        <AppTags app={app} />
        <h3>{app.project_name || "Your application"}</h3>
        <span className="ma-s">{metaLine(app, relabelDisplayId(app.display_id))}</span>
      </div>
      <Link className="ma-pill ghost" to={`/apply/applications/${app.track}/${app.id}`}>
        View application
      </Link>
    </div>
  );
}

function MyApplications({ user }) {
  const { loading, data, error, reload } = useAsync(() => applicantApi.overview(), []);
  const firstName = (user?.full_name || "").trim().split(/\s+/)[0];
  const months = data?.cooldown_months ?? 4;
  const apps = data?.applications || [];

  return (
    <ApplicantFrame>
      <div className="ma-top">
        <span className="ma-crumb">My applications</span>
        <h1 className="ma-h1">
          {firstName ? (
            <>
              Welcome back, <span className="tt">{firstName}.</span>
            </>
          ) : (
            "Welcome back."
          )}
        </h1>
        <p className="ma-lead">
          See every application you've sent us, read our decision, and apply again. You can apply to TIR and VIP (with
          RDI) at the same time; each programme takes one application from you every {months} months.
        </p>
      </div>

      {loading && <p className="ma-state">Loading your applications…</p>}
      {error && !loading && (
        <LoadError text={`We couldn't load your applications. ${error.message || ""}`.trim()} onRetry={reload} />
      )}
      {data && !loading && (
        <>
          <h2 className="ma-sec">Apply for a programme</h2>
          <div className="ma-cards">
            {PROGRAMMES.filter((prog) => data.programmes?.[prog.key]).map((prog) => {
              const p = data.programmes[prog.key];
              const gate = programmeGate(p, {
                short: prog.short,
                cooldownMonths: months,
                nextOpensOn: data.cohort?.next_opens_on,
              });
              return <ProgrammeCard key={prog.key} prog={prog} gate={gate} hasDraft={!!p.has_draft} />;
            })}
          </div>

          <h2 className="ma-sec">Past applications</h2>
          <p className="ma-sub">
            Applications that were not selected stay here, so you can read them again and see the panel's feedback
            before applying again.
          </p>
          {apps.length ? (
            <div className="ma-hist">
              {apps.map((app) => (
                <PastApplication key={`${app.track}:${app.id}`} app={app} />
              ))}
            </div>
          ) : (
            <p className="ma-empty">You haven't sent us an application yet.</p>
          )}
        </>
      )}
    </ApplicantFrame>
  );
}

export default function MyApplicationsPage() {
  return <ApplicantGate>{(user) => <MyApplications user={user} />}</ApplicantGate>;
}
