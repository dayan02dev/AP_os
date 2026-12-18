// /tender-admin/tenders/new — issue a tender from its PDF in three steps:
//   1 Upload  the PDF goes to storage, then the backend reads its fields
//   2 Details the fields, prefilled from the PDF and editable. When the read
//             fails (extraction_error, or the call itself) the admin fills
//             them in by hand.
//   3 Review  every field read-only, then Save draft or Publish.

import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { tenderAdminApi } from "../../lib/tendersApi.js";
import { errMessage, fieldErrors, fmtBytes } from "../../lib/tenderFormat.js";
import TenderFieldsForm, { TenderSummary } from "./TenderFieldsForm.jsx";
import TenderShell from "./TenderShell.jsx";
import { formToTender, publishBlockers, tenderToForm } from "./tenderFields.js";
import { Banner, FilePick, PageHead } from "./ui.jsx";

const MAX_BYTES = 20 * 1024 * 1024;
const STEPS = [
  ["upload", "Upload"],
  ["details", "Details"],
  ["review", "Review"],
];

const isPdf = (file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export default function TenderNewPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState("upload");
  const [started, setStarted] = useState(false);
  const [doc, setDoc] = useState(null); // stored tender PDF {path, name, size}
  const [extracted, setExtracted] = useState(null);
  const [extractionError, setExtractionError] = useState(null);
  const [form, setForm] = useState(() => tenderToForm({}));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null); // upload | extract | save | publish
  const [error, setError] = useState(null);

  const review = useMemo(() => formToTender(form), [form]);
  const blockers = publishBlockers(review.fields, !!doc);

  const onChange = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const onFile = async ([file]) => {
    setError(null);
    if (!isPdf(file)) {
      setError("Choose the tender as a PDF.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("The PDF is larger than 20 MB.");
      return;
    }
    setBusy("upload");
    let stored;
    try {
      stored = await tenderAdminApi.upload(file);
    } catch (err) {
      setBusy(null);
      setError(errMessage(err, "Couldn't upload the PDF."));
      return;
    }
    setBusy("extract");
    let fields = {};
    let problem = null;
    let saved = stored;
    try {
      const res = await tenderAdminApi.extract(stored);
      fields = res?.fields || {};
      problem = res?.extraction_error || null;
      if (res?.upload) saved = res.upload;
    } catch (err) {
      problem = errMessage(err, "The extraction service didn't answer.");
    }
    setDoc(saved);
    setExtracted(Object.keys(fields).length ? fields : null);
    setExtractionError(problem);
    setForm(tenderToForm(fields));
    setErrors({});
    setStarted(true);
    setBusy(null);
    setStep("details");
  };

  const startByHand = () => {
    setDoc(null);
    setExtracted(null);
    setExtractionError(null);
    setForm(tenderToForm({}));
    setErrors({});
    setError(null);
    setStarted(true);
    setStep("details");
  };

  const goReview = () => {
    setErrors(review.errors);
    if (Object.keys(review.errors).length) {
      setError("Some fields need attention.");
      setStep("details");
      return;
    }
    setError(null);
    setStep("review");
  };

  const save = async (publish) => {
    if (Object.keys(review.errors).length) {
      goReview();
      return;
    }
    setBusy(publish ? "publish" : "save");
    setError(null);
    const body = { ...review.fields, status: "draft" };
    if (doc) body.tender_document = { path: doc.path, name: doc.name, size: doc.size };
    if (extracted) body.extracted = extracted;
    let created;
    try {
      created = await tenderAdminApi.create(body);
    } catch (err) {
      setBusy(null);
      const serverFields = fieldErrors(err);
      if (Object.keys(serverFields).length) {
        setErrors(serverFields);
        setStep("details");
      }
      setError(errMessage(err, "Couldn't save the tender."));
      return;
    }
    let flash = { tone: "ok", text: "Draft saved." };
    if (publish) {
      try {
        await tenderAdminApi.publish(created.id);
        flash = { tone: "ok", text: "Published. The tender is live on artpark.in/tenders." };
      } catch (err) {
        flash = { tone: "error", text: `Saved as a draft, but publishing failed: ${errMessage(err)}` };
      }
    }
    navigate(`/tender-admin/tenders/${created.id}`, { state: { flash } });
  };

  const stepOpen = (key) => !busy && (key === "upload" || started);

  return (
    <TenderShell portal="tender_admin" crumb="New tender">
      <PageHead
        left={<Link to="/tender-admin">← Tender Admin</Link>}
        right="New tender"
        title={
          <>
            Issue a <span className="tt">tender</span>
          </>
        }
        lede="Upload the tender PDF and we'll fill in the details from it. Check every field, review, then save a draft or publish."
      />

      <ol className="tp-steps" aria-label="Steps">
        {STEPS.map(([key, label], i) => (
          <li key={key}>
            <button
              type="button"
              className={`tp-step${step === key ? " is-active" : ""}`}
              aria-current={step === key ? "step" : undefined}
              disabled={!stepOpen(key)}
              onClick={() => (key === "review" ? goReview() : setStep(key))}
            >
              <span className="tp-step-n">{i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      {step === "upload" && (
        <section className="tp-section">
          {started && (
            <Banner tone="info">Uploading another PDF replaces the details you&apos;ve entered.</Banner>
          )}
          <div className="tp-drop">
            <FilePick
              id="tender-pdf"
              label="Tender PDF"
              accept="application/pdf,.pdf"
              buttonText="Choose PDF"
              disabled={!!busy}
              fileName={
                busy === "upload"
                  ? "Uploading…"
                  : busy === "extract"
                    ? "Reading the tender…"
                    : doc
                      ? `${doc.name}${doc.size ? ` · ${fmtBytes(doc.size)}` : ""}`
                      : ""
              }
              hint="PDF, up to 20 MB. Reading it can take up to a minute."
              onFiles={onFile}
            />
          </div>
          {error && <Banner tone="error">{error}</Banner>}
          <div className="tp-actions">
            <button type="button" className="tp-link" disabled={!!busy} onClick={startByHand}>
              No PDF? Fill in the details by hand
            </button>
          </div>
        </section>
      )}

      {step === "details" && (
        <section className="tp-section">
          {extractionError ? (
            <Banner tone="warn" title="We couldn't read the details from the PDF">
              <p>{extractionError}</p>
              <p>Fill in the fields below by hand. The PDF is still attached as the tender document.</p>
            </Banner>
          ) : doc ? (
            <Banner tone="info">Filled in from {doc.name}. Check every field before you publish.</Banner>
          ) : (
            <Banner tone="info">No tender PDF. You can attach the tender document after saving the draft.</Banner>
          )}
          <form
            className="tp-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              goReview();
            }}
          >
            <TenderFieldsForm form={form} errors={errors} onChange={onChange} />
            {error && <Banner tone="error">{error}</Banner>}
            <div className="tp-actions">
              <button type="submit" className="tp-btn">
                Review <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {step === "review" && (
        <section className="tp-section">
          <TenderSummary fields={review.fields} />
          <div className="tp-block">
            <h3 className="tp-h3">Documents</h3>
            {doc ? (
              <ul className="tp-files">
                <li>
                  Tender document · {doc.name}
                  {doc.size ? ` · ${fmtBytes(doc.size)}` : ""}
                </li>
              </ul>
            ) : (
              <p className="tp-empty">No tender document. Attach it on the tender page after saving.</p>
            )}
          </div>
          {blockers.length > 0 && (
            <Banner tone="warn" title="Before you can publish">
              <p>This tender needs {blockers.join(", ")}.</p>
            </Banner>
          )}
          {error && <Banner tone="error">{error}</Banner>}
          <div className="tp-actions">
            <button type="button" className="tp-btn is-ghost" disabled={!!busy} onClick={() => setStep("details")}>
              <span aria-hidden="true">←</span> Edit details
            </button>
            <button type="button" className="tp-btn" disabled={!!busy} onClick={() => save(false)}>
              {busy === "save" ? "Saving…" : "Save draft"}
            </button>
            <button
              type="button"
              className="tp-btn is-blue"
              disabled={!!busy || blockers.length > 0}
              onClick={() => save(true)}
            >
              {busy === "publish" ? "Publishing…" : "Publish"}
            </button>
          </div>
        </section>
      )}
    </TenderShell>
  );
}
