// Single login: hiring staff (HR, TIR hiring managers) sign in on this page
// and continue to hiring.artpark.in through a one-time hand-off code.
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { ApiError } from "../../lib/api.js";

let signIn;
vi.mock("../../hooks/useAuth.jsx", () => ({
  useAuth: () => ({ requestOtp: vi.fn(), signInWithPassword: (...a) => signIn(...a) }),
}));
vi.mock("../../hooks/useToast.jsx", () => ({ useToast: () => ({ push: vi.fn() }) }));
vi.mock("../../hooks/usePageTheme.jsx", () => ({ usePageTheme: () => {} }));
let isFounder;
vi.mock("../../lib/founderApi.js", () => ({
  founderApi: {
    me: vi.fn(async () => {
      if (!isFounder) throw new Error("403");
      return {};
    }),
  },
}));
const handoffForSession = vi.fn();
const handoffForPassword = vi.fn();
const openHiringPortal = vi.fn();
vi.mock("../../lib/hiringPortal.js", () => ({
  hiringHandoffForSession: (...a) => handoffForSession(...a),
  hiringHandoffForPassword: (...a) => handoffForPassword(...a),
  openHiringPortal: (...a) => openHiringPortal(...a),
}));

import SignInPage from "../SignInPage.jsx";

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function submit(url = "/apply/signin") {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/apply/signin" element={<SignInPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.change(document.querySelector('input[type="email"]'), {
    target: { value: "Sohini@ArtPark.in" },
  });
  fireEvent.change(document.querySelector('input[type="password"]'), {
    target: { value: "artpark-tir-0000" },
  });
  fireEvent.submit(document.querySelector("form"));
}

beforeEach(() => {
  signIn = vi.fn(async () => ({ email: "sohini@artpark.in", roles: [] }));
  isFounder = false;
  handoffForSession.mockReset().mockResolvedValue(null);
  handoffForPassword.mockReset().mockResolvedValue(null);
  openHiringPortal.mockReset();
});

describe("central sign-in → hiring portal", () => {
  it("hiring staff with no apply destination continue to the hiring portal", async () => {
    handoffForSession.mockResolvedValue("code-1");
    submit();
    await waitFor(() => expect(openHiringPortal).toHaveBeenCalledWith("code-1"));
    expect(screen.queryByTestId("where")).toBeNull();
  });

  it("an applicant who is not hiring staff lands in the wizard", async () => {
    submit();
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/apply"));
    expect(openHiringPortal).not.toHaveBeenCalled();
  });

  it("staff portals and founders keep their apply destination (no hand-off asked)", async () => {
    signIn = vi.fn(async () => ({ email: "r@artpark.in", roles: ["reviewer"] }));
    submit();
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/reviewer"));
    isFounder = true;
    signIn = vi.fn(async () => ({ email: "f@artpark.in", roles: [] }));
    document.body.innerHTML = "";
    submit();
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/founder"));
    expect(handoffForSession).not.toHaveBeenCalled();
  });

  it("an explicit ?next= wins over the hand-off", async () => {
    handoffForSession.mockResolvedValue("code-1");
    submit("/apply/signin?next=%2Fapply-sip");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/apply-sip"));
    expect(openHiringPortal).not.toHaveBeenCalled();
  });

  it("a password the identity refuses is tried as an HR-issued staff password", async () => {
    signIn = vi.fn(async () => {
      throw new ApiError({ status: 401, code: "invalid_credentials", message: "no" });
    });
    handoffForPassword.mockResolvedValue("code-2");
    submit();
    await waitFor(() => expect(openHiringPortal).toHaveBeenCalledWith("code-2"));
    expect(handoffForPassword).toHaveBeenCalledWith("sohini@artpark.in", "artpark-tir-0000");
  });

  it("a password neither accepts shows the sign-in error", async () => {
    signIn = vi.fn(async () => {
      throw new ApiError({ status: 401, code: "invalid_credentials", message: "no" });
    });
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(openHiringPortal).not.toHaveBeenCalled();
  });
});
