// frontend/src/services/api.js

const HOST = typeof window !== "undefined" ? window.location.hostname : "localhost";
export const API_BASE_URL = `http://${HOST}:8000`;

export const TOKEN_STORAGE_KEY = "sketchbank_token";
export const USER_STORAGE_KEY = "sketchbank_user";

export function getAuthToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setAuthSession(authData) {
  if (typeof window === "undefined") return;
  if (authData?.access_token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, authData.access_token);
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(authData));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

/**
 * Converts a relative backend storage path (e.g. "/storage/cropped_products/x.png")
 * into a full network-accessible URL.
 */
export function getImageUrl(relativePath) {
  if (!relativePath) return "";
  if (relativePath.startsWith("http")) return relativePath;
  return `${API_BASE_URL}${relativePath}`;
}

/**
 * Builds clean URL query parameters while preserving boolean false and 0.
 */
function buildQuery(params = {}) {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });
  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : "";
}

/**
 * Core fetch wrapper for JSON and FormData requests with automatic JWT attachment.
 */
async function request(endpoint, options = {}) {
  const isFormData = options.body instanceof FormData;
  const token = getAuthToken();

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // Auto-logout on expired/invalid token or suspended account (except on login attempt itself)
    const isAuthEndpoint = endpoint.startsWith("/api/auth/login");
    if (!isAuthEndpoint && (response.status === 401 || (response.status === 403 && data.detail?.toLowerCase().includes("suspended")))) {
      clearAuthSession();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("sketchbank:unauthorized"));
      }
    }
    throw new Error(data.detail || `Request failed with status ${response.status}`);
  }

  return data;
}

export const api = {
  // --- 1. AUTHENTICATION ---
  login(username, password) {
    return request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  },

  getMe() {
    return request("/api/auth/me");
  },

  // --- 2. ADMIN USER MANAGEMENT ---
  getAdminRoles() {
    return request("/api/admin/roles");
  },

  getAdminUsers() {
    return request("/api/admin/users");
  },

  createAdminUser(payload) {
    // payload: { username, email, password, role_id }
    return request("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  changeUserPassword(userId, newPassword) {
    return request(`/api/admin/users/${userId}/password`, {
      method: "PUT",
      body: JSON.stringify({ new_password: newPassword }),
    });
  },

  toggleUserStatus(userId, isActive) {
    return request(`/api/admin/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    });
  },

  deleteAdminUser(userId) {
    return request(`/api/admin/users/${userId}`, {
      method: "DELETE",
    });
  },

  // --- 3. INGESTION & CROPPING (Tab 1) ---
  uploadSketchFile(files) {
    const formData = new FormData();
    const fileList = Array.isArray(files)
      ? files
      : files instanceof FileList
      ? Array.from(files)
      : [files];

    fileList.forEach((f) => formData.append("files", f));

    return request("/api/ingestion/upload", {
      method: "POST",
      body: formData,
    });
  },

  confirmCrops(payload) {
    return request("/api/ingestion/confirm-crops", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  rotatePage(payload) {
    return request("/api/ingestion/rotate-page", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deletePendingCrop(cropId) {
    return request(`/api/ingestion/pending-crops/${cropId}`, {
      method: "DELETE",
    });
  },

  // --- 4. METADATA & PENDING QUEUE ---
  getMasterDropdowns() {
    return request("/api/metadata/dropdowns/master");
  },

  getPendingProducts() {
    return request("/api/metadata/pending-products");
  },

  submitMetadata(payload) {
    return request("/api/metadata/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateProductMetadata(metadataId, payload) {
    return request(`/api/metadata/products/${metadataId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  getNextSerial() {
    return request("/api/metadata/next-serial");
  },

  // --- 5. TEXTUAL & CATALOG SEARCH ---
  searchProducts(filters = {}) {
    const query = buildQuery(filters);
    return request(`/api/search/products${query}`);
  },

  // --- 6. VISUAL SIMILARITY SEARCH ---
  searchSimilarByFile(file, { min_similarity = 0.65, main_category = "", limit = 24 } = {}) {
    const formData = new FormData();
    formData.append("file", file);
    const query = buildQuery({ min_similarity, main_category, limit });

    return request(`/api/similarity/search-by-file${query}`, {
      method: "POST",
      body: formData,
    });
  },

  findSimilarByProduct(croppedProductId, limit = 10) {
    const query = buildQuery({ limit });
    return request(`/api/similarity/by-product/${croppedProductId}${query}`);
  },

  backfillEmbeddings() {
    return request("/api/similarity/backfill", {
      method: "POST",
    });
  },

  searchSimilarByText(q, { min_similarity = 0.12, main_category = "", limit = 24 } = {}) {
    const query = buildQuery({ q, min_similarity, main_category, limit });
    return request(`/api/similarity/search-by-text${query}`);
  },

  // --- 7. PRODUCTIVITY REPORTS ---
  getProductivityReport(params = {}) {
    const query = buildQuery(params);
    return request(`/api/reports/productivity${query}`);
  },

  // --- 8. AUDIT LOGS ---
  getAuditLogs(params = {}) {
    const query = buildQuery(params);
    return request(`/api/logs${query}`);
  },

  // --- 9. MASTER DATA MANAGEMENT ---
  getMasterItems(entity) {
    return request(`/api/masters/${entity}`);
  },

  createMasterItem(entity, payload) {
    return request(`/api/masters/${entity}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateMasterItem(entity, id, payload) {
    return request(`/api/masters/${entity}/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteMasterItem(entity, id) {
    return request(`/api/masters/${entity}/${id}`, {
      method: "DELETE",
    });
  },
};