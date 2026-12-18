import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

let currentUser = null;
vi.mock("../../hooks/useAuth.jsx", () => ({ useAuth: () => ({ user: currentUser }) }));

let hiringPersona = null;
const hiringHandoffForSession = vi.fn();
const openHiringPortal = vi.fn();
vi.mock("../../lib/hiringPortal.js", () => ({
  hiringAccess: () => Promise.resolve(hiringPersona),
  hiringHandoffForSession: () => hiringHandoffForSession(),
  openHiringPortal: (code) => openHiringPortal(code),
}));

import PortalSwitcher from "../PortalSwitcher.jsx";

const renderSwitcher = (current) =>
  render(
    <MemoryRouter>
      <PortalSwitcher current={current} />
    </MemoryRouter>,
  );

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

describe("PortalSwitcher — Jury Portal closed for this round", () => {
  it("never lists the Jury entry, even for a jury-role account", () => {
    currentUser = { roles: ["admin", "reviewer", "jury"] };
    renderSwitcher("admin");
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    expect(screen.getByText("Admin")).toBeTruthy();
    expect(screen.getByText("Reviewer")).toBeTruthy();
    expect(screen.queryByText("Jury Member")).toBeNull();
  });

  it("hides entirely when jury is the only other portal", () => {
    hiringPersona = null;
    currentUser = { roles: ["admin", "jury"] };
    const { container } = renderSwitcher("admin");
    expect(container.innerHTML).toBe("");
  });
});

describe("PortalSwitcher — hiring portal", () => {
  it("lists Hiring Manager only for accounts with hiring access, and hands off on click", async () => {
    hiringPersona = "hiring_manager";
    hiringHandoffForSession.mockResolvedValue("code-1");
    currentUser = { id: "u-nirav", roles: ["leadership", "reviewer", "admin"] };
    renderSwitcher("leadership");
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    fireEvent.click(await screen.findByText("Hiring Manager"));
    await waitFor(() => expect(openHiringPortal).toHaveBeenCalledWith("code-1"));
  });

  it("no hiring access → no Hiring Manager entry", async () => {
    hiringPersona = null;
    currentUser = { id: "u-rev", roles: ["leadership", "reviewer"] };
    renderSwitcher("leadership");
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    await waitFor(() => expect(screen.getByText("Reviewer")).toBeTruthy());
    expect(screen.queryByText("Hiring Manager")).toBeNull();
  });

  it("a failed hand-off still opens the hiring portal (its own sign-in)", async () => {
    hiringPersona = "hiring_manager";
    hiringHandoffForSession.mockResolvedValue(null);
    openHiringPortal.mockClear();
    currentUser = { id: "u-fail", roles: ["leadership", "admin"] };
    renderSwitcher("admin");
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    fireEvent.click(await screen.findByText("Hiring Manager"));
    await waitFor(() => expect(openHiringPortal).toHaveBeenCalledWith(null));
  });

  it("asks again on open when the first probe had no answer", async () => {
    hiringPersona = null;
    currentUser = { id: "u-late", roles: ["leadership", "reviewer"] };
    renderSwitcher("reviewer");
    const toggle = screen.getByRole("button", { name: /switch role/i });
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.getByText("Leadership")).toBeTruthy());
    expect(screen.queryByText("Hiring Manager")).toBeNull();
    fireEvent.click(toggle); // close
    hiringPersona = "hiring_manager";
    fireEvent.click(toggle); // reopen → asks again
    expect(await screen.findByText("Hiring Manager")).toBeTruthy();
  });

  it("a single apply role plus hiring access still shows the switcher", async () => {
    hiringPersona = "hiring_manager";
    currentUser = { id: "u-solo", roles: ["reviewer"] };
    renderSwitcher("reviewer");
    fireEvent.click(await screen.findByRole("button", { name: /switch role/i }));
    expect(await screen.findByText("Hiring Manager")).toBeTruthy();
  });
});

describe("PortalSwitcher — Tender Admin", () => {
  it("lists Tender Admin for a tender_admin account and opens /tender-admin", async () => {
    hiringPersona = null;
    currentUser = { id: "u-nirav", roles: ["leadership", "reviewer", "admin", "tender_admin"] };
    render(
      <MemoryRouter initialEntries={["/leadership"]}>
        <PortalSwitcher current="leadership" />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    fireEvent.click(await screen.findByText("Tender Admin"));
    expect(screen.getByTestId("where").textContent).toBe("/tender-admin");
  });

  it("a tender admin with one other portal can switch from the tender-admin header", () => {
    hiringPersona = null;
    currentUser = { id: "u-ta", roles: ["reviewer", "tender_admin"] };
    renderSwitcher("tender_admin");
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    expect(screen.getByText("Reviewer")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /tender admin/i }).textContent).toContain("✓");
  });

  it("no Tender Admin entry without the role", () => {
    hiringPersona = null;
    currentUser = { id: "u-lead", roles: ["leadership", "reviewer", "admin"] };
    renderSwitcher("leadership");
    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));
    expect(screen.getByText("Admin")).toBeTruthy();
    expect(screen.queryByText("Tender Admin")).toBeNull();
  });
});
