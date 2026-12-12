const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

const TOKEN_KEY = "shelfmon-login";
let memory = ""; // used when the browser blocks storage, such as in some private windows

export const token = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY) || memory;
    } catch {
      return memory;
    }
  },
  set(value) {
    memory = value;
    try {
      if (value) localStorage.setItem(TOKEN_KEY, value);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Stays logged in until the page is closed.
    }
  },
};

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { ...options.headers, ...(token.get() && { Authorization: `Bearer ${token.get()}` }) },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = typeof data.detail === "string" ? data.detail : `Request failed (${res.status})`;
      throw Object.assign(new Error(message), { status: res.status });
    }
    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Request timed out (45s). Render may be waking up—please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

const postJson = (path, body) =>
  request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  getHealth: () => request("/api/health"),
  getDemoPresets: () => request("/api/demo/presets"),
  getProducts: (q = "", tier = "all") =>
    request(`/api/products?q=${encodeURIComponent(q)}&tier=${encodeURIComponent(tier)}`),
  getProductAnalytics: (productId) => request(`/api/products/${productId}/analytics`),
  getCatalog: () => request("/api/catalog"),
  suggestProducts: (q) => request(`/api/catalog/suggest?q=${encodeURIComponent(q)}`),
  readTag: (lines) => postJson("/api/scans/read", { lines }),
  saveScan: (scan) => postJson("/api/scans", scan),
  signUp: (form) => postJson("/api/auth/signup", form),
  logIn: (form) => postJson("/api/auth/login", form),
  logOut: () => postJson("/api/auth/logout", {}),
  me: () => request("/api/auth/me"),
  getMyScans: () => request("/api/my/scans"),
  getStores: () => request("/api/stores"),
  getShopperPrices: (productId) => request(`/api/catalog/${encodeURIComponent(productId)}/shopper-prices`),
  getScansToReview: (done) => request(`/api/review/scans?done=${done}`),
  reviewScan: (id, decision, reason) => postJson(`/api/review/scans/${id}`, { decision, reason }),
  getUsers: () => request("/api/admin/users"),
  changeUser: (id, change) => postJson(`/api/admin/users/${id}`, change),
  getShelfDex: () => request("/api/shelfdex"),
  getTrainingReport: () => request("/api/ml/training-report"),
  getMlMetrics: () => request("/api/ml/metrics"),
  scanManual: (payload) =>
    request("/api/scan/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  scanImage: (formData) =>
    request("/api/scan/image", {
      method: "POST",
      body: formData,
    }),
};
