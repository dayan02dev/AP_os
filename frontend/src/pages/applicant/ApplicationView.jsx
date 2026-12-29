// One of the applicant's own applications, read-only
// (/apply/applications/:track/:id → GET /applicant/applications/{track}/{id}):
// the decision and any feedback the panel shared, then their answers by
// section. Only what that endpoint returns is shown; it carries no AI scores
// or reviewer details.

import { Link, useParams } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { applicantApi } from "../../lib/applicantApi.js";
import { relabelDisplayId } from "../../lib/trackLabel.js";
import { AppTags, ApplicantFrame, ApplicantGate, LoadError, fmtDate, metaLine } from "./shared.jsx";

const TRACKS = new Set(["tir", "sip"]);
const NOT_FOUND = Object.assign(new Error("not found"), { status: 404 });

// An uploaded file ({file_uuid, path, name, size, mime} or {name, url}); a row
// like an investor ({name, amount_inr, mode}) is not one.
function isFile(v) {
  return v && typeof v === "object" && !Array.isArray(v) && ("url" in v || "path" in v || "file_uuid" in v);
}

function fileName(f) {
  return f.name || (f.path || "").split("/").pop() || "File";
}

function itemText(v) {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (isFile(v)) return fileName(v);
  if (typeof v === "object") {
    return Object.values(v)
      .filter((x) => x != null && x !== "")
      .map(itemText)
      .join(" · ");
  }
  return String(v);
}

function Answer({ value }) {
  if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
    return <span className="ma-dim">—</span>;
  }
  if (Array.isArray(value)) {
    return (
      <ul className="ma-ul">
        {value.map((v, i) => (
          <li key={i}>{itemText(v)}</li>
        ))}
      </ul>
    );
  }
  if (isFile(value)) {
    return value.url ? (
      <a href={value.url} target="_blank" rel="noopener noreferrer">
        {fileName(value)}
      </a>
    ) : (
      fileName(value)
    );
  }
  return itemText(value);
}

function Decision({ application, decision }) {
  const label = decision?.status_label || application.status_label;
  const decidedAt = decision?.decided_at;
  const feedback = decision?.applicant_feedback;
  const pending = !decidedAt && application.status !== "withdrawn";
  return (
    <div className="ma-box">
      <h3>
        {decidedAt ? "Decision" : "Status"}: {label}
      </h3>
      {decidedAt && <p className="ma-dmeta">Decided on {fmtDate(decidedAt)}</p>}
      {feedback && <p className="ma-fb">{feedback}</p>}
      {pending && !feedback && <p className="ma-fb">We'll email you when the panel has decided.</p>}
    </div>
  );
}

function View({ track, id }) {
  const valid = TRACKS.has(track);
  const { loading, data, error, reload } = useAsync(
    () => (valid ? applicantApi.application(track, id) : Promise.reject(NOT_FOUND)),
    [track, id],
  );

  let body;
  if (loading) body = <p className="ma-state">Loading your application…</p>;
  else if (error) {
    body =
      error.status === 404 ? (
        <LoadError text="We couldn't find this application." />
      ) : (
        <LoadError text={`We couldn't load this application. ${error.message || ""}`.trim()} onRetry={reload} />
      );
  } else {
    const { application, sections = [], decision } = data;
    body = (
      <>
        <header className="ma-vh">
          <AppTags app={application} rdiText="RDI application" />
          <h1>{application.project_name || "Your application"}</h1>
          <span className="ma-s">{metaLine(application, relabelDisplayId(application.display_id))}</span>
        </header>
        <div className="ma-vb">
          <Decision application={application} decision={decision} />
          {sections.map((s, i) => (
            <section key={`${s.title}-${i}`} className={/\bRDI\b/.test(s.title || "") ? "ma-box rdi" : "ma-box"}>
              <h3>{s.title}</h3>
              <dl className="ma-qa">
                {(s.items || []).map((it, j) => (
                  <div key={`${it.label}-${j}`} className="ma-qa-row">
                    <dt>{it.label}</dt>
                    <dd>
                      <Answer value={it.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </>
    );
  }

  return (
    <ApplicantFrame>
      <div className="ma-view">
        <Link className="ma-back" to="/apply/applications">
          ← My applications
        </Link>
        {body}
      </div>
    </ApplicantFrame>
  );
}

export default function ApplicationView() {
  const { track, id } = useParams();
  return <ApplicantGate>{() => <View track={track} id={id} />}</ApplicantGate>;
}
