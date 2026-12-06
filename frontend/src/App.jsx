import React, { useEffect, useState } from "react";
import { BarChart2, Cpu, HelpCircle, Layers, ScanLine } from "lucide-react";
import { api } from "./api";
import CompareTab from "./components/CompareTab";
import GuideModal from "./components/GuideModal";
import MlLabTab from "./components/MlLabTab";
import ScannerTab from "./components/ScannerTab";
import ShelfDexTab from "./components/ShelfDexTab";

const NAV = [
  { id: "scan", label: "Scan", icon: ScanLine },
  { id: "compare", label: "Prices", icon: BarChart2 },
  { id: "dex", label: "ShelfDex", icon: Layers },
  { id: "ml", label: "ML Lab", icon: Cpu },
];

export default function App() {
  const [tab, setTab] = useState("scan");
  const [health, setHealth] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [focusProductId, setFocusProductId] = useState(null);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    api.getHealth().then(setHealth).catch(() => {});
  }, [refreshKey]);

  const handleOpenCompare = (productId) => {
    setFocusProductId(productId);
    setTab("compare");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-lg flex-col border-x border-slate-900 bg-slate-950">
        {/* Compact Game-HUD Header */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/95 px-4 py-2.5 backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {/* Pokeball-inspired ShelfMon Tag Emblem */}
              <svg width="32" height="32" viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
                <circle cx="18" cy="18" r="16" fill="#0f172a" stroke="#10b981" strokeWidth="2.5" />
                <path d="M2,18 A16,16 0 0,1 34,18 Z" fill="#10b981" />
                <line x1="2" y1="18" x2="34" y2="18" stroke="#020617" strokeWidth="3" />
                <circle cx="18" cy="18" r="5" fill="#020617" stroke="#e2e8f0" strokeWidth="2" />
              </svg>
              <div>
                <h1 className="text-sm font-black tracking-tight text-white">ShelfMon</h1>
                <p className="text-[10px] font-medium text-slate-400">
                  {health ? `${health.counts.creatures} Captured • ${health.counts.products} SKUs` : "Retail Price Dex"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    health ? "bg-emerald-400" : "animate-pulse bg-amber-400"
                  }`}
                />
                <span className="text-slate-300">
                  {health ? (health.gemini_mode === "live" ? "Vision Live" : "Demo Mode") : "Connecting"}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-slate-300 transition hover:border-emerald-500/60 hover:text-emerald-400"
                aria-label="Open app tutorial"
                title="How to use ShelfMon"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Main View */}
        <main className="flex-1 px-4 pb-24 pt-3.5">
          {tab === "scan" && (
            <ScannerTab
              onScanSuccess={() => setRefreshKey((k) => k + 1)}
              onCompareProduct={handleOpenCompare}
            />
          )}
          {tab === "compare" && (
            <CompareTab
              refreshKey={refreshKey}
              focusProductId={focusProductId}
              onClearFocus={() => setFocusProductId(null)}
            />
          )}
          {tab === "dex" && <ShelfDexTab refreshKey={refreshKey} />}
          {tab === "ml" && <MlLabTab refreshKey={refreshKey} />}
        </main>

        {/* Pokemon GO-inspired Bottom Nav */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-lg border-t border-slate-800 bg-slate-950/95 px-3 py-1.5 backdrop-blur">
          <div className="grid grid-cols-4 gap-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === "compare") setFocusProductId(null);
                    setTab(item.id);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-bold transition ${
                    active ? "text-emerald-400" : "text-slate-500 hover:text-slate-300"
                  }`}
                >
                  <div
                    className={`mb-0.5 flex h-7 w-11 items-center justify-center rounded-full transition ${
                      active ? "bg-emerald-500/15" : ""
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
        <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      </div>
    </div>
  );
}
