import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Search,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api";

const TIER_FILTERS = [
  { id: "all", label: "All Tiers" },
  { id: "supermarket", label: "Supermarket" },
  { id: "convenience_store", label: "Convenience" },
  { id: "sari_sari", label: "Sari-Sari" },
];

export default function CompareTab({ refreshKey }) {
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState("all");
  const [products, setProducts] = useState([]);
  const [selected, setSelected] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .getProducts(query, tier)
      .then(setProducts)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [query, tier, refreshKey]);

  const openAnalytics = async (product) => {
    setSelected(product);
    setAnalytics(null);
    try {
      const data = await api.getProductAnalytics(product.id);
      setAnalytics(data);
    } catch {
      setAnalytics(null);
    }
  };

  if (selected) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setSelected(null);
            setAnalytics(null);
          }}
          className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Price Comparison
        </button>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {selected.category}
              </span>
              <h2 className="text-lg font-extrabold text-white">{selected.canonical_name}</h2>
              <p className="text-xs text-slate-400">
                Baseline: {selected.baseline_weight}
                {selected.unit} • Latest: {selected.latest_weight}
                {selected.unit}
              </p>
            </div>
            {selected.has_shrinkflation && (
              <span className="flex items-center gap-1 rounded-full border border-purple-500/40 bg-purple-500/15 px-2.5 py-1 text-[10px] font-bold text-purple-300">
                <AlertTriangle className="h-3 w-3" /> Shrinkflation
              </span>
            )}
          </div>

          {!analytics ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading ML trend &amp; forecast...</div>
          ) : (
            <div className="mt-4 space-y-4">
              {/* Plain-language AI/ML Insight */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" /> AI &amp; ML Consumer Insight
                </div>
                {analytics.consumer_insight}
              </div>

              {/* 30-day Linear Regression Forecast Summary */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-slate-950 p-2.5">
                  <div className="text-[10px] text-slate-400">Current Avg</div>
                  <div className="text-sm font-bold text-white">
                    ₱{analytics.forecast.current_avg_unit_price.toFixed(3)}/{selected.unit}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 p-2.5">
                  <div className="text-[10px] text-slate-400">30d ML Forecast</div>
                  <div className="flex items-center gap-1 text-sm font-bold text-amber-300">
                    {analytics.forecast.trend_direction === "rising" ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    ₱{analytics.forecast.predicted_30d_unit_price.toFixed(3)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 p-2.5">
                  <div className="text-[10px] text-slate-400">Projected Shift</div>
                  <div className="text-sm font-bold text-sky-300">
                    {analytics.forecast.predicted_change_pct >= 0 ? "+" : ""}
                    {analytics.forecast.predicted_change_pct}%
                  </div>
                </div>
              </div>

              {/* Unit Price History Line Chart */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="mb-2 text-xs font-semibold text-slate-300">
                  Verified Unit Price History (₱ / {selected.unit})
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.chart_history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} width={42} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderColor: "#334155",
                          fontSize: "12px",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="unit_price"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: "#34d399" }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Retail Tier Comparison Bar Chart */}
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                  <BarChart3 className="h-3.5 w-3.5 text-emerald-400" /> Avg Unit Price by Store Tier
                </div>
                <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.tier_breakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 11 }} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} width={42} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderColor: "#334155",
                          fontSize: "12px",
                        }}
                      />
                      <Bar dataKey="avg_unit_price" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Search + Tier Filters */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search household items (e.g., Pancit Canton, Nescafe)..."
          className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {TIER_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setTier(f.id)}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              tier === f.id
                ? "bg-emerald-500 text-slate-950"
                : "border border-slate-800 bg-slate-900 text-slate-400"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading && products.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading verified retail prices...</div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
          No matching items found in this tier yet. Scan one to contribute!
        </div>
      ) : (
        <div className="space-y-2.5">
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openAnalytics(p)}
              className="w-full rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 text-left transition hover:border-emerald-500/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                      {p.category}
                    </span>
                    {p.has_shrinkflation && (
                      <span className="rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                        Shrinkflation
                      </span>
                    )}
                  </div>
                  <h3 className="truncate text-sm font-bold text-white">{p.canonical_name}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Lowest at <span className="text-slate-200">{p.best_store_name}</span> • {p.log_count} logs
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-base font-extrabold text-emerald-400">₱{p.lowest_price.toFixed(2)}</div>
                  <div className="text-[11px] font-medium text-sky-300">
                    ₱{p.lowest_unit_price.toFixed(3)}/{p.unit}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
