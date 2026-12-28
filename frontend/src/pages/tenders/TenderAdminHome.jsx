// /tender-admin — overview counts and three tabs: Tenders, Vendor approvals
// and Bids (every vendor who bid, per open tender). ?tab= and ?status= keep
// the view deep-linkable.

import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAsync } from "../../hooks/useAsync.js";
import { tenderAdminApi } from "../../lib/tendersApi.js";
import {
  KIND_LABEL,
  TENDER_STATUS,
  VENDOR_STATUS,
  fmtDate,
  fmtDateTime,
} from "../../lib/tenderFormat.js";
import BidsTable from "./BidsTable.jsx";
import TenderShell from "./TenderShell.jsx";
import { ENTITY_TYPES } from "./vendorFields.js";
import { LoadError, Loading, PageHead, StatusChip, Toast } from "./ui.jsx";

const TABS = [
  ["tenders", "Tenders"],
  ["vendors", "Vendor approvals"],
  ["bids", "Bids"],
];
const ENTITY_LABEL = Object.fromEntries(ENTITY_TYPES);

function Filters({ options, value, onChange }) {
  return (
    <div className="tp-filters" role="group" aria-label="Filter by status">
      {options.map(([key, label]) => (
        <button
          key={key || "all"}
          type="button"
          className="tp-filter"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Overview({ onOpen }) {
  const res = useAsync(() => tenderAdminApi.overview(), []);
  if (res.loading && !res.data) return <Loading />;
  if (res.error) return <LoadError error={res.error} onRetry={res.reload} />;
  const { tenders = {}, vendors = {}, bids_total: bidsTotal = 0 } = res.data || {};
  const tiles = [
    ["Live tenders", tenders.published || 0, `${tenders.closed || 0} closed · ${tenders.awarded || 0} awarded`, "tenders", "published"],
    ["Drafts", tenders.draft || 0, `${tenders.cancelled || 0} cancelled`, "tenders", "draft"],
    ["Vendors to review", vendors.pending || 0, "awaiting approval", "vendors", "pending"],
    ["Approved vendors", vendors.approved || 0, `${vendors.rejected || 0} rejected · ${vendors.suspended || 0} suspended`, "vendors", "approved"],
    ["Bids received", bidsTotal, "on all tenders", "bids", ""],
  ];
  return (
    <div className="tp-stats">
      {tiles.map(([label, n, sub, tab, status]) => (
        <button key={label} type="button" className="tp-stat" onClick={() => onOpen(tab, status)}>
          <span className="tp-stat-n">{n}</span>
          <span className="tp-stat-label">{label}</span>
          <span className="tp-stat-sub">{sub}</span>
        </button>
      ))}
    </div>
  );
}

const TENDER_FILTERS = [["", "All"], ...Object.entries(TENDER_STATUS)];

function TendersTab({ status, setStatus }) {
  const res = useAsync(() => tenderAdminApi.tenders(status), [status]);
  const tenders = res.data?.tenders || [];
  return (
    <>
      <div className="tp-toolbar">
        <Filters options={TENDER_FILTERS} value={status} onChange={setStatus} />
        <Link className="tp-btn is-blue" to="/tender-admin/tenders/new">
          New tender <span aria-hidden="true">+</span>
        </Link>
      </div>
      {res.loading && !res.data ? (
        <Loading />
      ) : res.error ? (
        <LoadError error={res.error} onRetry={res.reload} />
      ) : !tenders.length ? (
        <p className="tp-empty">No tenders here yet.</p>
      ) : (
        <div className="tp-table-wrap">
          <table className="tp-table">
            <thead>
              <tr>
                <th>Tender</th>
                <th>Status</th>
                <th>Bids due</th>
                <th className="num">Bids</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {tenders.map((t) => (
                <tr key={t.id}>
                  <td data-label="Tender">
                    <Link to={`/tender-admin/tenders/${t.id}`}>{t.title}</Link>
                    <div className="tp-dim">
                      {[KIND_LABEL[t.kind] || t.kind, t.category, t.tender_no].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td data-label="Status">
                    <StatusChip status={t.status} />
                  </td>
                  <td data-label="Bids due">{t.bid_due_at ? fmtDateTime(t.bid_due_at) : "—"}</td>
                  <td data-label="Bids" className="num">
                    {t.bid_count ?? 0}
                  </td>
                  <td data-label="Updated">{fmtDate(t.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const VENDOR_FILTERS = [...Object.entries(VENDOR_STATUS), ["", "All"]];

function VendorsTab({ status, setStatus }) {
  const res = useAsync(() => tenderAdminApi.vendors(status), [status]);
  const vendors = res.data?.vendors || [];
  return (
    <>
      <div className="tp-toolbar">
        <Filters options={VENDOR_FILTERS} value={status} onChange={setStatus} />
      </div>
      {res.loading && !res.data ? (
        <Loading />
      ) : res.error ? (
        <LoadError error={res.error} onRetry={res.reload} />
      ) : !vendors.length ? (
        <p className="tp-empty">No vendors here.</p>
      ) : (
        <div className="tp-table-wrap">
          <table className="tp-table">
            <thead>
              <tr>
                <th>Vendor</th>
                <th>GSTIN / PAN</th>
                <th>Contact</th>
                <th>Categories</th>
                <th>Submitted</th>
                <th className="num">Bids</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td data-label="Vendor">
                    <Link to={`/tender-admin/vendors/${v.id}`}>{v.legal_name}</Link>
                    <div className="tp-dim">{ENTITY_LABEL[v.entity_type] || v.entity_type || "—"}</div>
                  </td>
                  <td data-label="GSTIN / PAN">
                    {v.gstin || "No GSTIN"}
                    <div className="tp-dim">PAN {v.pan}</div>
                  </td>
                  <td data-label="Contact">
                    {v.contact_name}
                    <div className="tp-dim">{v.contact_email}</div>
                  </td>
                  <td data-label="Categories">{(v.categories || []).join(", ") || "—"}</td>
                  <td data-label="Submitted">{fmtDate(v.submitted_at)}</td>
                  <td data-label="Bids" className="num">
                    {v.bid_count ?? 0}
                  </td>
                  <td data-label="Status">
                    <StatusChip status={v.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// Every vendor who bid, per open (published) tender.
function BidsTab() {
  const res = useAsync(async () => {
    const { tenders } = await tenderAdminApi.tenders("published");
    return Promise.all(
      (tenders || []).map(async (tender) => ({ tender, bids: (await tenderAdminApi.bids(tender.id)).bids || [] })),
    );
  }, []);
  if (res.loading && !res.data) return <Loading />;
  if (res.error) return <LoadError error={res.error} onRetry={res.reload} />;
  if (!res.data.length) return <p className="tp-empty">No tenders are open right now.</p>;
  return res.data.map(({ tender, bids }) => (
    <section key={tender.id} className="tp-subsection">
      <div className="tp-section-head">
        <h3 className="tp-h3">
          <Link to={`/tender-admin/tenders/${tender.id}`}>{tender.title}</Link>
        </h3>
        <span className="tp-dim">
          {bids.length} bid{bids.length === 1 ? "" : "s"}
          {tender.bid_due_at ? ` · due ${fmtDateTime(tender.bid_due_at)}` : ""}
        </span>
      </div>
      <BidsTable bids={bids} />
    </section>
  ));
}

export default function TenderAdminHome() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState(location.state?.flash || null);
  const tab = TABS.some(([key]) => key === params.get("tab")) ? params.get("tab") : "tenders";
  const status = params.get("status") ?? (tab === "vendors" ? "pending" : "");

  // A flash rides in on navigation state once; drop it so a reload doesn't repeat it.
  useEffect(() => {
    if (location.state?.flash) navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (nextTab, nextStatus) => {
    const next = { tab: nextTab };
    if (nextTab !== "bids") next.status = nextStatus;
    setParams(next);
  };

  return (
    <TenderShell portal="tender_admin" crumb="Overview">
      <PageHead
        left="ARTPARK / Tenders"
        right="Tender Admin"
        title={
          <>
            Tenders and <span className="tt">vendors</span>
          </>
        }
        lede="Issue tenders from their PDF, approve vendor registrations and see every bid as it arrives."
      />
      <Toast flash={flash} onClose={() => setFlash(null)} />
      <Overview onOpen={open} />

      <div className="tp-tabs" role="tablist" aria-label="Tender Admin sections">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`tp-tab${tab === key ? " is-active" : ""}`}
            onClick={() => open(key, key === "vendors" ? "pending" : "")}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tp-tabpanel" role="tabpanel">
        {tab === "tenders" && <TendersTab status={status} setStatus={(s) => open("tenders", s)} />}
        {tab === "vendors" && <VendorsTab status={status} setStatus={(s) => open("vendors", s)} />}
        {tab === "bids" && <BidsTab />}
      </div>
    </TenderShell>
  );
}
