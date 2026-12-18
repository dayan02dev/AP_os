// PortalSwitcher — the constant "SWITCH ROLE" button + dropdown shared by the
// Leadership, Reviewer, Admin, Tender Admin and vendor portal topbars so the
// switcher looks and behaves identically everywhere (the leadership-page
// styling is the reference). Self-contained inline styles (no portal-scoped
// CSS) so it renders the same under .adm-portal / .rv-portal / .tp-root / the
// leadership shell.
//
// Lists every staff portal this account can reach; the current one is marked
// active. Renders nothing when the account can reach fewer than two portals.
// The hiring portal (hiring.artpark.in) is listed when the HR service says
// this account is hiring staff; choosing it hands the session over there.
//
// The menu renders into document.body with fixed positioning: inside a
// topbar's stacking context, fixed/sticky page bars with a higher z-index
// (e.g. the pinned "Back" bars) could sit over its lower items and eat clicks.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth.jsx";
import { JURY_PORTAL_ENABLED } from "../lib/landing.js";
import { hiringAccess, hiringHandoffForSession, openHiringPortal } from "../lib/hiringPortal.js";

const ALL_PORTALS = [
  { key: "leadership", label: "Leadership", to: "/leadership" },
  { key: "reviewer", label: "Reviewer", to: "/reviewer" },
  { key: "jury", label: "Jury Member", to: "/jury" },
  { key: "admin", label: "Admin", to: "/admin" },
  { key: "tender_admin", label: "Tender Admin", to: "/tender-admin" },
  { key: "founder", label: "Founder", to: "/founder" },
  { key: "vendor", label: "Vendor", to: "/vendor" },
];
// Jury entry hidden while the Jury Portal is closed for this round.
const PORTALS = ALL_PORTALS.filter((p) => p.key !== "jury" || JURY_PORTAL_ENABLED);

const HIRING_LABELS = { hiring_manager: "Hiring Manager", hr: "HR", finance: "Finance" };

export default function PortalSwitcher({ current }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const buttonRef = useRef(null);
  const [menuPos, setMenuPos] = useState(null); // { top, right } while open
  const [hiringPersona, setHiringPersona] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const open = menuPos !== null;

  const accountKey = user?.id || user?.email;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Asked on mount, and again on each open until answered: a probe that timed
  // out or raced a token refresh must not hide the entry for the whole visit.
  const askHiring = () =>
    hiringAccess(accountKey).then((persona) => {
      if (mounted.current) setHiringPersona(persona);
    });
  useEffect(() => {
    if (accountKey) askHiring();
  }, [accountKey]);

  // A fixed menu would drift from its button on scroll/resize; close it instead.
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setMenuPos(null);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const roles = user?.roles || [];
  // Portals this account can reach: any role it holds, plus the current portal.
  const options = PORTALS.filter((p) => p.key === current || roles.includes(p.key));
  if (hiringPersona) {
    options.push({ key: "hiring", label: HIRING_LABELS[hiringPersona] || "Hiring", external: true });
  }
  if (options.length < 2) return null; // nowhere to switch — hide entirely

  const toggle = () => {
    if (open) {
      setMenuPos(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    setMenuPos({ top: rect.bottom + 8, right: window.innerWidth - rect.right });
    if (!hiringPersona) askHiring();
  };

  const go = async (p) => {
    if (p.key === current) {
      setMenuPos(null);
      return;
    }
    if (!p.external) {
      setMenuPos(null);
      navigate(p.to);
      return;
    }
    if (leaving) return;
    // Stay open showing "Opening…" until the browser leaves. A failed
    // hand-off still opens the hiring portal, on its own sign-in.
    setLeaving(true);
    openHiringPortal(await hiringHandoffForSession());
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Switch role"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "8px 14px",
          border: "1px solid var(--line-strong, #c8c8d0)",
          borderRadius: 2,
          background: "var(--bg-paper, #fff)",
          color: "var(--ink, #242424)",
          fontFamily: "var(--font-sans)",
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          cursor: "pointer",
          whiteSpace: "nowrap",
          lineHeight: 1.2,
        }}
      >
        Switch role <span style={{ fontSize: 9, color: "var(--ink-dim, #8a8a92)" }}>▾</span>
      </button>
      {open && createPortal(
        <>
          <div
            onClick={() => setMenuPos(null)}
            style={{ position: "fixed", inset: 0, zIndex: 2147483646 }}
          />
          <div
            role="menu"
            style={{
              position: "fixed",
              top: menuPos.top,
              right: menuPos.right,
              minWidth: 220,
              fontFamily: "var(--font-sans, 'Open Sans', system-ui, sans-serif)",
              background: "var(--bg-paper, #fff)",
              border: "1px solid var(--line-strong, #c8c8d0)",
              borderRadius: 2,
              boxShadow: "0 10px 25px -5px rgba(0,0,0,0.15), 0 8px 10px -6px rgba(0,0,0,0.1)",
              padding: 6,
              zIndex: 2147483647,
            }}
          >
            <div
              style={{
                padding: "8px 12px",
                fontSize: 11,
                fontFamily: "var(--font-mono, inherit)",
                color: "var(--ink-dim, #8a8a92)",
                textTransform: "uppercase",
                letterSpacing: "0.1em",
                borderBottom: "1px solid var(--line, #e3e3e8)",
                marginBottom: 4,
              }}
            >
              Switch role
            </div>
            {options.map((p) => {
              const isCur = p.key === current;
              const opening = leaving && p.external;
              return (
                <button
                  key={p.key}
                  type="button"
                  role="menuitem"
                  onClick={() => go(p)}
                  aria-busy={opening || undefined}
                  style={{
                    fontFamily: "inherit",
                    width: "100%",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    padding: "9px 12px",
                    fontSize: 13,
                    fontWeight: isCur ? 600 : 500,
                    color: isCur ? "var(--artblue, #3213b7)" : "var(--ink-soft, #4a4a52)",
                    background: isCur ? "var(--bg-soft, #f6f6f8)" : "transparent",
                    border: "none",
                    borderRadius: 6,
                    cursor: isCur ? "default" : "pointer",
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: "50%",
                      flexShrink: 0,
                      background: isCur ? "var(--artblue, #3213b7)" : "var(--line-strong, #c8c8d0)",
                    }}
                  />
                  <span>{opening ? `Opening ${p.label}…` : p.label}</span>
                  {isCur && (
                    <span style={{ marginLeft: "auto", fontWeight: 700, color: "var(--artblue, #3213b7)" }}>
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
