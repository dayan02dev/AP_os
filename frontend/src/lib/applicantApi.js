// Applicant "My applications" API: the overview (programme gates + past
// applications) and one read-only application.
import { api } from "./api.js";

export const applicantApi = {
  overview: () => api.get("/applicant/overview"),
  // `track` is the native table (tir | sip), as listed by the overview.
  application: (track, id) =>
    api.get(`/applicant/applications/${encodeURIComponent(track)}/${encodeURIComponent(id)}`),
};
