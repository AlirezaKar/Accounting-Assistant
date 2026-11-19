import axios from "axios";

const API_BASE = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_BASE) || "/api";

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request timeout
api.defaults.timeout = 10000;

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const status = error.response.status;
      const message =
        error.response.data?.message || "An error occurred";
      console.error(`API Error ${status}: ${message}`);
    } else if (error.request) {
      console.error("API Network Error: No response from server");
    } else {
      console.error("API Error:", error.message);
    }
    return Promise.reject(error);
  }
);

// ============ Shared / Server-side Data ============
// These endpoints are for shared/public data that lives on the server.
// Private user data (transactions, goals, profiles, settings) lives in IndexedDB.

// ============ CMS Items ============
export const cmsApi = {
  list: (params = {}) => api.get("/cms/", { params }),
  create: (data) => api.post("/cms/", data),
  get: (id) => api.get(`/cms/${id}`),
  update: (id, data) => api.put(`/cms/${id}`, data),
  delete: (id) => api.delete(`/cms/${id}`),
};

// ============ Currencies ============
export const currencyApi = {
  list: (profileId = "") =>
    api.get("/currencies/", { params: { profile_id: profileId } }),
  create: (data) => api.post("/currencies/", data),
  get: (code) => api.get(`/currencies/${code}`),
  update: (code, data) => api.put(`/currencies/${code}`, data),
  delete: (code) => api.delete(`/currencies/${code}`),
};

// ============ Health ============
export const healthApi = {
  check: () => api.get("/health"),
};

// ============ Backup (optional cloud backup) ============
export const backupApi = {
  export: (profileId = "", password = null) =>
    api.post("/backup/export", { profile_id: profileId, password }),
  import: (file, password = null, profileId = "", merge = true) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("password", password || "");
    formData.append("profile_id", profileId);
    formData.append("merge", String(merge));
    return api.post("/backup/import", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  importText: (payload, password = null, profileId = "", merge = true) =>
    api.post("/backup/import/text", payload, {
      params: { password, profile_id: profileId, merge },
    }),
};

// ============ Feedback ============
export const feedbackApi = {
  create: (data) => api.post("/feedback/", data),
  lookup: (token) => api.get("/feedback/lookup", { params: { token } }),
  respond: (ticketId, response, adminToken) =>
    api.post(
      `/feedback/${ticketId}`,
      { response },
      { headers: { admin_token: adminToken } }
    ),
};
