import React, { useEffect, useState } from "react";
import { Sparkles, Zap } from "lucide-react";
import { api } from "../api";
import CreatureSvg from "./CreatureSvg";

export default function ShelfDexTab({ refreshKey }) {
  const [creatures, setCreatures] = useState([]);
  const [mutantsOnly, setMutantsOnly] = useState(false);
  const [active, setActive] = useState(null);

  useEffect(() => {
    api
      .getShelfDex()
      .then((data) => {
        setCreatures(data);
        if (data.length > 0 && !active) setActive(data[0]);
      })
      .catch(() => {});
  }, [refreshKey]);

  const filtered = mutantsOnly ? creatures.filter((c) => c.is_mutant) : creatures;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-white">ShelfDex ({creatures.length})</h2>
          <p className="text-[11px] text-slate-400">Skannerz-inspired retail creatures spawned from verified scans</p>
        </div>
        <button
          type="button"
          onClick={() => setMutantsOnly((v) => !v)}
          className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
            mutantsOnly
              ? "bg-purple-500 text-white"
              : "border border-slate-800 bg-slate-900 text-purple-300"
          }`}
        >
          <Zap className="h-3 w-3" /> Mutants Only
        </button>
      </div>

      {/* Selected Creature Spotlight */}
      {active && (
        <div
          className={`rounded-2xl border p-4 shadow-lg ${
            active.is_mutant
              ? "border-purple-500/50 bg-gradient-to-br from-slate-900 to-purple-950/40"
              : "border-emerald-500/40 bg-gradient-to-br from-slate-900 to-emerald-950/30"
          }`}
        >
          <div className="flex items-center gap-4">
            <CreatureSvg dna={active.svg_dna_obj} size={104} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-lg font-extrabold text-white">{active.name}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    active.is_mutant ? "bg-purple-500/25 text-purple-200" : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {active.rarity}
                </span>
              </div>
              <div className="text-[11px] font-medium text-sky-300">
                {active.element} Type • {active.product_name}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{active.lore}</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            {[
              { label: "HP", val: active.hp, color: "bg-emerald-500" },
              { label: "ATK", val: active.attack, color: "bg-amber-500" },
              { label: "DEF", val: active.defense, color: "bg-sky-500" },
              { label: "SPD", val: active.speed, color: "bg-purple-500" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-slate-950/80 p-2">
                <div className="text-[10px] font-bold text-slate-400">{stat.label}</div>
                <div className="text-sm font-extrabold text-white">{stat.val}</div>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full ${stat.color}`} style={{ width: `${Math.min(100, (stat.val / 120) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Creature Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {filtered.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActive(c)}
            className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition ${
              active?.id === c.id
                ? "border-emerald-400 bg-slate-900"
                : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
            }`}
          >
            <CreatureSvg dna={c.svg_dna_obj} size={56} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <Sparkles className="h-3 w-3 shrink-0 text-amber-400" />
                <span className="truncate text-xs font-bold text-white">{c.name}</span>
              </div>
              <div className="truncate text-[10px] text-slate-400">{c.element}</div>
              <div className={`truncate text-[10px] font-semibold ${c.is_mutant ? "text-purple-300" : "text-emerald-300"}`}>
                {c.rarity}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
