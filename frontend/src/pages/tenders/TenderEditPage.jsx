// /tender-admin/tenders/:id — one tender: status actions (publish, close,
// award, cancel), the stage slider, every field, its documents (upload or
// link) and the bids received.

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { tenderAdminApi } from "../../lib/tendersApi.js";
import {
  DOC_ROLE_LABEL,
  KIND_LABEL,
  PUBLIC_TENDERS_URL,
  STAGES,
  errMessage,
  fieldErrors,
  fmtDateTime,
} from "../../lib/tenderFormat.js";
import BidsTable from "./BidsTable.jsx";
import TenderFieldsForm from "./TenderFieldsForm.jsx";
import TenderShell from "./TenderShell.jsx";
import { formToTender, publishBlockers, tenderToForm } from "./tenderFields.js";
import { Banner, Field, FilePick, LoadError, Loading, PageHead, StageTrack, StatusChip, Toast } from "./ui.jsx";

const MAX_BYTES = 20 * 1024 * 1024;
const DOC_ACCEPT =
  "application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx";
const DOC_LABEL_SUGGESTIONS = [
  "Tender document",
  "Corrigendum 1",
  "Pre-bid meeting minutes",
  "Technical evaluation result",
  "Award notice",
];

const ACTIONS = {
  publish: {
    label: "Publish",
    tone: "is-blue",
    confirm: "Publish this tender? It appears on artpark.in/tenders straight away and approved vendors can bid.",
    done: "Published. The tender is live on artpark.in/tenders.",
  },
  close: {
    label: "Close bids",
    tone: "",
    confirm: "Stop taking bids now? Vendors can no longer submit, replace or withdraw bids.",
    done: "Bids are closed.",
  },
  award: {
    label: "Award",
    tone: "",
    confirm: "Mark this tender as awarded. The award note is shown on the website.",
    done: "Marked as awarded.",
  },
  reopen: {
    label: "Reopen bids",
    tone: "is-ghost",
    confirm: "Reopen this tender for bids? Check the bid due date first: bids stop at that time.",
    done: "Reopened for bids.",
  },
  cancel: {
    label: "Cancel tender",
    tone: "is-danger",
    confirm: "Cancel this tender? It shows as Cancelled on the website and stops taking bids.",
    done: "Tender cancelled.",
  },
  delete: {
    label: "Delete draft",
    tone: "is-danger",
    confirm: "Delete this draft and its documents? This can't be undone.",
  },
};
const ACTIONS_BY_STATUS = {
  draft: ["publish", "delete"],
  published: ["close", "award", "cancel"],
  closed: ["award", "reopen", "cancel"],
  awarded: [],
  cancelled: [],
};

function StatusActions({ tender, blockers, dirty, onDone }) {
  const navigate = useNavigate();
  const [pending, setPending] = useState(null);
  const [awardNote, setAwardNote] = useState(tender.award_note || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const actions = ACTIONS_BY_STATUS[tender.status] || [];

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      if (pending === "publish") await tenderAdminApi.publish(tender.id);
      else if (pending === "close") await tenderAdminApi.setStatus(tender.id, "closed");
      else if (pending === "award") await tenderAdminApi.setStatus(tender.id, "awarded", awardNote.trim() || undefined);
      else if (pending === "reopen") await tenderAdminApi.setStatus(tender.id, "published");
      else if (pending === "cancel") await tenderAdminApi.setStatus(tender.id, "cancelled");
      else if (pending === "delete") {
        await tenderAdminApi.remove(tender.id);
        navigate("/tender-admin?tab=tenders", { state: { flash: { tone: "ok", text: "Draft deleted." } } });
        return;
      }
      const message = ACTIONS[pending].done;
      setPending(null);
      await onDone(message);
    } catch (err) {
      setError(errMessage(err, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (!actions.length) {
    return (
      <p className="tp-hint">
        {tender.status === "awarded"
          ? "This tender is awarded. Edit the award note in the details below."
          : "This tender is cancelled. It stays on the website marked Cancelled."}
      </p>
    );
  }

  const publishBlocked = pending === "publish" && (blockers.length > 0 || dirty);
  return (
    <div>
      {tender.status === "draft" && blockers.length > 0 && (
        <Banner tone="warn" title="Before you can publish">
          <p>This tender needs {blockers.join(", ")}.</p>
        </Banner>
      )}
      {!pending && (
        <div className="tp-actions">
          {actions.map((key) => (
            <button
              key={key}
              type="button"
              className={`tp-btn ${ACTIONS[key].tone}`}
              disabled={key === "publish" && (blockers.length > 0 || dirty)}
              onClick={() => setPending(key)}
            >
              {ACTIONS[key].label}
            </button>
          ))}
          {dirty && actions.includes("publish") && <span className="tp-hint">Save your changes before publishing.</span>}
        </div>
      )}
      {pending && (
        <div className="tp-confirm">
          <p>{ACTIONS[pending].confirm}</p>
          {pending === "award" && (
            <Field id="award-note" label="Award note" hint="Shown on the website, e.g. who won and for how much">
              <textarea
                id="award-note"
                className="tp-input tp-textarea"
                rows={3}
                value={awardNote}
                onChange={(e) => setAwardNote(e.target.value)}
              />
            </Field>
          )}
          {error && <Banner tone="error">{error}</Banner>}
          <div className="tp-actions">
            <button
              type="button"
              className={`tp-btn ${ACTIONS[pending].tone || ""}`}
              disabled={busy || publishBlocked}
              onClick={run}
            >
              {busy ? "Working…" : `Yes, ${ACTIONS[pending].label.toLowerCase()}`}
            </button>
            <button
              type="button"
              className="tp-btn is-ghost"
              disabled={busy}
              onClick={() => {
                setPending(null);
                setError(null);
              }}
            >
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StageCard({ tender, onSaved }) {
  const [stage, setStage] = useState(tender.phase ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => setStage(tender.phase ?? 0), [tender.phase]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await tenderAdminApi.update(tender.id, { phase: stage }), `Stage set to “${STAGES[stage]}”.`);
    } catch (err) {
      setError(errMessage(err, "Couldn't update the stage."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tp-card">
      <StageTrack phase={stage} onPick={setStage} />
      <div className="tp-range-row">
        <label className="tp-label" htmlFor="tender-stage">
          Stage
        </label>
        <input
          id="tender-stage"
          type="range"
          className="tp-range"
          min={0}
          max={STAGES.length - 1}
          step={1}
          value={stage}
          aria-valuetext={STAGES[stage]}
          onChange={(e) => setStage(Number(e.target.value))}
        />
        <span className="tp-range-value">{STAGES[stage]}</span>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="tp-actions">
        <button type="button" className="tp-btn" disabled={busy || stage === (tender.phase ?? 0)} onClick={save}>
          {busy ? "Saving…" : "Save stage"}
        </button>
      </div>
    </div>
  );
}

function DocumentsCard({ tender, onChanged }) {
  const docs = tender.documents || [];
  const hasTenderDoc = docs.some((d) => d.role === "tender");
  const [label, setLabel] = useState(hasTenderDoc ? "" : "Tender document");
  const [role, setRole] = useState(hasTenderDoc ? "other" : "tender");
  const [source, setSource] = useState("file");
  const [file, setFile] = useState(null);
  const [href, setHref] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null); // "add" | document id
  const [removing, setRemoving] = useState(null);
  const [error, setError] = useState(null);

  const pickFile = ([f]) => {
    const okType = /\.(pdf|docx)$/i.test(f.name);
    const problem = !okType ? "Choose a PDF or DOCX file." : f.size > MAX_BYTES ? "The file is larger than 20 MB." : null;
    setErrors((e) => ({ ...e, file: problem }));
    setFile(problem ? null : f);
  };

  const add = async (e) => {
    e.preventDefault();
    const found = {};
    if (!label.trim()) found.label = "Give the document a label.";
    if (source === "file" && !file) found.file = "Choose a file.";
    if (source === "link" && !/^https?:\/\/\S+$/i.test(href.trim())) found.href = "Enter a full link starting with https://";
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy("add");
    setError(null);
    try {
      if (source === "file") await tenderAdminApi.addDocumentFile(tender.id, { label: label.trim(), role, file });
      else await tenderAdminApi.addDocumentLink(tender.id, { label: label.trim(), role, href: href.trim() });
      setLabel("");
      setRole("other");
      setFile(null);
      setHref("");
      await onChanged("Document added.");
    } catch (err) {
      setError(errMessage(err, "Couldn't add the document."));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (doc) => {
    setBusy(doc.id);
    setError(null);
    try {
      await tenderAdminApi.removeDocument(tender.id, doc.id);
      setRemoving(null);
      await onChanged("Document removed.");
    } catch (err) {
      setError(errMessage(err, "Couldn't remove the document."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="tp-card">
      {docs.length ? (
        <ul className="tp-doclist">
          {docs.map((d) => (
            <li key={d.id}>
              <em className="tp-kind">{d.kind || "Link"}</em>
              <div className="tp-doclist-main">
                <a href={d.url} target="_blank" rel="noopener noreferrer">
                  {d.label} ↗
                </a>
                <span className="tp-dim">{DOC_ROLE_LABEL[d.role] || d.role}</span>
              </div>
              {removing === d.id ? (
                <span className="tp-inline-confirm">
                  <button type="button" className="tp-btn is-sm is-danger" disabled={!!busy} onClick={() => remove(d)}>
                    {busy === d.id ? "Removing…" : "Yes, remove"}
                  </button>
                  <button type="button" className="tp-btn is-sm is-ghost" disabled={!!busy} onClick={() => setRemoving(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="tp-link" disabled={!!busy} onClick={() => setRemoving(d.id)}>
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="tp-empty">No documents yet.</p>
      )}

      <form className="tp-form tp-docform" onSubmit={add} noValidate>
        <h3 className="tp-h3">Add a document</h3>
        <div className="tp-grid">
          <Field id="doc-label" label="Label" required error={errors.label}>
            <input
              id="doc-label"
              className="tp-input"
              list="doc-label-list"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <datalist id="doc-label-list">
              {DOC_LABEL_SUGGESTIONS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field id="doc-role" label="Role">
            <select id="doc-role" className="tp-input tp-select" value={role} onChange={(e) => setRole(e.target.value)}>
              {Object.entries(DOC_ROLE_LABEL).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </Field>
          <div className="tp-field is-wide">
            <div className="tp-filters" role="group" aria-label="Document source">
              <button type="button" className="tp-filter" aria-pressed={source === "file"} onClick={() => setSource("file")}>
                Upload a file
              </button>
              <button type="button" className="tp-filter" aria-pressed={source === "link"} onClick={() => setSource("link")}>
                Link
              </button>
            </div>
          </div>
          {source === "file" ? (
            <FilePick
              id="doc-file"
              label="File"
              required
              wide
              accept={DOC_ACCEPT}
              disabled={busy === "add"}
              fileName={file?.name}
              hint="PDF or DOCX, up to 20 MB"
              error={errors.file}
              onFiles={pickFile}
            />
          ) : (
            <Field id="doc-href" label="Link" required wide error={errors.href} hint="e.g. a Google Drive or CPPP link">
              <input
                id="doc-href"
                type="url"
                className="tp-input"
                placeholder="https://"
                value={href}
                onChange={(e) => setHref(e.target.value)}
              />
            </Field>
          )}
        </div>
        {error && <Banner tone="error">{error}</Banner>}
        <div className="tp-actions">
          <button type="submit" className="tp-btn" disabled={!!busy}>
            {busy === "add" ? "Adding…" : "Add document"}
          </button>
        </div>
      </form>
    </div>
  );
}

const noteFields = (t) => ({ note: t.note || "", award_note: t.award_note || "" });

function DetailsCard({ tender, form, setForm, notes, setNotes, onSaved }) {
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const save = async (e) => {
    e.preventDefault();
    const { fields, errors: found } = formToTender(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setError("Some fields need attention.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await tenderAdminApi.update(tender.id, {
        ...fields,
        note: notes.note.trim() || null,
        award_note: notes.award_note.trim() || null,
      });
      onSaved(updated, "Details saved.");
    } catch (err) {
      const serverFields = fieldErrors(err);
      if (Object.keys(serverFields).length) setErrors(serverFields);
      setError(errMessage(err, "Couldn't save the details."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="tp-form" onSubmit={save} noValidate>
      <TenderFieldsForm
        form={form}
        errors={errors}
        disabled={busy}
        onChange={(key, value) => setForm((f) => ({ ...f, [key]: value }))}
      />
      <fieldset className="tp-fieldset" disabled={busy}>
        <legend className="tp-legend">Notes</legend>
        <div className="tp-grid">
          <Field id="tender-note" label="Note" hint="Shown with the tender on the website" wide>
            <textarea
              id="tender-note"
              className="tp-input tp-textarea"
              rows={3}
              value={notes.note}
              onChange={(e) => setNotes((n) => ({ ...n, note: e.target.value }))}
            />
          </Field>
          <Field id="tender-award-note" label="Award note" hint="Who won and for how much, once awarded" wide>
            <textarea
              id="tender-award-note"
              className="tp-input tp-textarea"
              rows={3}
              value={notes.award_note}
              onChange={(e) => setNotes((n) => ({ ...n, award_note: e.target.value }))}
            />
          </Field>
        </div>
      </fieldset>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="tp-actions">
        <button type="submit" className="tp-btn is-blue" disabled={busy}>
          {busy ? "Saving…" : "Save details"}
        </button>
      </div>
    </form>
  );
}

export default function TenderEditPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [tender, setTender] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState(null);
  const [notes, setNotes] = useState(null);
  const [flash, setFlash] = useState(location.state?.flash || null);
  const bids = useAsync(() => tenderAdminApi.bids(id), [id]);

  // A flash rides in on navigation state once; drop it so a reload doesn't repeat it.
  useEffect(() => {
    if (location.state?.flash) navigate(location.pathname, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const adopt = (t) => {
    setTender(t);
    setForm(tenderToForm(t));
    setNotes(noteFields(t));
  };

  const load = () => {
    setLoadError(null);
    return tenderAdminApi.tender(id).then(adopt, setLoadError);
  };

  useEffect(() => {
    let live = true;
    setTender(null);
    setLoadError(null);
    tenderAdminApi.tender(id).then(
      (t) => live && adopt(t),
      (err) => live && setLoadError(err),
    );
    return () => {
      live = false;
    };
  }, [id]);

  if (loadError) {
    return (
      <TenderShell portal="tender_admin" crumb="Tender">
        <LoadError error={loadError} onRetry={load} />
      </TenderShell>
    );
  }
  if (!tender) {
    return (
      <TenderShell portal="tender_admin" crumb="Tender">
        <Loading />
      </TenderShell>
    );
  }

  const dirty =
    JSON.stringify(form) !== JSON.stringify(tenderToForm(tender)) ||
    JSON.stringify(notes) !== JSON.stringify(noteFields(tender));
  const blockers = publishBlockers(tender, (tender.documents || []).some((d) => d.role === "tender"));
  const bidList = bids.data?.bids || [];

  // Status changes and document edits re-read the tender. The details form
  // follows the fresh values (publishing fills in published_on, awarding the
  // award note) unless it holds unsaved edits. The action itself already
  // succeeded, so a failed re-read only asks for a reload.
  const refresh = async (message) => {
    try {
      const t = await tenderAdminApi.tender(id);
      if (dirty) setTender(t);
      else adopt(t);
      setFlash({ tone: "ok", text: message });
    } catch {
      setFlash({ tone: "warn", text: `${message} Reload the page to see the latest state.` });
    }
  };
  const saved = (updated, message) => {
    adopt({ ...tender, ...updated });
    setFlash({ tone: "ok", text: message });
  };
  const stageSaved = (updated, message) => {
    setTender((t) => ({ ...t, ...updated }));
    setFlash({ tone: "ok", text: message });
  };

  return (
    <TenderShell portal="tender_admin" crumb="Tender">
      <PageHead
        left={<Link to="/tender-admin?tab=tenders">← All tenders</Link>}
        right={[KIND_LABEL[tender.kind] || tender.kind, tender.category, tender.tender_no].filter(Boolean).join(" · ")}
        title={tender.title}
      >
        <div className="tp-meta">
          <StatusChip status={tender.status} />
          {tender.published_at && <span>Published {fmtDateTime(tender.published_at)}</span>}
          {tender.bid_due_at && <span>Bids due {fmtDateTime(tender.bid_due_at)}</span>}
          {tender.status !== "draft" && (
            <a className="tp-link" href={PUBLIC_TENDERS_URL} target="_blank" rel="noopener noreferrer">
              View on artpark.in ↗
            </a>
          )}
        </div>
      </PageHead>
      <Toast flash={flash} onClose={() => setFlash(null)} />

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Status</h2>
        </div>
        <StatusActions key={tender.status} tender={tender} blockers={blockers} dirty={dirty} onDone={refresh} />
      </section>

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Stage</h2>
          <span className="tp-dim">Shown as the progress track on the website</span>
        </div>
        <StageCard tender={tender} onSaved={stageSaved} />
      </section>

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">
            Bids <span className="tp-count">{bidList.length}</span>
          </h2>
          <button type="button" className="tp-link" onClick={() => bids.reload()}>
            Refresh
          </button>
        </div>
        {bids.loading && !bids.data ? (
          <Loading />
        ) : bids.error ? (
          <LoadError error={bids.error} onRetry={bids.reload} />
        ) : (
          <BidsTable bids={bidList} />
        )}
      </section>

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Documents</h2>
        </div>
        <DocumentsCard tender={tender} onChanged={refresh} />
      </section>

      <section className="tp-section">
        <div className="tp-section-head">
          <h2 className="tp-h2">Details</h2>
          {dirty && <span className="tp-hint">Unsaved changes</span>}
        </div>
        <DetailsCard
          tender={tender}
          form={form}
          setForm={setForm}
          notes={notes}
          setNotes={setNotes}
          onSaved={saved}
        />
      </section>
    </TenderShell>
  );
}
