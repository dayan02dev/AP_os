import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ApplicationTab from "../ApplicationTab.jsx";
import { SIP_SCHEMA, TIR_SCHEMA, withRdi } from "../../applicationSchemas.js";
import { formatInr, formatInrShort } from "../answers/RdiAnswers.jsx";

const RDI_BLOCK = {
  apply: "Yes",
  extraction: {
    amount_asked_inr: 100000000,
    status_findings: "Lab tests met the main target.",
    funds_usage: [{ category: "Product development", pct: 45 }, { category: "Team", pct: 55 }],
    confidence: 0.8, source: "AI extraction", error: null,
  },
  flags: [{ code: "investors_exceed_room", message: "Named investors exceed the room left in the round." }],
  committed_total: 5000000,
  uncovered_inr: 45000000,
};

const RDI_APP = {
  basic_full_name: "A Founder",
  rdi_apply: "Yes",
  rdi_private_capital: "Yes",
  rdi_investors: [
    { name: "Seed Fund", amount_inr: 5000000, mode: "CCPS" },
  ],
  rdi_total_raise: 150000000,
  rdi_valuation: 400000000,
  rdi_project_file: { path: "u/rdi/x.pdf", name: "project.pdf", size: 2048 },
};

const sectionTitles = () =>
  Array.from(document.querySelectorAll(".sec-block-title")).map((h) => h.textContent);

describe("RDI Scheme section", () => {
  it("renders the RDI answers and the AI reading for an RDI application", () => {
    render(<ApplicationTab schema={SIP_SCHEMA} application={withRdi(RDI_APP, RDI_BLOCK)} applicationId="a1" signedUrl={() => {}} />);
    const titles = sectionTitles();
    expect(titles).toContain("05RDI Scheme");
    // Sections after it renumber, the total includes it.
    expect(titles).toContain("06Evidence");
    expect(titles).toContain("07Declaration");

    const section = screen.getByText("RDI Scheme").closest("section");
    const s = within(section);
    expect(s.getByText("Seed Fund")).toBeTruthy();
    expect(s.getByText("CCPS")).toBeTruthy();
    expect(s.getAllByText("₹50,00,000").length).toBeGreaterThan(0);
    expect(s.getByText("₹15,00,00,000 · ₹15 Cr")).toBeTruthy();
    expect(s.getByText("project.pdf")).toBeTruthy();
    expect(s.getByText("₹10,00,00,000")).toBeTruthy();
    expect(s.getByText("Product development 45% · Team 55%")).toBeTruthy();
    expect(s.getByText("₹4,50,00,000 has no named investor yet")).toBeTruthy();
    expect(s.getByText("Named investors exceed the room left in the round.")).toBeTruthy();
    expect(s.getByText("Read by AI from the project document — confirm with the founder")).toBeTruthy();
  });

  it("says when the document has not been read yet", () => {
    render(<ApplicationTab schema={SIP_SCHEMA} application={RDI_APP} applicationId="a1" signedUrl={() => {}} />);
    expect(screen.getByText(/Not read yet/)).toBeTruthy();
  });

  it("shows the extraction error instead of fields", () => {
    const rdi = { ...RDI_BLOCK, extraction: { error: "password-protected" } };
    render(<ApplicationTab schema={SIP_SCHEMA} application={withRdi(RDI_APP, rdi)} applicationId="a1" signedUrl={() => {}} />);
    expect(screen.getByText(/Couldn.t read the project document: password-protected/)).toBeTruthy();
  });

  it("renders nothing RDI for a non-RDI VIP application, numbering unchanged", () => {
    for (const app of [{ basic_full_name: "B" }, { basic_full_name: "B", rdi_apply: "No" }]) {
      const { unmount } = render(<ApplicationTab schema={SIP_SCHEMA} application={app} applicationId="a2" signedUrl={() => {}} />);
      const titles = sectionTitles();
      expect(titles.some((t) => t.includes("RDI"))).toBe(false);
      expect(titles).toEqual([
        "01Basic details", "02Problem & importance", "03Solution & traction",
        "04Execution plan", "05Evidence", "06Declaration",
      ]);
      expect(screen.queryByText(/Read by AI/)).toBeNull();
      unmount();
    }
  });

  it("TIR schema is unaffected", () => {
    render(<ApplicationTab schema={TIR_SCHEMA} application={{ rdi_apply: "Yes" }} applicationId="a3" signedUrl={() => {}} />);
    expect(sectionTitles().some((t) => t.includes("RDI"))).toBe(false);
  });
});

describe("INR formatting", () => {
  it("groups Indian style and shortens to Cr / L", () => {
    expect(formatInr(50000000)).toBe("₹5,00,00,000");
    expect(formatInr("50,00,000")).toBe("₹50,00,000");
    expect(formatInrShort(50000000)).toBe("₹5 Cr");
    expect(formatInrShort(2500000)).toBe("₹25 L");
    expect(formatInr(null)).toBe("");
  });
});
