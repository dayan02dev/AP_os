// One sign-up step's fields, in the sign-up design's markup (.su-fields /
// .cp-f / .field / .cp-opts), driven by the field definitions in tracks.js.

import { visibleFields } from "./tracks.js";

const INPUT_KINDS = new Set(["text", "email", "tel", "url", "number", "date", "password"]);
const AUTOCOMPLETE = {
  login_email: "username",
  password: "new-password",
  password2: "new-password",
  first_name: "given-name",
  last_name: "family-name",
  email: "email",
  phone: "tel",
  contact_email: "email",
  contact_phone: "tel",
  city: "address-level2",
  state: "address-level1",
  pincode: "postal-code",
};

function FileField({ f, id, value, onChange }) {
  return (
    <label
      style={{
        display: "flex",
        gap: 14,
        alignItems: "center",
        padding: 20,
        border: "1px dashed var(--line-strong)",
        background: "var(--paper-soft)",
        cursor: "pointer",
        position: "relative",
      }}
    >
      <input
        id={id}
        type="file"
        accept={f.accept}
        style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
      <span className="btn btn-ghost" style={{ pointerEvents: "none" }}>
        {value ? "Replace file" : "Choose file"}
      </span>
      <span style={{ fontSize: 14, color: "var(--ink-soft)", minWidth: 0 }}>
        {f.hint}
        {value && <span className="file-name">{value.name}</span>}
      </span>
    </label>
  );
}

export default function StepFields({ step, values, errors, onChange, idPrefix }) {
  const fields = visibleFields(step, values);
  return (
    <div className="su-fields">
      {fields.map((f) => {
        const id = `${idPrefix}-${f.key}`;
        const value = values[f.key];
        const err = errors[f.key];
        const hintTop = !!f.hint && f.kind !== "file" && !f.half;
        const hintBottom = !!f.hint && f.kind !== "file" && !!f.half;
        const required = f.req || (f.reqIf && f.reqIf(values));
        const describedBy = err ? `${id}-err` : undefined;
        const set = (v) => onChange(f.key, v);
        return (
          <div key={f.key} className={f.half ? "half" : ""}>
            <div className={`cp-f${err ? " has-err" : ""}`}>
              {f.kind !== "check" && (
                <label htmlFor={f.kind === "opts" ? undefined : id} className="q">
                  {f.label}
                  {required && (
                    <>
                      {" "}
                      <span className="req">*</span>
                    </>
                  )}
                </label>
              )}
              {hintTop && <span className="hint">{f.hint}</span>}
              {f.items?.length > 0 && (
                <div className="sg-cover">
                  <span>{f.intro}</span>
                  <ul>
                    {f.items.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              {INPUT_KINDS.has(f.kind) && (
                <input
                  id={id}
                  className="field"
                  type={f.kind}
                  placeholder={f.ph}
                  value={value ?? ""}
                  onChange={(e) => set(e.target.value)}
                  autoComplete={AUTOCOMPLETE[f.key]}
                  inputMode={f.kind === "number" ? "numeric" : undefined}
                  aria-invalid={!!err}
                  aria-describedby={describedBy}
                />
              )}
              {f.kind === "area" && (
                <textarea
                  id={id}
                  className="field"
                  rows={4}
                  placeholder={f.ph}
                  value={value ?? ""}
                  onChange={(e) => set(e.target.value)}
                  aria-invalid={!!err}
                  aria-describedby={describedBy}
                />
              )}
              {f.kind === "select" && (
                <select
                  id={id}
                  className="field"
                  value={value ?? ""}
                  onChange={(e) => set(e.target.value)}
                  aria-invalid={!!err}
                  aria-describedby={describedBy}
                >
                  <option value="">Select…</option>
                  {f.opts.map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
              {f.kind === "opts" && (
                <div className={`cp-opts${f.row ? " row" : ""}`} role="group" aria-label={f.label} aria-describedby={describedBy}>
                  {f.opts.map(([v, label]) => {
                    const list = Array.isArray(value) ? value : [];
                    const on = f.multi ? list.includes(v) : value === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        className={`cp-opt${f.multi ? " sq" : ""}${on ? " on" : ""}`}
                        aria-pressed={on}
                        onClick={() => set(f.multi ? (on ? list.filter((x) => x !== v) : [...list, v]) : v)}
                      >
                        <i />
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
              {f.kind === "file" && <FileField f={f} id={id} value={value} onChange={set} />}
              {f.kind === "check" && (
                <label
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "flex-start",
                    fontSize: 15,
                    lineHeight: 1.55,
                    color: "var(--ink-soft)",
                    cursor: "pointer",
                  }}
                >
                  <input
                    id={id}
                    type="checkbox"
                    checked={!!value}
                    onChange={(e) => set(e.target.checked)}
                    aria-describedby={describedBy}
                    style={{ width: 18, height: 18, marginTop: 3, accentColor: "var(--artblue)", flex: "none" }}
                  />{" "}
                  {f.label}
                </label>
              )}
              {hintBottom && <span className="hint">{f.hint}</span>}
              {err && (
                <span id={`${id}-err`} className="sg-err" role="alert">
                  {err}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
