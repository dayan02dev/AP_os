// The www.artpark.in header and footer, for the pages of this app that sit
// inside the website (sign-in, sign-up). Markup and styles follow the website
// design system (styles/site-design.css, scoped to .apx). Website links are
// absolute because this app is served from apply.artpark.in.

import { useEffect, useState } from "react";
import "../../styles/site-design.css";

const SITE = "https://www.artpark.in";
const LOGO = "/site/artpark-iisc-logo.webp";
const LOGO_ALT = "Indian Institute of Science and ARTPARK, AI & Robotics Technology Park @ IISc";

const MENUS = {
  about: {
    label: "About",
    width: { minWidth: 280 },
    items: [
      ["/about/introduction", "Introduction", "Overview of ARTPARK"],
      ["/about/approach", "Approach", "How we choose and run the work"],
      ["/about/focus-areas", "Focus Areas", "Domains and capabilities we back"],
      ["/about/team", "Our Team", "People behind the ARTPARK engine"],
      ["/about/facilities", "Facilities & Offerings", "Labs, infrastructure and programs"],
    ],
  },
  programs: {
    label: "Programs",
    items: [
      ["/about/programs/artlabs", "ArtLabs", "Early-stage research addressing real-world needs"],
      ["/about/programs/tir", "Technology Innovator in Residence", "Innovators working on unique technology or market needs"],
      ["/about/programs/vip", "Venture Incubation Programme", "Investments for TRL 4+ startups"],
      ["/about/programs/rdi", "RDI Scheme", "Long-term patient capital for building"],
      ["/about/programs/social-impact", "Social Impact", "AI used for societal impact and growth"],
    ],
  },
  outreach: {
    label: "Outreach",
    width: { minWidth: 260 },
    items: [
      ["/events", "Events", "Summits, talks and challenges"],
      ["/news", "News", "ARTPARK in the press"],
    ],
  },
};

const isDesktop = () => !(window.matchMedia && window.matchMedia("(max-width: 960px)").matches);

const itemTitle = {
  display: "block",
  fontFamily: "var(--font-display)",
  fontWeight: 700,
  fontSize: 14,
  color: "var(--ink)",
};
const itemSub = { display: "block", fontSize: 12.5, lineHeight: 1.4, color: "var(--ink-dim)", marginTop: 2 };

function NavMenu({ id, menu, open, onEnter, onLeave, onToggle }) {
  const m = MENUS[id];
  const isPrograms = id === "programs";
  return (
    <div
      className="nav-menu"
      data-menu={id}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      style={{ position: "relative", display: "flex", alignItems: "center" }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="true"
        aria-controls={`menu-${id}`}
        className="nav-link"
        style={{
          background: "none",
          border: 0,
          padding: 0,
          margin: 0,
          font: "inherit",
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          fontSize: 14,
          letterSpacing: "0.04em",
          lineHeight: 1.2,
          cursor: "pointer",
          color: open ? "var(--artblue)" : "var(--ink)",
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
      >
        {m.label}{" "}
        <span data-marker="" style={{ color: "var(--artblue)", fontSize: 16, lineHeight: 1 }}>
          {open ? "\u2212" : "+"}
        </span>
      </button>
      {open && (
        <div
          id={`menu-${id}`}
          className="nav-dropdown"
          style={{ position: "absolute", top: "100%", left: -16, paddingTop: 14, zIndex: 70 }}
        >
          <div
            role="menu"
            className={isPrograms ? "prog-menu" : undefined}
            style={{
              background: "var(--paper)",
              border: "1px solid var(--line-strong)",
              borderRadius: 2,
              ...(isPrograms ? { width: "min(340px,calc(100vw - 32px))", padding: 6 } : m.width),
            }}
          >
            {isPrograms ? (
              <>
                <div className="prog-menu-cols" style={{ display: "grid", gridTemplateColumns: "1fr", gap: "4px 8px" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {m.items.map(([href, title, sub]) => (
                      <a
                        key={href}
                        role="menuitem"
                        href={SITE + href}
                        style={{
                          display: "block",
                          padding: "10px 14px",
                          borderRadius: 2,
                          textDecoration: "none",
                          background: "var(--paper)",
                          transition: "background 150ms ease",
                        }}
                      >
                        <span style={itemTitle}>{title}</span>
                        <span style={itemSub}>{sub}</span>
                      </a>
                    ))}
                  </div>
                </div>
                <a
                  role="menuitem"
                  href={`${SITE}/about/programs`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginTop: 6,
                    padding: "10px 14px",
                    borderTop: "1px solid var(--line)",
                    textDecoration: "none",
                    fontFamily: "var(--font-display)",
                    fontWeight: 700,
                    fontSize: 13.5,
                    color: "var(--ink)",
                    background: "var(--paper)",
                  }}
                >
                  All programs <span style={{ color: "var(--artblue)" }}>→</span>
                </a>
              </>
            ) : (
              m.items.map(([href, title, sub], i) => (
                <a
                  key={href}
                  role="menuitem"
                  href={SITE + href}
                  style={{
                    display: "block",
                    padding: "12px 16px",
                    borderBottom: i < m.items.length - 1 ? "1px solid var(--line)" : undefined,
                    textDecoration: "none",
                    background: "var(--paper)",
                    transition: "background 150ms ease",
                  }}
                >
                  <span style={itemTitle}>{title}</span>
                  <span style={itemSub}>{sub}</span>
                </a>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function SiteHeader() {
  const [menu, setMenu] = useState(null);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const onDocClick = (e) => {
      if (!(e.target.closest && e.target.closest(".nav-menu"))) setMenu(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMenu(null);
        setNavOpen(false);
      }
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const menuProps = (id) => ({
    id,
    open: menu === id,
    onEnter: () => isDesktop() && setMenu(id),
    onLeave: () => isDesktop() && setMenu(null),
    onToggle: () => setMenu((cur) => (isDesktop() || cur !== id ? id : null)),
  });
  const navLink = { lineHeight: 1.2, color: "var(--ink)" };

  return (
    <div className="site-header-host" style={{ position: "sticky", top: 0, zIndex: 50 }}>
      <header style={{ background: "var(--paper)", fontFamily: "var(--font-body)" }}>
        <div className="util-bar" style={{ background: "var(--artblack)", color: "#fff" }}>
          <div
            style={{
              maxWidth: 1180,
              margin: "0 auto",
              padding: "7px 24px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "flex-end",
              alignItems: "center",
              gap: "6px 20px",
              fontSize: 12.5,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 20px" }}>
              <a href={`${SITE}/careers`} style={{ color: "#fff", textDecoration: "none" }}>Careers</a>
              <a href={`${SITE}/tenders`} style={{ color: "#fff", textDecoration: "none" }}>Tenders</a>
              <span style={{ width: 1, height: 14, background: "rgba(255,255,255,0.3)" }} />
              <a href="/apply/signin" style={{ color: "#fff", textDecoration: "none", fontWeight: 600 }}>Sign in</a>
              <a
                href="/apply/signup"
                style={{
                  background: "var(--artlight)",
                  color: "var(--artblue)",
                  padding: "4px 14px",
                  borderRadius: 999,
                  textDecoration: "none",
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                }}
              >
                Sign up
              </a>
            </div>
          </div>
        </div>
        <div style={{ borderBottom: "1px solid var(--line)" }}>
          <div
            className="site-header-row"
            style={{
              maxWidth: 1180,
              margin: "0 auto",
              padding: "14px 24px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "14px 20px",
            }}
          >
            <a href={`${SITE}/`} className="site-logo" style={{ display: "flex", alignItems: "center", textDecoration: "none" }}>
              <img src={LOGO} alt={LOGO_ALT} width="205" height="41" style={{ width: 205, height: "auto", display: "block" }} />
            </a>
            <button
              type="button"
              className="nav-toggle"
              onClick={() => setNavOpen((o) => !o)}
              aria-expanded={navOpen}
              aria-controls="site-nav"
              aria-label={navOpen ? "Close menu" : "Open menu"}
            >
              <span />
              <span />
              <span />
            </button>
            <nav
              id="site-nav"
              className={navOpen ? "site-nav is-open" : "site-nav"}
              style={{
                flex: "1 1 auto",
                display: "flex",
                flexWrap: "nowrap",
                gap: "clamp(12px,1.6vw,30px)",
                justifyContent: "center",
                alignItems: "center",
                whiteSpace: "nowrap",
              }}
            >
              <a className="nav-link" href={`${SITE}/`} style={navLink}>Home</a>
              <NavMenu {...menuProps("about")} />
              <NavMenu {...menuProps("programs")} />
              <a className="nav-link" href={`${SITE}/portfolio`} style={navLink}>Portfolio</a>
              <a className="nav-link" href={`${SITE}/partnerships`} style={navLink}>Partnerships</a>
              <NavMenu {...menuProps("outreach")} />
              <a className="nav-link" href={`${SITE}/contact`} style={navLink}>Contact</a>
              <div className="nav-extra">
                <div className="nav-extra-links">
                  <a href={`${SITE}/careers`}>Careers</a>
                  <a href={`${SITE}/tenders`}>Tenders</a>
                  <a href="/apply/signin">Sign in</a>
                  <a className="is-pill" href="/apply/signup">Sign up</a>
                </div>
              </div>
            </nav>
          </div>
        </div>
      </header>
    </div>
  );
}

const SOCIAL = [
  [
    "https://www.linkedin.com/company/artpark-in/",
    "LinkedIn",
    "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  ],
  [
    "https://www.youtube.com/channel/UCW_92hCpIIoiYsR5NYebEag",
    "YouTube",
    "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  ],
  [
    "https://twitter.com/artparkindia",
    "X",
    "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
  ],
  [
    "https://www.instagram.com/artpark_india/",
    "Instagram",
    "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z",
  ],
];

const FOOTER_COLS = [
  ["HOME", [["/#stories", "Stories"], ["/#believe", "What we believe"], ["/#building", "What we’re building"], ["/#collaborate", "Work with us"]]],
  [
    "ABOUT",
    [
      ["/about/introduction", "Introduction"],
      ["/about/approach", "Approach"],
      ["/about/focus-areas", "Focus Areas"],
      ["/about/team", "Our Team"],
      ["/about/facilities", "Facilities & Offerings"],
    ],
  ],
];
const EXPLORE = [
  ["/about/programs", "Programs"],
  ["/portfolio", "Portfolio"],
  ["/partnerships", "Partnerships"],
  ["/events", "Events"],
  ["/news", "News"],
  ["/tenders", "Tenders"],
  ["/careers", "Careers"],
  ["/contact", "Contact"],
];
const colHead = {
  fontFamily: "var(--font-display)",
  fontWeight: 700,
  fontSize: 11.5,
  letterSpacing: "0.14em",
  color: "rgba(255,255,255,0.6)",
};
const footLink = { color: "#fff", textDecoration: "none", fontSize: 13.5, lineHeight: 1.4 };

export function SiteFooter() {
  return (
    <footer style={{ background: "var(--artblack)", color: "#fff", padding: "40px 0 22px", fontFamily: "var(--font-body)" }}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "0 24px" }}>
        <div
          className="footer-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(240px,1.4fr) minmax(130px,1fr) minmax(150px,1fr) minmax(220px,1.4fr)",
            gap: "28px 32px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <a href={`${SITE}/`} style={{ alignSelf: "flex-start", display: "block" }}>
              <img src={LOGO} alt={LOGO_ALT} width="218" height="44" className="footer-lockup" style={{ height: 44, width: "auto", display: "block" }} />
            </a>
            <p style={{ fontSize: 13, lineHeight: 1.55, color: "rgba(255,255,255,0.7)", maxWidth: 320 }}>
              ARTPARK (AI &amp; Robotics Technology Park) is a not-for-profit Section-8 company at the Indian Institute of
              Science, Bangalore, committed to building and deploying AI &amp; Robotics technologies for Society, Economy, and
              Sovereignty.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center" }}>
              {SOCIAL.map(([href, name, d]) => (
                <a
                  key={name}
                  href={href}
                  target="_blank"
                  rel="noopener"
                  aria-label={`ARTPARK on ${name}`}
                  title={name}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", opacity: 0.95, transition: "opacity 150ms ease" }}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                    <path d={d} />
                  </svg>
                </a>
              ))}
            </div>
          </div>
          {FOOTER_COLS.map(([head, links]) => (
            <div key={head} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ ...colHead, marginBottom: 2 }}>{head}</span>
              {links.map(([href, label]) => (
                <a key={href} href={SITE + href} style={footLink}>{label}</a>
              ))}
            </div>
          ))}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ ...colHead, marginBottom: 2 }}>EXPLORE</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: "6px 20px" }}>
              {EXPLORE.map(([href, label]) => (
                <a key={href} href={SITE + href} style={footLink}>{label}</a>
              ))}
            </div>
          </div>
        </div>
        <div
          style={{
            marginTop: 28,
            borderTop: "1px solid rgba(255,255,255,0.15)",
            paddingTop: 18,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "16px 32px",
          }}
        >
          <div className="footer-sponsors" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "12px 28px" }}>
            <span style={colHead}>SUPPORTED BY</span>
            <img src="/site/dst.png" alt="Department of Science and Technology, Government of India" style={{ height: 40, width: "auto", display: "block" }} />
            <img src="/site/mhi.png" alt="Ministry of Heavy Industries, Government of India" style={{ height: 40, width: "auto", display: "block" }} />
            <img src="/site/karnataka.png" alt="Government of Karnataka" style={{ height: 44, width: "auto", display: "block" }} />
          </div>
          <span style={{ fontSize: 12, color: "rgba(255,255,255,0.5)" }}>
            © {new Date().getFullYear()} ARTPARK, IISc Bengaluru ·{" "}
            <a href={`${SITE}/privacy-policy`} className="footer-legal">Privacy policy</a>
            <a href={`${SITE}/terms-of-use`} className="footer-legal">Terms of use</a>
          </span>
        </div>
      </div>
    </footer>
  );
}

/** A website-styled page: header, the page content, footer. */
export function SitePage({ children }) {
  return (
    <div className="apx" style={{ fontFamily: "var(--font-body)", color: "var(--ink)", background: "var(--paper)" }}>
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
