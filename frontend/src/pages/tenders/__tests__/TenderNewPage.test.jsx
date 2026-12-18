// New tender from a PDF. The LLM extraction can fail (expired OpenRouter key,
// timeout): the admin must still see why and be able to fill the form by hand,
// review it and save it with the uploaded PDF attached.
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("../../../hooks/useAuth.jsx", () => ({
  useAuth: () => ({ user: { id: "u-ta", email: "nirav@artpark.in", roles: ["tender_admin"] }, logout: vi.fn() }),
}));
vi.mock("../../../lib/hiringPortal.js", () => ({
  hiringAccess: () => Promise.resolve(null),
  hiringHandoffForSession: vi.fn(),
  openHiringPortal: vi.fn(),
}));

const upload = vi.fn();
const extract = vi.fn();
const create = vi.fn();
const publish = vi.fn();
vi.mock("../../../lib/tendersApi.js", () => ({
  tenderAdminApi: {
    upload: (...a) => upload(...a),
    extract: (...a) => extract(...a),
    create: (...a) => create(...a),
    publish: (...a) => publish(...a),
  },
}));

import { ApiError } from "../../../lib/api.js";
import TenderNewPage from "../TenderNewPage.jsx";

const STORED = { path: "uploads/3f2c.pdf", name: "tender.pdf", size: 2048 };

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/tender-admin/tenders/new"]}>
      <Routes>
        <Route path="/tender-admin/tenders/new" element={<TenderNewPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

function choosePdf() {
  const file = new File(["%PDF-1.7"], "tender.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText(/tender pdf/i), { target: { files: [file] } });
}

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  upload.mockReset().mockResolvedValue(STORED);
  extract.mockReset();
  create.mockReset();
  publish.mockReset();
});

describe("new tender — extraction fails", () => {
  it("shows the extraction error and saves what the admin types by hand, with the PDF attached", async () => {
    extract.mockResolvedValue({
      upload: STORED,
      fields: {},
      extraction_error: "The AI service rejected the request (401).",
    });
    create.mockResolvedValue({ id: "t-1" });
    renderPage();

    choosePdf();
    expect(await screen.findByText("The AI service rejected the request (401).")).toBeTruthy();
    expect(screen.getByText(/couldn't read the details from the pdf/i)).toBeTruthy();
    expect(upload).toHaveBeenCalledTimes(1);
    expect(extract).toHaveBeenCalledWith(STORED);

    type(/^Title/, "Supply of a 6-axis robotic arm");
    type(/^Category/, "Equipment");
    type(/^Bids due/, "2027-01-15T15:00");
    fireEvent.click(screen.getByRole("button", { name: /^review/i }));

    expect(screen.getByText("Supply of a 6-axis robotic arm")).toBeTruthy();
    expect(screen.getByText(/15 Jan 2027/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^publish/i }).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /save draft/i }));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/tender-admin/tenders/t-1"));
    expect(create).toHaveBeenCalledTimes(1);
    const body = create.mock.calls[0][0];
    expect(body).toMatchObject({
      status: "draft",
      title: "Supply of a 6-axis robotic arm",
      category: "Equipment",
      kind: "tender",
      bid_due_at: "2027-01-15T15:00:00+05:30",
      tender_document: STORED,
    });
    expect(body.extracted).toBeUndefined();
    expect(publish).not.toHaveBeenCalled();
  });

  it("a failed extract call still lands on an empty, editable form", async () => {
    extract.mockRejectedValue(new ApiError({ status: 504, code: "http_504", message: "Gateway timeout" }));
    renderPage();

    choosePdf();
    expect(await screen.findByText("Gateway timeout")).toBeTruthy();
    const title = screen.getByLabelText(/^Title/);
    expect(title.value).toBe("");
    expect(title.disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /^review/i }));
    expect(screen.getByText("Title is required.")).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });
});
