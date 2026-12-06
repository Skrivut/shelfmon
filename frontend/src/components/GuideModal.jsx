import React, { useEffect, useState } from "react";
import { BarChart2, Camera, ChevronRight, Cpu, Layers, Mic, X } from "lucide-react";

const STEPS = [
  {
    id: "scan",
    tab: "1. Scan",
    title: "Capture Price & Weight",
    bullets: [
      "Choose the store tier first (Supermarket, Convenience, or Sari-Sari).",
      "In Camera mode, frame both the product pack/barcode and its price tag—or type a price note (e.g. '10 pesos') if no sticker is shown.",
      "For untagged sari-sari items, switch to Voice / Tap to speak or type the price.",
    ],
  },
  {
    id: "cards",
    tab: "2. Cards",
    title: "ML Appraisal & ShelfMon Rarity",
    bullets: [
      "Every valid scan matches an SKU via TF-IDF and spawns a collectible ShelfMon card.",
      "Isolation Forest + Z-Score filter anomalies and block fake spam entries before averages update.",
    ],
  },
  {
    id: "prices",
    tab: "3. Prices",
    title: "Compare Unit Costs & Forecasts",
    bullets: [
      "Open Prices and tap any item to compare cost per gram/mL across store tiers.",
      "View the 30-day Linear Regression forecast and shrinkflation history.",
      "Use ML Lab anytime to inspect live model telemetry during your demo.",
    ],
  },
];

export default function GuideModal({ open, onClose }) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const step = STEPS[stepIndex];
  const isLast = stepIndex === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-2 backdrop-blur-sm sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="How to use ShelfMon"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-emerald-500/40 bg-slate-900 p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
            Field Guide
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Step Pills */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1">
          {STEPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                idx === stepIndex
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {s.tab}
            </button>
          ))}
        </div>

        {/* Visual Diagram Card */}
        <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
          {step.id === "scan" && (
            <div className="flex items-center justify-around gap-2 py-1 text-center">
              <div className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                  <Camera className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold text-slate-300">Pack + Tag</span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-600" />
              <div className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-sky-300">
                  <Mic className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold text-slate-300">Voice / Tap</span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-600" />
              <div className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                  <Layers className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold text-slate-300">Spawn Card</span>
              </div>
            </div>
          )}

          {step.id === "cards" && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2">
                <span className="font-black text-emerald-300">BASIC</span>
                <p className="mt-0.5 text-[10px] text-slate-300">Verified normal price</p>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2">
                <span className="font-black text-amber-300">APEX</span>
                <p className="mt-0.5 text-[10px] text-slate-300">Unusual price spike</p>
              </div>
              <div className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-2.5 py-2">
                <span className="font-black text-purple-300">MUTANT</span>
                <p className="mt-0.5 text-[10px] text-slate-300">Shrinkflation (&ge;3% drop)</p>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2">
                <span className="font-black text-rose-300">BLOCKED</span>
                <p className="mt-0.5 text-[10px] text-slate-300">Spam outlier rejected</p>
              </div>
            </div>
          )}

          {step.id === "prices" && (
            <div className="flex items-center justify-around gap-3 py-1 text-center">
              <div className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                  <BarChart2 className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold text-slate-300">₱/g Compare</span>
              </div>
              <ChevronRight className="h-4 w-4 text-slate-600" />
              <div className="flex flex-col items-center gap-1">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-amber-300">
                  <Cpu className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold text-slate-300">30d Forecast</span>
              </div>
            </div>
          )}
        </div>

        {/* Title & Bullets */}
        <h2 className="mt-3 text-sm font-extrabold text-white">{step.title}</h2>
        <ul className="mt-1.5 space-y-1.5 text-xs leading-snug text-slate-300">
          {step.bullets.map((line) => (
            <li key={line} className="flex gap-2">
              <span className="font-bold text-emerald-400">•</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
          <div className="flex gap-1.5">
            {STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? "w-5 bg-emerald-400" : "w-1.5 bg-slate-700"
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => (isLast ? onClose() : setStepIndex((i) => i + 1))}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            {isLast ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
