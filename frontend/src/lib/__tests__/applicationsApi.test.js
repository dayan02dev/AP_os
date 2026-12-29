import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() }));
vi.mock("../api.js", () => ({ api, UPLOAD_TIMEOUT_MS: 60000 }));

import { removeAttachment, uploadAttachment, uploadCv, uploadRdiProjectFile } from "../applicationsApi.js";

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
});

describe("applications API", () => {
  it("uploads the RDI project document through a signed URL, then finalizes it", async () => {
    api.post.mockImplementation(async (path) =>
      path.endsWith("/upload-url") ? { upload_url: "https://store/put", path: "u1/rdi/x.pdf", token: "t" } : { rdi_project_file: { name: "plan.pdf" } },
    );
    const fetchImpl = vi.fn(async () => ({ ok: true }));
    const file = new File(["x"], "plan.pdf", { type: "application/pdf" });
    const row = await uploadRdiProjectFile(file, { fetchImpl });
    expect(api.post.mock.calls[0]).toEqual(["/sip-applications/me/rdi-project-file/upload-url", { name: "plan.pdf", size: 1, mime: "application/pdf" }]);
    expect(fetchImpl).toHaveBeenCalledWith("https://store/put", { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file });
    expect(api.post.mock.calls[1]).toEqual([
      "/sip-applications/me/rdi-project-file/finalize",
      { path: "u1/rdi/x.pdf", name: "plan.pdf", size: 1, mime: "application/pdf" },
    ]);
    expect(row.rdi_project_file.name).toBe("plan.pdf");
  });

  it("does not finalize when the direct upload fails", async () => {
    api.post.mockResolvedValue({ upload_url: "https://store/put", path: "p" });
    await expect(uploadRdiProjectFile(new File(["x"], "a.pdf"), { fetchImpl: async () => ({ ok: false }) })).rejects.toThrow();
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("sends each attachment to its slot and returns the column value", async () => {
    api.post.mockResolvedValue({ value: [{ file_uuid: "f1" }], files: [{ file_uuid: "e1" }] });
    expect(await uploadAttachment("sip_patents_files", new File(["x"], "p.pdf"))).toEqual([{ file_uuid: "f1" }]);
    expect(api.post.mock.calls[0][0]).toBe("/sip-applications/me/evidence-files?kind=patents");
    expect(await uploadAttachment("evidence_files", new File(["x"], "e.pdf"))).toEqual([{ file_uuid: "e1" }]);
    expect(api.post.mock.calls[1][0]).toBe("/applications/me/evidence-files");
    api.del.mockResolvedValue({ value: null });
    await removeAttachment("sip_pitch_deck", "abc");
    expect(api.del).toHaveBeenCalledWith("/sip-applications/me/evidence-files/abc?kind=pitch-deck");
  });

  it("waits for the CV parse to finish", async () => {
    api.post.mockResolvedValue({ resume_id: "r1", parse_status: "processing" });
    api.get.mockResolvedValueOnce({ id: "r1", parse_status: "processing" }).mockResolvedValueOnce({ id: "r1", parse_status: "completed", parsed_data: { full_name: "A" } });
    const rec = await uploadCv("sip", new File(["x"], "cv.pdf"), { wait: async () => {} });
    expect(api.post.mock.calls[0][0]).toBe("/sip-resume/upload");
    expect(api.get).toHaveBeenCalledWith("/sip-resume/me");
    expect(rec.parsed_data.full_name).toBe("A");
  });
});
