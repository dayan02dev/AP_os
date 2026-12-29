// RDI Scheme answer renderers (VIP applications with rdi_apply = "Yes").
//
//   InrAnswer           — a rupee amount (rdi_total_raise, rdi_valuation)
//   InvestorsAnswer     — rdi_investors [{ name, amount_inr, mode }]
//   RdiExtractionAnswer — the detail payload's `rdi` block: what the AI read
//                         from the project document (amount asked, status and
//                         findings, plan for usage of funds), the round still
//                         uncovered, and any flags.
// Reuse the cap-table / inset answer styles.

import EmptyAnswer from "./EmptyAnswer.jsx";

const ROW_2 = { gridTemplateColumns: "220px 1fr" };
const ROW_INVESTORS = { gridTemplateColumns: "1fr 110px 160px" };

function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v.replace(/[,\s₹]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

// ₹ with Indian digit grouping: 50000000 → "₹5,00,00,000".
export function formatInr(v) {
  const n = toNumber(v);
  return n == null ? "" : `₹${Math.round(n).toLocaleString("en-IN")}`;
}

// Short form for scanning: ₹5 Cr / ₹50 L / ₹75,000.
export function formatInrShort(v) {
  const n = toNumber(v);
  if (n == null) return "";
  if (Math.abs(n) >= 1e7) return `₹${+(n / 1e7).toFixed(2)} Cr`;
  if (Math.abs(n) >= 1e5) return `₹${+(n / 1e5).toFixed(2)} L`;
  return formatInr(n);
}

export function InrAnswer({ value }) {
  const full = formatInr(value);
  if (!full) return <EmptyAnswer />;
  const short = formatInrShort(value);
  return <div className="ans-inset mono">{short !== full ? `${full} · ${short}` : full}</div>;
}

export function InvestorsAnswer({ value }) {
  const list = Array.isArray(value) ? value.filter(Boolean) : [];
  if (list.length === 0) return <EmptyAnswer />;
  const total = list.reduce((sum, i) => sum + (toNumber(i.amount_inr) || 0), 0);
  return (
    <div className="ans-captable">
      <div className="row head" style={ROW_INVESTORS}>
        <span>Investor</span>
        <span>Mode</span>
        <span className="pct">Amount committed</span>
      </div>
      {list.map((i, idx) => (
        <div key={idx} className="row" style={ROW_INVESTORS}>
          <span>{i.name || "(unnamed)"}</span>
          <span>{i.mode || "—"}</span>
          <span className="pct">{formatInr(i.amount_inr) || "—"}</span>
        </div>
      ))}
      <div className="row head" style={ROW_INVESTORS}>
        <span>Total committed</span>
        <span />
        <span className="pct">{formatInr(total)}</span>
      </div>
    </div>
  );
}

export const RDI_AI_NOTE = "Read by AI from the project document — confirm with the founder";

function fundsText(funds) {
  if (!Array.isArray(funds) || funds.length === 0) return null;
  return funds
    .filter((f) => f && f.category)
    .map((f) => (typeof f.pct === "number" ? `${f.category} ${f.pct}%` : f.category))
    .join(" · ");
}

function uncoveredText(uncovered) {
  const n = toNumber(uncovered);
  if (n == null) return null;
  if (n <= 0) return "Fully covered by the RDI ask and named investors";
  return `${formatInr(n)} has no named investor yet`;
}

export function RdiExtractionAnswer({ value }) {
  const ext = value?.extraction || null;
  if (!ext) {
    return <EmptyAnswer message="Not read yet — the project document hasn't been processed." />;
  }
  const flags = Array.isArray(value?.flags) ? value.flags.filter((f) => f && (f.message || f.code)) : [];
  const rows = [
    ["Amount asked from RDI", ext.amount_asked_inr != null ? formatInr(ext.amount_asked_inr) : "Not found in the document"],
    ["Current status and findings", ext.status_findings || "Not found in the document"],
    ["Plan for usage of the funds", fundsText(ext.funds_usage) || "Not found in the document"],
    ["Round still uncovered", uncoveredText(value?.uncovered_inr) || "—"],
  ];
  return (
    <div data-testid="rdi-extraction">
      {ext.error ? (
        <div className="ans-inset" role="status">
          Couldn&apos;t read the project document: {ext.error}
        </div>
      ) : (
        <div className="ans-captable">
          {rows.map(([label, text]) => (
            <div key={label} className="row" style={ROW_2}>
              <span className="row-label" style={{ color: "var(--ink-dim)" }}>{label}</span>
              <span style={{ whiteSpace: "pre-wrap" }}>{text}</span>
            </div>
          ))}
        </div>
      )}
      {flags.length > 0 && (
        <ul style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 14 }}>
          {flags.map((f, i) => <li key={f.code || i}>{f.message || f.code}</li>)}
        </ul>
      )}
      <p className="q-block-help" style={{ marginTop: 8 }}>{RDI_AI_NOTE}</p>
    </div>
  );
}
