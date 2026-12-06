import React, { useEffect, useState } from "react";
import { Activity, CheckCircle2, ShieldAlert } from "lucide-react";
import { api } from "../api";

export default function MlLabTab({ refreshKey }) {
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    api.getMlMetrics().then(setMetrics).catch(() => {});
  }, [refreshKey]);

  if (!metrics) {
    return <div className="py-10 text-center text-xs text-slate-500">Loading ML metrics...</div>;
  }

  return (
    <div className="space-y-3.5">
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
          scikit-learn Pipeline
        </div>
        <div className="mt-2.5 space-y-2">
          {metrics.pipeline.map((m) => (
            <div key={m.name} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">{m.name}</span>
                <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  {m.library}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">{m.algorithm}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Activity className="h-3.5 w-3.5 text-emerald-400" /> 30-Day Regression Forecasts
        </div>
        <div className="space-y-1.5">
          {metrics.sku_forecasts.map((f) => (
            <div
              key={f.product_id}
              className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950 p-2.5 text-xs"
            >
              <div className="min-w-0 pr-2">
                <div className="truncate font-semibold text-white">{f.product_name}</div>
                <div className="text-[10px] tabular-nums text-slate-500">
                  R²={f.r2_score} • slope={f.slope_per_day}/day
                </div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className="font-bold text-amber-300">
                  ₱{f.predicted_30d_unit_price.toFixed(3)}/{f.unit}
                </div>
                <div className="text-[10px] text-slate-400">
                  {f.predicted_change_pct >= 0 ? "+" : ""}
                  {f.predicted_change_pct}% ({f.trend_direction})
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          Anomaly &amp; Spam Audit Log
        </div>
        <div className="space-y-1.5">
          {metrics.recent_decisions.map((d) => (
            <div key={d.id} className="rounded-lg border border-slate-800/80 bg-slate-950 p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-white">{d.canonical_name}</span>
                {d.is_rejected_spam ? (
                  <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-rose-400">
                    <ShieldAlert className="h-3 w-3" /> Blocked
                  </span>
                ) : d.is_anomaly ? (
                  <span className="shrink-0 text-[10px] font-bold text-amber-300">Spike</span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Verified
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-slate-500">
                ₱{Number(d.price).toFixed(2)} / {d.net_weight}
                {d.unit} • {d.store_name} (Z={d.z_score})
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
