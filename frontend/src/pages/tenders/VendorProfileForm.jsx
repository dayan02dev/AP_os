// The vendor's own registration, editable while it is pending or rejected
// (PUT /vendor/me). Saving a rejected registration sends it back for review.
// KYC files upload straight to storage as soon as they are chosen.

import { useState } from "react";
import { vendorApi } from "../../lib/tendersApi.js";
import { errMessage, fieldErrors, fmtBytes } from "../../lib/tenderFormat.js";
import { Banner, Field, FilePick } from "./ui.jsx";
import { DECLARATIONS, DOC_KINDS, VENDOR_SECTIONS, formToVendorIn, vendorToForm } from "./vendorFields.js";

const KYC_MAX_BYTES = 10 * 1024 * 1024;
const KYC_ACCEPT = "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png";
const KYC_FILE_RE = /\.(pdf|jpe?g|png)$/i;
const KYC_MIMES = ["application/pdf", "image/jpeg", "image/png"];

function Control({ id, field, value, invalid, onChange }) {
  const common = {
    id,
    value,
    "aria-invalid": invalid || undefined,
    onChange: (e) => onChange(field.key, e.target.value),
  };
  if (field.type === "textarea") return <textarea className="tp-input tp-textarea" rows={3} {...common} />;
  if (field.type === "select") {
    // Keep a stored value the list doesn't know, so saving never changes it.
    const options =
      !value || field.options.some(([v]) => v === value) ? field.options : [...field.options, [value, value]];
    return (
      <select className="tp-input tp-select" {...common}>
        <option value="">{field.required ? "Choose…" : "—"}</option>
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    );
  }
  const type = field.type === "email" || field.type === "tel" ? field.type : "text";
  return (
    <input
      type={type}
      inputMode={field.type === "int" ? "numeric" : undefined}
      className={`tp-input${field.upper ? " tp-upper" : ""}`}
      {...common}
    />
  );
}

export default function VendorProfileForm({ vendor, onSaved, onCancel }) {
  const [form, setForm] = useState(() => vendorToForm(vendor));
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const resubmit = vendor.status === "rejected";

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setTurnover = (i, key, value) =>
    setForm((f) => ({ ...f, turnover: f.turnover.map((row, j) => (j === i ? { ...row, [key]: value } : row)) }));
  const setDocError = (kind, message) => setErrors((e) => ({ ...e, [`doc_${kind}`]: message }));

  const upload = async (kind, [file]) => {
    if (!KYC_MIMES.includes(file.type) && !KYC_FILE_RE.test(file.name)) {
      setDocError(kind, "Upload a PDF, JPG or PNG.");
      return;
    }
    if (file.size > KYC_MAX_BYTES) {
      setDocError(kind, "The file is larger than 10 MB.");
      return;
    }
    setDocError(kind, null);
    setUploading(kind);
    try {
      const doc = await vendorApi.uploadDocument(kind, file);
      setForm((f) => ({ ...f, documents: { ...f.documents, [kind]: doc } }));
    } catch (err) {
      setDocError(kind, errMessage(err, "Couldn't upload the file."));
    } finally {
      setUploading(null);
    }
  };

  const removeDoc = (kind) =>
    setForm((f) => {
      const { [kind]: _removed, ...rest } = f.documents;
      return { ...f, documents: rest };
    });

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    const { body, errors: found } = formToVendorIn(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setError("Some details need attention. See the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      await vendorApi.update(body);
      onSaved(resubmit);
    } catch (err) {
      const serverFields = fieldErrors(err);
      if (Object.keys(serverFields).length) setErrors(serverFields);
      setError(errMessage(err, "Couldn't save your registration."));
    } finally {
      setSaving(false);
    }
  };

  // Which documents are required follows the details as typed.
  const live = {
    gstin: form.gstin.trim(),
    entity_type: form.entity_type,
    msme_udyam: form.msme_udyam.trim(),
    dpiit_number: form.dpiit_number.trim(),
    bank_account_number: form.bank_account_number.trim(),
  };

  return (
    <form className="tp-form" onSubmit={submit} noValidate>
      {VENDOR_SECTIONS.map((section) => (
        <fieldset className="tp-fieldset" key={section.title}>
          <legend className="tp-legend">{section.title}</legend>
          <div className="tp-grid">
            {section.fields.map((f) => (
              <Field
                key={f.key}
                id={`vf-${f.key}`}
                label={f.label}
                required={f.required}
                hint={f.hint}
                error={errors[f.key]}
                wide={f.wide}
              >
                <Control id={`vf-${f.key}`} field={f} value={form[f.key]} invalid={!!errors[f.key]} onChange={set} />
              </Field>
            ))}
            {section.title === "Business" && (
              <div className="tp-field is-wide">
                <span className="tp-label">Annual turnover (₹)</span>
                {form.turnover.map((row, i) => (
                  <div className="tp-turnover" key={i}>
                    <input
                      className="tp-input"
                      aria-label={`Financial year ${i + 1}`}
                      placeholder="2024-25"
                      value={row.fy}
                      onChange={(e) => setTurnover(i, "fy", e.target.value)}
                    />
                    <input
                      className="tp-input"
                      inputMode="decimal"
                      aria-label={`Turnover ${i + 1} in rupees`}
                      placeholder="Turnover in ₹"
                      value={row.amount}
                      onChange={(e) => setTurnover(i, "amount", e.target.value)}
                    />
                    {errors[`turnover_${i}`] && (
                      <p className="tp-error" role="alert">
                        {errors[`turnover_${i}`]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </fieldset>
      ))}

      <fieldset className="tp-fieldset">
        <legend className="tp-legend">Documents</legend>
        <p className="tp-hint">PDF, JPG or PNG, up to 10 MB each.</p>
        <div className="tp-grid">
          {DOC_KINDS.map((d) => {
            const doc = form.documents[d.kind];
            const required = d.required(live);
            return (
              <div key={d.kind} className="tp-doc-field">
                <FilePick
                  id={`vf-doc-${d.kind}`}
                  label={d.label}
                  required={required}
                  accept={KYC_ACCEPT}
                  disabled={!!uploading || saving}
                  buttonText={doc ? "Replace" : "Upload"}
                  fileName={
                    uploading === d.kind
                      ? "Uploading…"
                      : doc
                        ? `${doc.name || "Uploaded"}${doc.size ? ` · ${fmtBytes(doc.size)}` : ""}`
                        : ""
                  }
                  error={errors[`doc_${d.kind}`]}
                  onFiles={(files) => upload(d.kind, files)}
                />
                {doc && !required && (
                  <button type="button" className="tp-link" onClick={() => removeDoc(d.kind)}>
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="tp-fieldset">
        <legend className="tp-legend">Declarations</legend>
        {DECLARATIONS.map(([key, text]) => (
          <div key={key} className={`tp-field${errors[key] ? " has-error" : ""}`}>
            <label className="tp-check" htmlFor={`vf-${key}`}>
              <input id={`vf-${key}`} type="checkbox" checked={form[key]} onChange={(e) => set(key, e.target.checked)} />
              <span>{text}</span>
            </label>
            {errors[key] && (
              <p className="tp-error" role="alert">
                {errors[key]}
              </p>
            )}
          </div>
        ))}
      </fieldset>

      {error && <Banner tone="error">{error}</Banner>}
      <div className="tp-actions">
        <button type="submit" className="tp-btn is-blue" disabled={saving || !!uploading}>
          {saving ? "Saving…" : resubmit ? "Resubmit for review" : "Save changes"}
        </button>
        {onCancel && (
          <button type="button" className="tp-btn is-ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
