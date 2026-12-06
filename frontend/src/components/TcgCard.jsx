import React from "react";
import CreatureSvg from "./CreatureSvg";

const TIER_NAMES = {
  supermarket: "Supermarket",
  convenience_store: "Convenience",
  sari_sari: "Sari-Sari",
};

/**
 * Pokemon TCG-inspired creature card using ShelfMon's dark slate & emerald palette.
 */
export default function TcgCard({ creature, compact = false }) {
  if (!creature) return null;

  const isMutant = Boolean(creature.is_mutant);
  const isApex = creature.rarity === "Inflation Apex";

  const frameClass = isMutant
    ? "border-purple-500/70 bg-slate-900 shadow-purple-950/50"
    : isApex
      ? "border-amber-500/70 bg-slate-900 shadow-amber-950/40"
      : "border-emerald-500/60 bg-slate-900 shadow-emerald-950/40";

  const stageLabel = isMutant ? "MUTANT" : isApex ? "APEX" : "BASIC";
  const stageBadge = isMutant
    ? "bg-purple-500/20 text-purple-300 border-purple-500/40"
    : isApex
      ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border-2 p-2.5 shadow-xl ${frameClass} ${
        isMutant || isApex ? "tcg-foil" : ""
      }`}
    >
      {/* Inner TCG Card Border */}
      <div className="rounded-xl border border-slate-700/80 bg-slate-950/90 p-3">
        {/* Card Header: Stage + Name + HP + Type */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-black tracking-wider ${stageBadge}`}>
              {stageLabel}
            </span>
            <h3 className="truncate text-sm font-extrabold tracking-tight text-white">{creature.name}</h3>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-[11px] font-black tabular-nums text-emerald-400">
              HP {creature.hp}
            </span>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200">
              {creature.element}
            </span>
          </div>
        </div>

        {/* Artwork Window */}
        <div className="relative mt-2 flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950 py-3">
          <CreatureSvg dna={creature.svg_dna_obj} size={compact ? 82 : 104} />
          <div className="mt-1.5 rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[10px] font-medium text-slate-400 border border-slate-800">
            {creature.product_name || "Tracked Item"} • {TIER_NAMES[creature.store_tier] || "Retail"}
          </div>
        </div>

        {/* Compact Stats Row (TCG Attack/Trait style) */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-slate-900 px-2 py-1.5 border border-slate-800/80">
            <div className="text-[9px] font-bold uppercase text-slate-500">ATK</div>
            <div className="text-xs font-extrabold tabular-nums text-amber-300">{creature.attack}</div>
          </div>
          <div className="rounded-lg bg-slate-900 px-2 py-1.5 border border-slate-800/80">
            <div className="text-[9px] font-bold uppercase text-slate-500">DEF</div>
            <div className="text-xs font-extrabold tabular-nums text-sky-300">{creature.defense}</div>
          </div>
          <div className="rounded-lg bg-slate-900 px-2 py-1.5 border border-slate-800/80">
            <div className="text-[9px] font-bold uppercase text-slate-500">SPD</div>
            <div className="text-xs font-extrabold tabular-nums text-emerald-300">{creature.speed}</div>
          </div>
        </div>

        {/* Flavor / Lore Box */}
        <p className="mt-2.5 border-t border-slate-800/90 pt-2 text-[11px] leading-snug text-slate-400">
          {creature.lore}
        </p>

        {/* Card Footer */}
        <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-500">
          <span>{creature.rarity}</span>
          <span className="tabular-nums">#{String(creature.id || 1).padStart(3, "0")}</span>
        </div>
      </div>
    </div>
  );
}
