const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => request("/api/health"),
  getDemoPresets: () => request("/api/demo/presets"),
  getProducts: (q = "", tier = "all") =>
    request(`/api/products?q=${encodeURIComponent(q)}&tier=${encodeURIComponent(tier)}`),
  getProductAnalytics: (productId) => request(`/api/products/${productId}/analytics`),
  getShelfDex: () => request("/api/shelfdex"),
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
