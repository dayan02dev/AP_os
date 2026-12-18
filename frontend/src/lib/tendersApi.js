// Tender portal API: the vendor portal (/vendor/*) and the Tender Admin portal
// (/tender-admin/*). Request and response shapes are the tender contract's.
//
// Files never pass through the API: API Gateway caps request bodies at 6 MB.
// Every upload asks the backend for a signed Supabase Storage upload URL,
// PUTs the file straight to storage, then confirms or attaches it with a JSON
// call carrying the returned `path` (the profile-completion evidence pattern).

import { api, ApiError } from "./api.js";

const enc = encodeURIComponent;

// Extraction runs an LLM over the whole tender document.
const EXTRACT_TIMEOUT_MS = 120_000;

const MIME_BY_EXT = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

// Browsers leave File.type empty for some files; fall back to the extension.
export function fileMime(file) {
  if (file?.type) return file.type;
  const ext = String(file?.name || "").split(".").pop().toLowerCase();
  return MIME_BY_EXT[ext] || "application/octet-stream";
}

async function putFile(signedUrl, file, mime) {
  let res;
  try {
    res = await fetch(signedUrl, { method: "PUT", body: file, headers: { "content-type": mime } });
  } catch {
    throw new ApiError({
      status: 0,
      code: "upload_failed",
      message: `Couldn't upload "${file.name}". Check your connection and try again.`,
    });
  }
  if (!res.ok) {
    throw new ApiError({
      status: res.status,
      code: "upload_failed",
      message: `Couldn't upload "${file.name}" (HTTP ${res.status}). Try again.`,
    });
  }
}

const withStatus = (path, status) => (status ? `${path}?status=${enc(status)}` : path);

export const vendorApi = {
  // Called by the website's registration flow (www.artpark.in/tenders/register).
  register: (body) => api.post("/vendor/register", body),

  me: () => api.get("/vendor/me"),
  update: (body) => api.put("/vendor/me", body),

  // KYC document → {kind, path, name, mime, size, uploaded_at}
  async uploadDocument(kind, file) {
    const mime = fileMime(file);
    const { path, signed_url } = await api.post("/vendor/me/files/upload-url", {
      kind,
      name: file.name,
      mime,
    });
    await putFile(signed_url, file, mime);
    return api.post("/vendor/me/files/confirm", { kind, path, name: file.name, mime });
  },

  tenders: () => api.get("/vendor/tenders"),
  tender: (id) => api.get(`/vendor/tenders/${enc(id)}`),

  // files: a list where each item is either a NEW file to upload
  // ({kind, file}) or an existing bid file to keep ({kind, path, name}).
  // New files go to storage first; the bid itself is JSON. Only new files
  // need a signed URL, so resubmitting to fix the amount keeps the PDFs.
  // onProgress({index, total, name}) counts the uploads, and fires once more
  // (index === total) before the bid is posted.
  async submitBid(tenderId, { files, quotedAmount, note }, onProgress) {
    const base = `/vendor/tenders/${enc(tenderId)}/bid`;
    const toUpload = files.filter((f) => f.file).length;
    const attached = [];
    let done = 0;
    for (const item of files) {
      if (item.file) {
        onProgress?.({ index: done, total: toUpload, name: item.file.name });
        const { path, signed_url } = await api.post(`${base}/upload-url`, { kind: item.kind, name: item.file.name });
        await putFile(signed_url, item.file, fileMime(item.file));
        attached.push({ kind: item.kind, path, name: item.file.name });
        done += 1;
      } else {
        attached.push({ kind: item.kind, path: item.path, name: item.name });
      }
    }
    onProgress?.({ index: toUpload, total: toUpload, name: null });
    const body = { files: attached };
    if (quotedAmount != null) body.quoted_amount = quotedAmount;
    if (note) body.note = note;
    return api.post(base, body);
  },

  withdrawBid: (tenderId) => api.post(`/vendor/tenders/${enc(tenderId)}/bid/withdraw`),
  bids: () => api.get("/vendor/bids"),
};

export const tenderAdminApi = {
  overview: () => api.get("/tender-admin/overview"),
  tenders: (status) => api.get(withStatus("/tender-admin/tenders", status)),

  tender: (id) => api.get(`/tender-admin/tenders/${enc(id)}`),

  // Tender PDF/DOCX → storage → {path, name, size}
  async upload(file) {
    const mime = fileMime(file);
    const { path, signed_url } = await api.post("/tender-admin/uploads/upload-url", { name: file.name, mime });
    await putFile(signed_url, file, mime);
    return { path, name: file.name, size: file.size };
  },

  // → {upload: {path, name, size}, fields: TenderFields, extraction_error}
  extract: ({ path, name }) =>
    api.post("/tender-admin/tenders/extract", { path, name }, { timeoutMs: EXTRACT_TIMEOUT_MS }),

  create: (body) => api.post("/tender-admin/tenders", body),
  update: (id, patch) => api.patch(`/tender-admin/tenders/${enc(id)}`, patch),
  publish: (id) => api.post(`/tender-admin/tenders/${enc(id)}/publish`),
  setStatus: (id, status, awardNote) =>
    api.post(
      `/tender-admin/tenders/${enc(id)}/status`,
      awardNote === undefined ? { status } : { status, award_note: awardNote },
    ),
  remove: (id) => api.del(`/tender-admin/tenders/${enc(id)}`),

  async addDocumentFile(id, { label, role, file }) {
    const { path, name } = await tenderAdminApi.upload(file);
    return api.post(`/tender-admin/tenders/${enc(id)}/documents`, { label, role, path, name });
  },
  addDocumentLink: (id, { label, role, href }) =>
    api.post(`/tender-admin/tenders/${enc(id)}/documents`, { label, role, href }),
  removeDocument: (id, docId) => api.del(`/tender-admin/tenders/${enc(id)}/documents/${enc(docId)}`),

  bids: (id) => api.get(`/tender-admin/tenders/${enc(id)}/bids`),

  vendors: (status) => api.get(withStatus("/tender-admin/vendors", status)),
  vendor: (id) => api.get(`/tender-admin/vendors/${enc(id)}`),
  approveVendor: (id, note) => api.post(`/tender-admin/vendors/${enc(id)}/approve`, note ? { note } : {}),
  rejectVendor: (id, note) => api.post(`/tender-admin/vendors/${enc(id)}/reject`, { note }),
  suspendVendor: (id, note) => api.post(`/tender-admin/vendors/${enc(id)}/suspend`, { note }),
};
