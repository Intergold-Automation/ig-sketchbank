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

export function getImageUrl(relativePath) {
  if (!relativePath) return "";
  if (relativePath.startsWith("http")) return relativePath;
  return `${API_BASE_URL}${relativePath}`;
}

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
    const isLoginCall = endpoint.startsWith("/api/auth/login");
    const isSuspended =
      response.status === 403 &&
      data.detail?.toLowerCase().includes("suspended");

    if (!isLoginCall && (response.status === 401 || isSuspended)) {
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
  getAdminUsers() {
    return request("/api/admin/users");
  },

  createAdminUser({ username, password, role }) {
    return request("/api/admin/users", {
      method: "POST",
      body: JSON.stringify({ username, password, role }),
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

  // --- 3. UPLOAD & CROPPING ---
  uploadSketchFile(files) {
    const formData = new FormData();
    const fileList = Array.isArray(files)
      ? files
      : files instanceof FileList
      ? Array.from(files)
      : [files];

    fileList.forEach((file) => formData.append("files", file));

    return request("/api/ingestion/upload", {
      method: "POST",
      body: formData,
    });
  },

  rotatePage({ file_id, page_number }) {
    return request("/api/ingestion/rotate-page", {
      method: "POST",
      body: JSON.stringify({ file_id, page_number }),
    });
  },

  confirmCrops({ file_id, page_number, boxes, erase_points = [] }) {
    return request("/api/ingestion/confirm-crops", {
      method: "POST",
      body: JSON.stringify({ file_id, page_number, boxes, erase_points }),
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

  getNextSerial() {
    return request("/api/metadata/next-serial");
  },

  submitMetadata(data) {
    return request("/api/metadata/submit", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateProductMetadata(metadataId, data) {
    return request(`/api/metadata/products/${metadataId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  // --- 4. METADATA & PENDING QUEUE (add this inside api) ---
  toggleReviewStatus(metadataId, reviewStatus) {
    return request(`/api/metadata/products/${metadataId}/review-status`, {
      method: "PATCH",
      body: JSON.stringify({ review_status: reviewStatus }),
    });
  },

  attachViewFromQueue(data) {
    return request("/api/metadata/views/attach-crop", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  uploadViewDirect({ product_metadata_id, view_types, designer = "", view_date = "", file }) {
    const formData = new FormData();
    formData.append("product_metadata_id", String(product_metadata_id));
    formData.append("view_types", view_types.join(","));
    formData.append("designer", designer);
    if (view_date) formData.append("view_date", view_date);
    formData.append("file", file);

    return request("/api/metadata/views/upload", {
      method: "POST",
      body: formData,
    });
  },

  getProductViews(metadataId) {
    return request(`/api/metadata/products/${metadataId}/views`);
  },

  deleteProductView(viewId) {
    return request(`/api/metadata/views/${viewId}`, {
      method: "DELETE",
    });
  },
  

  // --- 5. TEXTUAL SEARCH (replace existing searchProducts) ---
  searchProducts(filters = {}) {
    return request("/api/search/products", {
      method: "POST",
      body: JSON.stringify(filters),
    });
  },

  // --- 6. IMAGE & TEXT SIMILARITY SEARCH ---
  searchSimilarByFile(
    file,
    { min_similarity = 0.65, main_category = "", limit = 24 } = {}
  ) {
    const formData = new FormData();
    formData.append("file", file);
    const query = buildQuery({ min_similarity, main_category, limit });

    return request(`/api/similarity/search-by-file${query}`, {
      method: "POST",
      body: formData,
    });
  },

  searchSimilarByText(
    q,
    { min_similarity = 0.12, main_category = "", limit = 24 } = {}
  ) {
    const query = buildQuery({ q, min_similarity, main_category, limit });
    return request(`/api/similarity/search-by-text${query}`);
  },

  findSimilarByProduct(croppedProductId, limit = 10) {
    return request(
      `/api/similarity/by-product/${croppedProductId}${buildQuery({ limit })}`
    );
  },

  backfillEmbeddings() {
    return request("/api/similarity/backfill", {
      method: "POST",
    });
  },

  // --- 7. PRODUCTIVITY REPORTS ---
  getProductivityReport(params = {}) {
    return request(`/api/reports/productivity${buildQuery(params)}`);
  },

  // --- 8. AUDIT LOGS ---
  getAuditLogs(params = {}) {
    return request(`/api/logs${buildQuery(params)}`);
  },

  // --- 9. MASTER DATA MANAGEMENT ---
  getMasterItems(entity) {
    return request(`/api/masters/${entity}`);
  },

  createMasterItem(entity, data) {
    return request(`/api/masters/${entity}`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  updateMasterItem(entity, id, data) {
    return request(`/api/masters/${entity}/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  },

  deleteMasterItem(entity, id) {
    return request(`/api/masters/${entity}/${id}`, {
      method: "DELETE",
    });
  },
};