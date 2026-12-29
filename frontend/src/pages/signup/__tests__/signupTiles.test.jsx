import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../../../hooks/useAuth.jsx", () => ({
  useAuth: () => ({ requestOtp: vi.fn(), verifyOtp: vi.fn(), setPassword: vi.fn(), signInWithPassword: vi.fn() }),
}));

import SignUpPage from "../../SignUpPage.jsx";

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/apply/signup" element={<SignUpPage />} />
        <Route path="/apply-sip/signup" element={<SignUpPage />} />
        <Route path="/apply" element={<p>TIR APPLICATION</p>} />
        <Route path="/apply-sip" element={<p>VIP APPLICATION</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("sign-up: Innovator and Startup open their applications", () => {
  it("routes the tiles to the TIR and VIP wizards", async () => {
    const user = userEvent.setup();
    const { unmount } = renderAt("/apply/signup");
    await user.click(screen.getByRole("button", { name: /Innovator/ }));
    expect(screen.getByText("TIR APPLICATION")).toBeInTheDocument();
    unmount();

    renderAt("/apply/signup");
    await user.click(screen.getByRole("button", { name: /^Startup/ }));
    expect(screen.getByText("VIP APPLICATION")).toBeInTheDocument();
  });

  it("routes deep links straight to the wizards", () => {
    const { unmount } = renderAt("/apply/signup?as=startup");
    expect(screen.getByText("VIP APPLICATION")).toBeInTheDocument();
    unmount();
    const second = renderAt("/apply/signup?as=innovator");
    expect(screen.getByText("TIR APPLICATION")).toBeInTheDocument();
    second.unmount();
    renderAt("/apply-sip/signup");
    expect(screen.getByText("VIP APPLICATION")).toBeInTheDocument();
  });

  it("sends the decision helper's suggestion to its wizard, with the re-apply rule", async () => {
    const user = userEvent.setup();
    renderAt("/apply/signup");
    expect(
      screen.getByText("You can apply to TIR and VIP at the same time. Each programme accepts one application from you every 4 months."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/automatic rejections/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Click here/ }));
    for (const group of screen.getAllByRole("group")) await user.click(group.querySelector("button"));
    await user.click(screen.getByRole("button", { name: /Sign up as Startup/ }));
    expect(screen.getByText("VIP APPLICATION")).toBeInTheDocument();
  });

  it("keeps the Careers sign-up on the page", async () => {
    const user = userEvent.setup();
    renderAt("/apply/signup");
    await user.click(screen.getByRole("button", { name: /Careers/ }));
    expect(screen.getByText("Tell us who you are.")).toBeInTheDocument();
  });
});
