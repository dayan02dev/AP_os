// One sign-up / application step's fields, in the sign-up design's markup
// (.su-fields / .cp-f / .field / .cp-opts / .sg-rows / .sg-note), driven by the
// field definitions in tracks.js (sign-up) and pages/apply/spec.js (TIR and
// VIP applications).

import { Link } from "react-router-dom";
import { visibleFields } from "./tracks.js";
import { countWords, rowsTotalLabel } from "../apply/answers.js";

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
  basic_full_name: "name",
  basic_email: "email",
  basic_phone: "tel",
};

const fmtSize = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function FileField({ f, id, value, onChange, disabled }) {
  const items = asList(value);
  const full = f.multi && f.maxFiles && items.length >= f.maxFiles;
  const removable = !!f.multi;
  return (
    <>
      {!full && (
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
            multiple={!!f.multi}
            disabled={disabled}
            style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
            onChange={(e) => {
              const picked = Array.from(e.target.files || []);
              e.target.value = "";
              if (!picked.length) return;
              onChange(f.multi ? [...items, ...picked] : picked[0]);
            }}
          />
          <span className="btn btn-ghost" style={{ pointerEvents: "none" }}>
            {items.length && !f.multi ? "Replace file" : f.multi && items.length ? "Add files" : "Choose file"}
          </span>
          <span style={{ fontSize: 14, color: "var(--ink-soft)", minWidth: 0 }}>
            {f.hint}
            {!removable && value && <span className="file-name">{value.name}</span>}
          </span>
        </label>
      )}
      {removable && items.length > 0 && (
        <ul className="sg-files">
          {items.map((it, i) => (
            <li key={it.file_uuid || `${it.name}-${i}`} className={it.missing ? "is-missing" : ""}>
              <span className="file-name">{it.name}</span>
              <small>{it.missing ? "Attach this file again" : it.size ? fmtSize(it.size) : ""}</small>
              <button
                type="button"
                className="sg-rx"
                aria-label={`Remove ${it.name}`}
                disabled={disabled}
                onClick={() => onChange(f.multi ? items.filter((_, j) => j !== i) : null)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const BLANK_ROW = { name: "", amount: "", mode: "" };

function RowsField({ f, id, value, onChange }) {
  const { cfg } = f;
  const list = Array.isArray(value) && value.length ? value : [BLANK_ROW];
  const put = (next) => onChange(next);
  const update = (i, patch) => put(list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const unit = cfg.unit === "%";
  return (
    <div className="sg-rows">
      <div className="sg-rh">
        <span>#</span>
        <span>{cfg.h1}</span>
        <span>{cfg.h2}</span>
        <span />
      </div>
      {list.map((r, i) => (
        <div className="sg-row" key={i}>
          <span className="sg-rn">{i + 1}</span>
          <input
            id={`${id}-${i}-n`}
            className="field"
            aria-label={`${cfg.h1} ${i + 1}`}
            placeholder={cfg.p1}
            value={r.name}
            onChange={(e) => update(i, { name: e.target.value })}
          />
          <input
            id={`${id}-${i}-a`}
            className="field"
            aria-label={`${cfg.h2} ${i + 1}`}
            inputMode={unit ? "decimal" : "numeric"}
            placeholder={cfg.p2}
            value={r.amount}
            onChange={(e) => update(i, { amount: e.target.value })}
          />
          <span className="sg-rxw">
            {list.length > 1 && (
              <button type="button" className="sg-rx" onClick={() => put(list.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}>
                ×
              </button>
            )}
          </span>
          <div className="sg-modes">
            <span className="sg-ml">{cfg.h3}</span>
            <div className="cp-opts row" role="group" aria-label={`${cfg.h3} ${i + 1}`}>
              {cfg.modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`cp-opt${r.mode === m ? " on" : ""}`}
                  aria-pressed={r.mode === m}
                  onClick={() => update(i, { mode: m })}
                >
                  <i />
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      ))}
      <div className="sg-rf">
        {list.length < (cfg.max || 12) && (
          <button type="button" className="btn btn-ghost" onClick={() => put([...list, BLANK_ROW])}>
            {cfg.add}
          </button>
        )}
        <span>
          {cfg.tl}: <b>{rowsTotalLabel(list, cfg.unit)}</b>
        </span>
      </div>
    </div>
  );
}

function Counter({ f, value }) {
  const text = String(value || "");
  const parts = [];
  if (f.maxChars) parts.push(`${text.length.toLocaleString("en-IN")} / ${f.maxChars.toLocaleString("en-IN")} characters`);
  if (f.minWords) {
    const words = countWords(text);
    parts.push(`${words} ${words === 1 ? "word" : "words"}${words < f.minWords ? ` (at least ${f.minWords})` : ""}`);
  }
  return <span className="sg-count">{parts.join(" · ")}</span>;
}

export default function StepFields({ step, values, errors, onChange, idPrefix, notes = {}, disabled = false }) {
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
        if (f.kind === "note") {
          return (
            <div key={f.key}>
              <div className="cp-f">
                <div className="sg-note">
                  <p>{f.label}</p>
                  <Link className="btn btn-dark" to={f.to}>
                    {f.ph}
                  </Link>
                </div>
              </div>
            </div>
          );
        }
        return (
          <div key={f.key} className={f.half ? "half" : ""}>
            <div className={`cp-f${err ? " has-err" : ""}`} data-key={f.key}>
              {f.kind !== "check" && (
                <label htmlFor={f.kind === "opts" || f.kind === "rows" ? undefined : id} className="q">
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
                  inputMode={f.kind === "number" || f.money ? "numeric" : undefined}
                  maxLength={f.maxChars}
                  readOnly={f.readOnly}
                  aria-invalid={!!err}
                  aria-describedby={describedBy}
                />
              )}
              {f.kind === "area" && (
                <>
                  <textarea
                    id={id}
                    className="field"
                    rows={4}
                    placeholder={f.ph}
                    value={value ?? ""}
                    onChange={(e) => set(e.target.value)}
                    maxLength={f.maxChars}
                    aria-invalid={!!err}
                    aria-describedby={describedBy}
                  />
                  {(f.maxChars || f.minWords) && <Counter f={f} value={value} />}
                </>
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
              {f.kind === "rows" && <RowsField f={f} id={id} value={value} onChange={set} />}
              {f.kind === "file" && <FileField f={f} id={id} value={value} onChange={set} disabled={disabled} />}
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
              {notes[f.key] && (
                <span className="sg-fnote" role="status">
                  {notes[f.key]}
                </span>
              )}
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
