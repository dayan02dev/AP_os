// Shell for the Tender Admin (/tender-admin) and vendor (/vendor) portals:
// the IISc + ARTPARK logo, a portal pill, the user chip, SWITCH ROLE and
// sign out, over a centred page column.

import { Link, useNavigate } from "react-router-dom";
import PortalSwitcher from "../../components/PortalSwitcher.jsx";
import { useAuth } from "../../hooks/useAuth.jsx";
import "../../styles/tenders.css";

const PORTALS = {
  tender_admin: { label: "Tender Admin", home: "/tender-admin" },
  vendor: { label: "Vendor", home: "/vendor" },
};

function initialsOf(user) {
  const parts = String(user?.full_name || user?.email || "")
    .split(/[\s@._-]+/)
    .filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "·";
}

export default function TenderShell({ portal, crumb, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { label, home } = PORTALS[portal];

  const signOut = async () => {
    await logout();
    navigate("/apply/signin");
  };

  return (
    <div className="tp-root">
      <header className="tp-top">
        <Link to={home} className="tp-brand" aria-label={`${label} home`}>
          <img src="/assets/artpark-iisc-logo.webp" alt="ARTPARK · AI & Robotics Technology Park at IISc" />
        </Link>
        <span className="tp-pill">
          <i aria-hidden="true" />
          {label}
          {crumb ? ` · ${crumb}` : ""}
        </span>
        <div className="tp-top-right">
          <span className="tp-user" title={user?.email || ""}>
            <span className="tp-avatar" aria-hidden="true">
              {initialsOf(user)}
            </span>
            <span className="tp-user-email">{user?.email}</span>
          </span>
          <PortalSwitcher current={portal} />
          <button type="button" className="tp-signout" onClick={signOut}>
            Sign out <span aria-hidden="true">↗</span>
          </button>
        </div>
      </header>
      <main className="tp-main">{children}</main>
    </div>
  );
}
