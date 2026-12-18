// The editable tender fields (new-tender Details step and the tender page) and
// their read-only twin (new-tender Review step).

import { Dl, Field } from "./ui.jsx";
import { TENDER_SECTIONS, displayTenderValue } from "./tenderFields.js";

function Control({ id, field, value, disabled, invalid, onChange }) {
  const common = {
    id,
    disabled,
    "aria-invalid": invalid || undefined,
    onChange: (e) => onChange(field.key, e.target.value),
  };
  switch (field.type) {
    case "textarea":
      return <textarea className="tp-input tp-textarea" rows={4} value={value} {...common} />;
    case "select":
      return (
        <select className="tp-input tp-select" value={value} {...common}>
          {field.options.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      );
    case "date":
      return <input type="date" className="tp-input" value={value} {...common} />;
    case "datetime":
      return <input type="datetime-local" className="tp-input" value={value} {...common} />;
    case "amount":
      return <input type="text" inputMode="decimal" className="tp-input" placeholder="e.g. 150000" value={value} {...common} />;
    case "email":
    case "tel":
      return <input type={field.type} className="tp-input" value={value} {...common} />;
    default:
      return (
        <>
          <input type="text" className="tp-input" value={value} list={field.suggestions ? `${id}-list` : undefined} {...common} />
          {field.suggestions && (
            <datalist id={`${id}-list`}>
              {field.suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </>
      );
  }
}

export default function TenderFieldsForm({ form, errors = {}, disabled, onChange, idPrefix = "tf" }) {
  return TENDER_SECTIONS.map((section) => (
    <fieldset className="tp-fieldset" key={section.title} disabled={disabled}>
      <legend className="tp-legend">{section.title}</legend>
      <div className="tp-grid">
        {section.fields.map((f) => {
          const id = `${idPrefix}-${f.key}`;
          if (f.type === "checkbox") {
            return (
              <label key={f.key} className="tp-check is-wide" htmlFor={id}>
                <input
                  id={id}
                  type="checkbox"
                  checked={!!form[f.key]}
                  onChange={(e) => onChange(f.key, e.target.checked)}
                />
                <span>{f.label}</span>
              </label>
            );
          }
          return (
            <Field
              key={f.key}
              id={id}
              label={f.label}
              required={f.required}
              hint={f.hint}
              error={errors[f.key]}
              wide={f.wide}
            >
              <Control
                id={id}
                field={f}
                value={form[f.key] ?? ""}
                disabled={f.prebid && form.no_prebid}
                invalid={!!errors[f.key]}
                onChange={onChange}
              />
            </Field>
          );
        })}
      </div>
    </fieldset>
  ));
}

// Every field, read-only. `fields` are TenderFields (API values).
export function TenderSummary({ fields }) {
  return TENDER_SECTIONS.map((section) => (
    <div className="tp-block" key={section.title}>
      <h3 className="tp-h3">{section.title}</h3>
      <Dl
        items={section.fields
          .filter((f) => !(f.prebid && fields.no_prebid))
          .map((f) => [f.label, displayTenderValue(f, fields[f.key]), f.wide])}
      />
    </div>
  ));
}
