import React, { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { api } from "../api";
import CreatureSvg from "./CreatureSvg";
import TcgCard from "./TcgCard";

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
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-white">ShelfDex ({creatures.length})</h2>
          <p className="text-[11px] text-slate-500">Tap a card to inspect stats &amp; lore</p>
        </div>
        <button
          type="button"
          onClick={() => setMutantsOnly((v) => !v)}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
            mutantsOnly
              ? "bg-purple-500 text-white"
              : "border border-slate-800 bg-slate-900 text-purple-300"
          }`}
        >
          <Zap className="h-3 w-3" /> Mutants
        </button>
      </div>

      {/* Spotlight Trading Card */}
      {active && <TcgCard creature={active} />}

      {/* 2-Column TCG Binder */}
      <div className="grid grid-cols-2 gap-2">
        {filtered.map((c) => {
          const isSelected = active?.id === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setActive(c)}
              className={`rounded-xl border-2 p-2 text-left transition ${
                isSelected
                  ? c.is_mutant
                    ? "border-purple-500 bg-slate-900"
                    : "border-emerald-500 bg-slate-900"
                  : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="truncate text-white">{c.name}</span>
                <span className="shrink-0 tabular-nums text-emerald-400">HP {c.hp}</span>
              </div>
              <div className="my-1.5 flex justify-center rounded-lg bg-slate-950 py-2">
                <CreatureSvg dna={c.svg_dna_obj} size={54} />
              </div>
              <div className="flex items-center justify-between text-[9px] font-semibold">
                <span className="text-slate-400">{c.element}</span>
                <span className={c.is_mutant ? "text-purple-300" : "text-slate-500"}>
                  {c.is_mutant ? "MUTANT" : `#${String(c.id).padStart(3, "0")}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
