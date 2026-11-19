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
      // Server responded with error status
      const status = error.response.status;
      const message =
        error.response.data?.message || "An error occurred";
      console.error(`API Error ${status}: ${message}`);
    } else if (error.request) {
      // No response received (network error)
      console.error("API Network Error: No response from server");
    } else {
      console.error("API Error:", error.message);
    }
    return Promise.reject(error);
  }
);

// ============ Profiles ============
export const profileApi = {
  list: () => api.get("/profiles/"),
  create: (data) => api.post("/profiles/", data),
  get: (id) => api.get(`/profiles/${id}`),
  update: (id, data) => api.put(`/profiles/${id}`, data),
  delete: (id) => api.delete(`/profiles/${id}`),
};

// ============ Transactions ============
export const transactionApi = {
  list: (params = {}) => api.get("/transactions/", { params }),
  create: (data) => api.post("/transactions/", data),
  get: (id) => api.get(`/transactions/${id}`),
  update: (id, data) => api.put(`/transactions/${id}`, data),
  delete: (id) => api.delete(`/transactions/${id}`),
  getAvailablePeriods: (periodType, profileId = "") =>
    api.get("/transactions/periods/available", {
      params: { period_type: periodType, profile_id: profileId },
    }),
  deletePeriod: (periodType, periodKey, profileId = "") =>
    api.delete(
      `/transactions/period/${periodType}/${periodKey}`,
      { params: { profile_id: profileId } }
    ),
  reorder: (transactionIds, profileId = "") =>
    api.post(
      "/transactions/reorder",
      { transaction_ids: transactionIds },
      { params: { profile_id: profileId } }
    ),
};

// ============ Goals ============
export const goalApi = {
  list: (profileId = "") => api.get("/goals/", { params: { profile_id: profileId } }),
  create: (data) => api.post("/goals/", data),
  get: (id) => api.get(`/goals/${id}`),
  update: (id, data) => api.put(`/goals/${id}`, data),
  delete: (id) => api.delete(`/goals/${id}`),
  addEntry: (goalId, data) => api.post(`/goals/${goalId}/entries`, data),
  deleteEntry: (entryId) => api.delete(`/goals/entries/${entryId}`),
};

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
  list: (profileId = "") => api.get("/currencies/", { params: { profile_id: profileId } }),
  create: (data) => api.post("/currencies/", data),
  get: (code) => api.get(`/currencies/${code}`),
  update: (code, data) => api.put(`/currencies/${code}`, data),
  delete: (code) => api.delete(`/currencies/${code}`),
};

// ============ Settings ============
export const settingApi = {
  list: (profileId = "") => api.get("/settings/", { params: { profile_id: profileId } }),
  get: (key, profileId = "") => api.get(`/settings/${key}`, { params: { profile_id: profileId } }),
  create: (data) => api.post("/settings/", data),
  update: (key, value, profileId = "") =>
    api.put(`/settings/${key}`, null, { params: { value, profile_id: profileId } }),
  delete: (key, profileId = "") =>
    api.delete(`/settings/${key}`, { params: { profile_id: profileId } }),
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

// ============ Health ============
export const healthApi = {
  check: () => api.get("/health"),
};

// ============ Backup ============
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