import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("../../../hooks/useAuth.jsx", () => ({
  useAuth: () => ({ requestOtp: vi.fn(), verifyOtp: vi.fn(), setPassword: vi.fn(), signInWithPassword: vi.fn() }),
}));
vi.mock("../../apply/ApplyWizard.jsx", () => ({
  default: ({ track, embedded, onExit }) => (
    <div>
      <p>{`${track.toUpperCase()} WIZARD${embedded ? " (embedded)" : ""}`}</p>
      <button type="button" onClick={onExit}>
        Wizard back
      </button>
    </div>
  ),
}));

import SignUpPage from "../../SignUpPage.jsx";

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/apply/signup"
          element={
            <>
              <SignUpPage />
              <Search />
            </>
          }
        />
        <Route path="/apply-sip/signup" element={<SignUpPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("sign-up: Innovator and Startup fill their application on the page", () => {
  it("opens the TIR and VIP wizards under the sign-up heading, with the chip and Change", async () => {
    const user = userEvent.setup();
    renderAt("/apply/signup");
    await user.click(screen.getByRole("button", { name: /Innovator/ }));
    expect(screen.getByText("TIR WIZARD (embedded)")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Engage with ARTPARK.");
    expect(screen.getByText(/Technology Innovator in Residence ·/)).toBeInTheDocument();
    expect(screen.getByTestId("search")).toHaveTextContent("?as=innovator");

    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(screen.getByRole("button", { name: /^Startup/ }));
    expect(screen.getByText("SIP WIZARD (embedded)")).toBeInTheDocument();
    expect(screen.getByTestId("search")).toHaveTextContent("?as=startup");

    // Back on the wizard's first step returns to the tiles.
    await user.click(screen.getByRole("button", { name: "Wizard back" }));
    expect(screen.getByRole("button", { name: /Innovator/ })).toBeInTheDocument();
    expect(screen.getByTestId("search")).toBeEmptyDOMElement();
  });

  it("opens deep links straight in the wizard", () => {
    const { unmount } = renderAt("/apply/signup?as=startup");
    expect(screen.getByText("SIP WIZARD (embedded)")).toBeInTheDocument();
    unmount();
    const second = renderAt("/apply/signup?as=innovator");
    expect(screen.getByText("TIR WIZARD (embedded)")).toBeInTheDocument();
    second.unmount();
    renderAt("/apply-sip/signup");
    expect(screen.getByText("SIP WIZARD (embedded)")).toBeInTheDocument();
  });

  it("shows the design's decision-helper note and opens the suggested wizard", async () => {
    const user = userEvent.setup();
    renderAt("/apply/signup");
    expect(screen.getByText("Remember, multiple entries in different sections would account for automatic rejections.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Click here/ }));
    for (const group of screen.getAllByRole("group")) await user.click(group.querySelector("button"));
    await user.click(screen.getByRole("button", { name: /Sign up as Startup/ }));
    expect(screen.getByText("SIP WIZARD (embedded)")).toBeInTheDocument();
  });

  it("keeps the Careers sign-up on the page", async () => {
    const user = userEvent.setup();
    renderAt("/apply/signup");
    await user.click(screen.getByRole("button", { name: /Careers/ }));
    expect(screen.getByText("Tell us who you are.")).toBeInTheDocument();
  });
});
