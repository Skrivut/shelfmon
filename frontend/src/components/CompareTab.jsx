import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Search,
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
  { id: "all", label: "All" },
  { id: "supermarket", label: "Supermarket" },
  { id: "convenience_store", label: "Convenience" },
  { id: "sari_sari", label: "Sari-Sari" },
];

export default function CompareTab({ refreshKey, focusProductId, onClearFocus }) {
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
      .then((list) => {
        setProducts(list);
        if (focusProductId) {
          const hit = list.find((item) => item.id === focusProductId);
          if (hit) openAnalytics(hit);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [query, tier, refreshKey, focusProductId]);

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
      <div className="space-y-3.5">
        <button
          type="button"
          onClick={() => {
            setSelected(null);
            setAnalytics(null);
            onClearFocus?.();
          }}
          className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:text-emerald-300"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Prices
        </button>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                {selected.category}
              </span>
              <h2 className="text-base font-extrabold text-white">{selected.canonical_name}</h2>
              <p className="text-xs text-slate-400 tabular-nums">
                Baseline {selected.baseline_weight}
                {selected.unit} • Latest {selected.latest_weight}
                {selected.unit}
              </p>
            </div>
            {selected.has_shrinkflation && (
              <span className="flex items-center gap-1 rounded border border-purple-500/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                <AlertTriangle className="h-3 w-3" /> Shrinkflation
              </span>
            )}
          </div>

          {!analytics ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading price history...</div>
          ) : (
            <div className="mt-3.5 space-y-3.5">
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs leading-relaxed text-slate-300">
                {analytics.consumer_insight}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-[10px] text-slate-500">Current Avg</div>
                  <div className="text-sm font-extrabold tabular-nums text-white">
                    ₱{analytics.forecast.current_avg_unit_price.toFixed(3)}/{selected.unit}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-[10px] text-slate-500">30d Forecast</div>
                  <div className="flex items-center gap-1 text-sm font-extrabold tabular-nums text-amber-300">
                    {analytics.forecast.trend_direction === "rising" ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    ₱{analytics.forecast.predicted_30d_unit_price.toFixed(3)}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                  <div className="text-[10px] text-slate-500">Trend Shift</div>
                  <div className="text-sm font-extrabold tabular-nums text-emerald-400">
                    {analytics.forecast.predicted_change_pct >= 0 ? "+" : ""}
                    {analytics.forecast.predicted_change_pct}%
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="mb-2 text-xs font-bold text-slate-300">
                  Unit Price History (₱ / {selected.unit})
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

              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="mb-2 text-xs font-bold text-slate-300">Average Unit Price by Store Tier</div>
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
                      <Bar dataKey="avg_unit_price" fill="#10b981" radius={[5, 5, 0, 0]} />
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
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search item or brand..."
          className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {TIER_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setTier(f.id)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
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
        <div className="py-10 text-center text-xs text-slate-500">Loading prices...</div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-center text-xs text-slate-500">
          No matching items in this tier yet.
        </div>
      ) : (
        <div className="space-y-2">
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openAnalytics(p)}
              className="w-full rounded-xl border border-slate-800 bg-slate-900 p-3 text-left transition hover:border-emerald-500/50"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {p.category}
                    </span>
                    {p.has_shrinkflation && (
                      <span className="rounded border border-purple-500/40 bg-purple-500/15 px-1.5 py-0.5 text-[9px] font-bold text-purple-300">
                        SHRINK
                      </span>
                    )}
                  </div>
                  <h3 className="truncate text-sm font-bold text-white">{p.canonical_name}</h3>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Best at <span className="text-slate-300">{p.best_store_name}</span> • {p.log_count} logs
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-sm font-extrabold tabular-nums text-emerald-400">
                    ₱{p.lowest_price.toFixed(2)}
                  </div>
                  <div className="text-[11px] font-semibold tabular-nums text-slate-400">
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
