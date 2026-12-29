// VipNavigatorMemo — the "VIP memo · Navigator" for the pilot VIP applications.
// Renders the v2 memo JSON (backend ai_screening.sections.vip_memo_v2; contract
// in the VIP memo schema): header, snapshot, then a section rail (01–10, then
// 11–14 RDI Scheme sections for RDI applications, + Questions) beside one panel
// at a time. Long text may be a string or a list of
// bullet points (an item may be [lead, ...sub-points]). Reading progress is kept
// per viewer in localStorage. For print, every section is stacked.
import React, { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import "./VipNavigatorMemo.css";

// Placeholders in memo text (backend vip_memo_gen/tags.py). Founder tags (and the
// legacy one) show as a "To Verify" chip; AI cross-check tags are hidden.
const VERIFY_RE = /\s*\[Needs AI cross-verification\]/g;
const TAG_RE = /(\[Needs founder verification\]|\[Needs AI cross-verification\]|\[To be confirmed\])/;
const isTagged = (v) => TAG_RE.test(String(v ?? ""));
const ORDER = ["what", "why", "product", "tech", "competitors", "market", "team", "milestones", "funds", "risks"];
// RDI Scheme sections: only memos of RDI applications carry them (after the ten).
const RDI_ORDER = ["rdi_ask", "rdi_project", "rdi_funds", "rdi_questions"];
const TITLES = {
  what: "What the company does",
  why: "Why it matters",
  product: "The product",
  tech: "Technology edge",
  competitors: "Competitors",
  market: "Market",
  team: "Team and ownership",
  milestones: "12-month plan",
  funds: "Use of funds",
  risks: "Risks and how they're handled",
  rdi_ask: "RDI Scheme: the round",
  rdi_project: "RDI Scheme: the project",
  rdi_funds: "RDI Scheme: use of funds",
  rdi_questions: "RDI Scheme: questions",
  questions: "Questions for the founders",
};
const SHADES = ["1", ".78", ".56", ".38", ".2"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const pad = (n) => (n < 10 ? "0" : "") + n;
const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const readKey = (appId) => `vipnav.read.${appId}`;

function loadRead(appId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(readKey(appId)) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveRead(appId, read) {
  try {
    localStorage.setItem(readKey(appId), JSON.stringify(read));
  } catch {
    // Storage unavailable: progress simply isn't remembered.
  }
}

function formatDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  if (!m) return value ? String(value) : "";
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] || m[2]} ${m[1]}`;
}

const FOUNDER_TITLE = "A claim made by the founders that we have not verified yet — it may be overstated";

export function Pending() {
  return <span className="m3-pending m3-founder" title={FOUNDER_TITLE}>To Verify</span>;
}

/** Text with every verification tag replaced by its dashed chip. A list is
 *  rendered as bullets (never String(list), which joins items with commas). */
export function T({ children }) {
  if (children == null || children === "") return null;
  if (Array.isArray(children)) return <Points value={children} className={null} />;
  const raw = String(children);
  if (!isTagged(raw)) return raw;
  // AI cross-check tags are not shown; a value that was only that tag reads "—".
  const text = raw.replace(VERIFY_RE, "").trim();
  if (!text) return "—";
  if (!isTagged(text)) return text;
  // split() with a capture group keeps each tag at the odd indexes.
  const parts = text.split(TAG_RE);
  return (
    <>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {i % 2 ? <Pending /> : part}
        </React.Fragment>
      ))}
    </>
  );
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Source lines can quote uploaded file names, which sometimes hold an e-mail. */
const scrub = (v) => (typeof v === "string" ? v.replace(EMAIL, "[email removed]") : v);

/** A percent cell: a bare number (or numeric string) gets "%", anything else
 *  ("~14–17%", "[Needs founder verification]", "CCD") is shown as written. */
function pctText(v) {
  if (typeof v === "number") return Number.isFinite(v) ? `${v}%` : null;
  if (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return `${v.trim()}%`;
  return v;
}
/** The leading number of a percent cell, for bar widths; null if none. */
function pctNum(v) {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? v : null;
  const m = /^\s*~?\s*(\d+(?:\.\d+)?)/.exec(typeof v === "string" ? v : "");
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
}
const posNum = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
const flat = (v) => (Array.isArray(v) ? v.flat(Infinity).join(" ") : String(v ?? ""));

const blank = (v) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

/** Long text: a string is a paragraph (bare text when className is null); a
 *  list is bullets, where an item may itself be [lead, ...sub-points]. */
function Points({ value, className = "m3-p", variant }) {
  if (blank(value)) return null;
  if (!Array.isArray(value)) return className ? <p className={className}><T>{value}</T></p> : <T>{value}</T>;
  return (
    <ul className={variant ? `m3-pts ${variant}` : "m3-pts"}>
      {value.filter((v) => !blank(v)).map((it, i) => (Array.isArray(it) ? (
        <li key={i}>
          <span className="lead"><T>{it[0]}</T></span>
          {it.length > 1 && (
            <ul className="m3-pts sub">{it.slice(1).map((x, j) => <li key={j}><T>{x}</T></li>)}</ul>
          )}
        </li>
      ) : <li key={i}><T>{it}</T></li>))}
    </ul>
  );
}

/** One labelled line inside a card. */
const Row = ({ k, v }) => (blank(v) ? null : (
  <div className="m3-card-row">
    <span className="k">{k}</span>
    <div className="v"><Points value={v} className={null} /></div>
  </div>
));

function Table({ head, rows, numeric = [] }) {
  return (
    <div className="m3-tblwrap">
      <table className="m3-tbl">
        <thead>
          <tr>{head.map((h, i) => <th key={i} className={numeric.includes(i) ? "n" : undefined}><T>{h}</T></th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {head.map((_, j) => (
                <td key={j} className={j === 0 ? "b" : numeric.includes(j) ? "n" : undefined}>
                  {blank(r[j]) ? <span className="s">—</span> : <Points value={r[j]} className={null} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Def({ rows }) {
  return (
    <dl className="m3-def">
      {arr(rows).map((r, i) => (
        <div key={i}><dt><T>{arr(r)[0]}</T></dt><dd><Points value={arr(r)[1]} className={null} /></dd></div>
      ))}
    </dl>
  );
}

const Short = ({ label, children }) => {
  if (blank(children)) return null;
  if (!Array.isArray(children)) return <p className="m3-short"><b>{label}</b> <T>{children}</T></p>;
  return <div className="m3-short"><b>{label}</b><Points value={children} /></div>;
};
const Note = ({ children }) => {
  if (blank(children)) return null;
  if (!Array.isArray(children)) return <p className="m3-note"><T>{children}</T></p>;
  return <div className="m3-note"><Points value={children} /></div>;
};
/** A labelled paragraph (string) or labelled bullets (list). */
const Labeled = ({ label, children }) => {
  if (blank(children)) return null;
  if (!Array.isArray(children)) return <p className="m3-p"><b>{label}</b> <T>{children}</T></p>;
  return <div className="m3-block"><b className="m3-lbl">{label}</b><Points value={children} /></div>;
};
const Total = ({ label, children }) => (
  <div className="m3-total">
    <span className="k">{label}</span>
    <div className={`n${flat(children).length > 48 ? " long" : ""}`}><Points value={children} className={null} /></div>
  </div>
);

/** Rows [category, key items, percent, amount] as a split bar + legend. */
function FundsSplit({ rows, label }) {
  return (
    <>
      <div className="m3-stack" role="img" aria-label={label}>
        {rows.map((r, i) => (pctNum(r[2]) == null ? null : (
          <i key={i} title={flat(r[0])}
            style={{ width: `${pctNum(r[2])}%`, background: `rgba(50,19,183,${SHADES[i % 5]})` }} />
        )))}
      </div>
      <div className="m3-legend">
        {rows.map((r, i) => (
          <div key={i}>
            <span className="sw" style={{ background: `rgba(50,19,183,${SHADES[i % 5]})` }} />
            <span className="c"><T>{r[0]}</T>{!blank(r[1]) && <span className="sm"><T>{r[1]}</T></span>}</span>
            <span className="p">{blank(r[2]) ? "—" : <T>{pctText(r[2])}</T>}</span>
            <span className="a"><T>{r[3]}</T></span>
          </div>
        ))}
      </div>
    </>
  );
}

const BODY = {
  what: (m, s) => (
    <>
      <Points value={arr(s.paragraphs)} />
      {Array.isArray(s.analogy) ? (
        <div className="m3-block"><b className="m3-lbl">Think of it like this:</b><Points value={s.analogy} /></div>
      ) : s.analogy && <p className="m3-p"><b>Think of it like this:</b> <T>{s.analogy}</T></p>}
      <Short label="In short:">{s.in_short || m.in_short}</Short>
    </>
  ),
  why: (m, s) => <Def rows={s.rows} />,
  product: (m, s) => {
    const head = arr(s.columns).length ? s.columns : ["Offer", "What the buyer gets", "Indicative price"];
    return (
      <>
        <div className="m3-cards">
          {arr(s.offers).map(arr).map((o, i) => (
            <article className="m3-card" key={i}>
              <h5 className="m3-card-h"><T>{o[0]}</T></h5>
              <Row k={<T>{head[1]}</T>} v={o[1]} />
              <Row k={<T>{head[2]}</T>} v={o[2]} />
            </article>
          ))}
        </div>
        <Note>{s.note}</Note>
      </>
    );
  },
  tech: (m, s) => <Def rows={s.rows} />,
  competitors: (m, s) => {
    const advLabel = !m.name || isTagged(m.name) ? "Advantage" : `${m.name} advantage`;
    return (
    <>
      {arr(s.groups).map(obj).map((g, gi) => (
        <div className="m3-group" key={gi}>
          <span className="m3-subh"><T>{g.segment}</T></span>
          <div className="m3-cards">
            {arr(g.rows).map(arr).map((r, i) => (
              <article className="m3-card" key={i}>
                <h5 className="m3-card-h"><T>{r[0]}</T></h5>
                <Row k="What they do" v={r[1]} />
                <Row k="Key limitation" v={r[2]} />
                <Row k={advLabel} v={r[3]} />
                <Row k="Stage" v={r[4]} />
              </article>
            ))}
          </div>
        </div>
      ))}
      <Note>{s.note}</Note>
    </>
    );
  },
  market: (m, s) => {
    const rows = arr(s.rows).map(obj);
    // A bar only where both slice numbers are real (0 means "not estimated").
    const hasBar = (r) => posNum(r.slice_low_cr) && posNum(r.slice_high_cr);
    const max = Math.max(0, ...rows.filter(hasBar).map((r) => Math.max(r.slice_low_cr, r.slice_high_cr)));
    const pct = (v) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
    const stat = (label, v) => (
      <div className="m3-stat">
        <span className="k">{label}</span>
        <div className={`m3-stat-v${flat(v).length > 48 ? " long" : ""}`}>
          {blank(v) ? <span className="s">—</span> : <Points value={v} className={null} />}
        </div>
      </div>
    );
    return (
      <>
        <div className="m3-segs">
          {rows.map((r, i) => (
            <article className="m3-card m3-seg" key={i}>
              <h5 className="m3-card-h"><T>{r.segment}</T></h5>
              <div className="m3-seg-stats">
                {stat("Global market", r.global_size)}
                {stat("Realistic slice", r.slice_label)}
              </div>
              {hasBar(r) && (
                <div className="m3-seg-bar" aria-hidden="true">
                  <span className="hi" style={{ width: pct(r.slice_high_cr) }} />
                  <span className="lo" style={{ width: pct(r.slice_low_cr) }} />
                </div>
              )}
              <Row k="Rationale" v={r.rationale} />
              {!blank(r.source) && <span className="m3-seg-src">Source · <T>{scrub(r.source)}</T></span>}
            </article>
          ))}
        </div>
        {rows.some(hasBar) && (
          <div className="m3-key">
            <span><i />Conservative estimate</span>
            <span><i className="pale" />Up to the upper estimate</span>
          </div>
        )}
        {!blank(s.total) && (
          <div className="m3-total">
            <span className="k">Realistic opportunity, per year</span>
            <div className={`n${flat(s.total).length > 48 ? " long" : ""}`}><Points value={s.total} className={null} /></div>
          </div>
        )}
        <Short label="Start here:">{s.beachhead}</Short>
        <Note>{s.tam_note}</Note>
      </>
    );
  },
  team: (m, s) => (
    <>
      {arr(s.members).length > 0 && (
        <Table head={["Name", "Role", "Background"]}
          rows={arr(s.members).map((p) => [obj(p).name, obj(p).role, obj(p).background])} />
      )}
      {arr(s.holders).length > 0 && (
        <div className="m3-tblwrap">
          <table className="m3-tbl">
            <thead><tr><th>Holder</th><th>Type</th><th className="n">Equity</th></tr></thead>
            <tbody>
              {arr(s.holders).map((h, i) => (
                <tr key={i}>
                  <td className={arr(h)[3] === true ? "b" : undefined}><T>{arr(h)[0]}</T></td>
                  <td className="s"><T>{arr(h)[1]}</T></td>
                  <td className="n">{blank(arr(h)[2]) ? "—" : <T>{pctText(arr(h)[2])}</T>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Note>{s.notes}</Note>
      {arr(s.confirm).length > 0 && (
        <>
          <span className="m3-subh">To check with the founders</span>
          <ul className="m3-confirm">
            {arr(s.confirm).map((c, i) => <li key={i}><Pending /><span><T>{c}</T></span></li>)}
          </ul>
        </>
      )}
    </>
  ),
  milestones: (m, s) => (
    <>
      <Table head={["When", "Milestone", "Target"]} rows={arr(s.rows).map(arr)} numeric={[2]} />
      <Short label="Asks ARTPARK for:">{s.infra}</Short>
      <Note>{s.note}</Note>
    </>
  ),
  funds: (m, s) => (
    <>
      <FundsSplit rows={arr(s.rows).map(arr)} label="Use of funds split" />
      <Total label="Total">{s.total}</Total>
      <Note>{s.note}</Note>
    </>
  ),
  risks: (m, s) => (
    <div className="m3-cards one">
      {arr(s.rows).map((r, i) => {
        const o = Array.isArray(r) ? { risk: r[0], handled: r[1] } : obj(r);
        return (
          <article className="m3-card" key={i}>
            {o.title && <h5 className="m3-card-h"><T>{o.title}</T></h5>}
            <Row k="Risk" v={o.risk} />
            <Row k="How it is handled" v={o.handled} />
          </article>
        );
      })}
    </div>
  ),
  rdi_ask: (m, s) => (
    <>
      {arr(s.rows).length > 0 && (
        <Table head={["Part of the round", "Amount", "Note"]} rows={arr(s.rows).map(arr)} numeric={[1]} />
      )}
      {!blank(s.total) && <Total label="Total round">{s.total}</Total>}
      <Short label="Uncovered:">{s.uncovered}</Short>
      <Note>{s.note}</Note>
    </>
  ),
  rdi_project: (m, s) => (
    <>
      <Short label="Amount asked:">{s.amount_asked}</Short>
      <Labeled label="Where the project stands:">{s.findings}</Labeled>
      <Labeled label="What the project targets:">{s.target}</Labeled>
      <Note>{s.note}</Note>
    </>
  ),
  rdi_funds: (m, s) => {
    const rows = arr(s.rows).map(arr);
    return (
      <>
        {rows.length > 0
          ? <FundsSplit rows={rows} label="RDI use of funds split" />
          : blank(s.note) && <p className="m3-p">The RDI project document gives no split of the funds.</p>}
        {!blank(s.total) && <Total label="Total">{s.total}</Total>}
        <Note>{s.note}</Note>
      </>
    );
  },
  rdi_questions: (m, s) => (arr(s.questions).length === 0
    ? <p className="m3-p">No RDI questions were generated.</p>
    : <ol className="mc-qs">{arr(s.questions).map((q, i) => <li key={i}><T>{q}</T></li>)}</ol>),
  questions: (m) => (arr(m.questions).length === 0
    ? <p className="m3-p">No founder questions were generated.</p>
    : (
      <>
        <p className="m3-p">Every open point in this memo, written as a question to send to the founders or ask in the interview.</p>
        <ol className="mc-qs">{arr(m.questions).map((q, i) => <li key={i}><T>{q}</T></li>)}</ol>
      </>
    )),
};

/** The numbered sections of this memo: the ten, then the RDI ones it carries. */
function orderOf(memo) {
  const secs = obj(memo?.sections);
  return [...ORDER, ...RDI_ORDER.filter((k) => secs[k] && typeof secs[k] === "object" && !Array.isArray(secs[k]))];
}

function sectionLabel(k, order) {
  return k === "questions" ? `Next step · ${TITLES.questions}` : `${pad(order.indexOf(k) + 1)} of ${order.length} · ${TITLES[k]}`;
}

function SectionContent({ memo, k, order }) {
  const say = k === "questions" ? "What to ask before deciding." : obj(memo.takeaways)[k];
  const src = k === "questions" ? null : obj(memo.sources)[k];
  return (
    <>
      <span className="m3-eyebrow">{sectionLabel(k, order)}</span>
      {say && <h4 className="mc-say"><T>{say}</T></h4>}
      {!blank(src) && <span className="m3-src">Sources · <T>{scrub(Array.isArray(src) ? src.join(" · ") : src)}</T></span>}
      {BODY[k](memo, obj(obj(memo.sections)[k]))}
    </>
  );
}

function Snapshot({ memo }) {
  const s = obj(memo.snapshot);
  const v = (key) => obj(s[key]).value;
  const n = (key) => obj(s[key]).note;
  const cells = [
    ["Ask", <dd className="ask" key="v"><T>{v("ask")}</T></dd>,
      <dd className="note" key="n">
        {n("ask") && <T>{n("ask")}</T>}
        {n("ask") && v("instrument") != null && " · "}
        {v("instrument") != null && <>instrument <T>{v("instrument")}</T></>}
      </dd>],
    ["Sector", <dd key="v"><T>{v("sector")}</T></dd>, <dd className="note" key="n"><T>{n("sector")}</T></dd>],
    ["Stage", <dd key="v"><T>{v("stage")}</T></dd>, <dd className="note" key="n"><T>{n("stage")}</T></dd>],
    ["Location", <dd key="v"><T>{v("location")}</T></dd>, <dd className="note" key="n"><T>{n("location")}</T></dd>],
    ["Team", <dd key="v"><T>{v("team")}</T></dd>, <dd className="note" key="n"><T>{n("team")}</T></dd>],
  ];
  return (
    <dl className="m3-snap" data-testid="vipnav-snapshot">
      {cells.map(([label, value, note]) => (
        <div key={label}><dt>{label}</dt>{value}{note}</div>
      ))}
    </dl>
  );
}

export default function VipNavigatorMemo({ memo, appId, onDownload }) {
  const [cur, setCur] = useState("what");
  const [read, setRead] = useState(() => {
    const r = loadRead(appId);
    if (!r.what) { r.what = 1; saveRead(appId, r); }
    return r;
  });
  const [printing, setPrinting] = useState(false);

  const go = useCallback((k) => {
    setCur(k);
    if (k !== "questions") {
      setRead((prev) => {
        if (prev[k]) return prev;
        const next = { ...prev, [k]: 1 };
        saveRead(appId, next);
        return next;
      });
    }
  }, [appId]);

  useEffect(() => {
    const on = () => flushSync(() => setPrinting(true));
    const off = () => setPrinting(false);
    window.addEventListener("beforeprint", on);
    window.addEventListener("afterprint", off);
    return () => {
      window.removeEventListener("beforeprint", on);
      window.removeEventListener("afterprint", off);
    };
  }, []);

  if (!memo) return null;
  const name = memo.name || "This company";
  const files = new Set(arr(memo.source_files).map(String)).size;
  const order = orderOf(memo);
  const sequence = [...order, "questions"];
  const done = order.filter((k) => read[k]).length;
  const i = sequence.indexOf(cur);
  const prev = i > 0 ? sequence[i - 1] : null;
  const next = i < sequence.length - 1 ? sequence[i + 1] : null;

  const onKeyDown = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || "")) return;
    e.preventDefault();
    e.stopPropagation();
    const j = e.key === "ArrowRight" ? Math.min(sequence.length - 1, i + 1) : Math.max(0, i - 1);
    if (j !== i) go(sequence[j]);
  };

  return (
    <div className="vipnav m3 mc" tabIndex={-1} onKeyDown={onKeyDown}>
      <span className="m3-eyebrow rule">VIP memo · <T>{name}</T></span>
      {memo.headline && <h3 className="m3-headline"><T>{memo.headline}</T></h3>}
      <Points value={memo.plain} className="m3-plain" variant="lg" />
      <div className="m3-headrow">
        <p className="m3-meta" data-testid="vipnav-meta">
          Prepared by {memo.prepared_by || "the ARTPARK venture team"} from the <b>application</b>,{" "}
          <b>{files} uploaded file{files === 1 ? "" : "s"}</b> and <b>independent research</b>
          {memo.generated_at ? ` · ${formatDate(memo.generated_at)}` : ""}.
        </p>
        {onDownload && (
          <div className="m3-actions">
            <button type="button" className="m3-btn" onClick={() => onDownload("pdf")}>Download PDF</button>
            <button type="button" className="m3-btn" onClick={() => onDownload("docx")}>Download DOCX</button>
          </div>
        )}
      </div>
      <div className="m3-verify-note" role="note" data-testid="vipnav-verify-note">
        <Pending />
        <span>
          <b>Claimed by the founders, not yet verified.</b> They may have overstated it, so confirm it with them before relying on it.
        </span>
      </div>
      <Snapshot memo={memo} />

      {printing ? (
        <div className="vipnav-print" data-testid="vipnav-print">
          {sequence.map((k) => (
            <section className="mc-panel vipnav-print-section" key={k}>
              <SectionContent memo={memo} k={k} order={order} />
            </section>
          ))}
        </div>
      ) : (
        <div className="mc-pane">
          <nav className="mc-nav" aria-label="Memo sections">
            <div className="mc-progress">
              <span>{done} of {order.length} sections read</span>
              <span className="bar"><i style={{ width: `${(done / order.length) * 100}%` }} /></span>
            </div>
            {sequence.map((k) => (
              <button type="button" key={k} className="mc-navbtn"
                aria-current={k === cur ? "true" : undefined} onClick={() => go(k)}>
                <span className="n">{k === "questions" ? "" : pad(order.indexOf(k) + 1)}</span>
                <span>{TITLES[k]}</span>
                {read[k] && <span className="meta" aria-label="read">✓</span>}
              </button>
            ))}
          </nav>
          <div className="mc-panel" data-testid="vipnav-panel">
            <SectionContent memo={memo} k={sequence.includes(cur) ? cur : "what"} order={order} />
            <div className="mc-foot">
              {prev ? (
                <button type="button" className="m3-btn" onClick={() => go(prev)}>← {TITLES[prev]}</button>
              ) : <span />}
              {next && (
                <button type="button" className="m3-btn primary" onClick={() => go(next)}>
                  {TITLES[next]} <span className="arrow">→</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
