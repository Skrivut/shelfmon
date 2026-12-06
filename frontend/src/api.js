const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function request(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.detail || `Request failed (${res.status})`);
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
