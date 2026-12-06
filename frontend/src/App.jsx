import React, { useEffect, useState } from "react";
import { BarChart2, BrainCircuit, ScanLine, Sparkles } from "lucide-react";
import { api } from "./api";
import CompareTab from "./components/CompareTab";
import MlLabTab from "./components/MlLabTab";
import ScannerTab from "./components/ScannerTab";
import ShelfDexTab from "./components/ShelfDexTab";

const NAV = [
  { id: "scan", label: "Scan", icon: ScanLine },
  { id: "compare", label: "Compare", icon: BarChart2 },
  { id: "dex", label: "ShelfDex", icon: Sparkles },
  { id: "ml", label: "ML Lab", icon: BrainCircuit },
];

export default function App() {
  const [tab, setTab] = useState("scan");
  const [health, setHealth] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadHealth = () => {
    api.getHealth().then(setHealth).catch(() => {});
  };

  useEffect(() => {
    loadHealth();
  }, [refreshKey]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-lg flex-col border-x border-slate-900 bg-slate-950 shadow-2xl">
        {/* Top Mobile App Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 px-4 py-3 backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 font-black shadow">
                SM
              </div>
              <div>
                <h1 className="text-base font-extrabold tracking-tight text-white">ShelfMon</h1>
                <p className="text-[10px] font-medium text-emerald-400">
                  AI Price &amp; Shrinkflation Tracker
                </p>
              </div>
            </div>

            <div className="rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[10px] font-semibold">
              {health ? (
                <span className="text-emerald-300">
                  {health.gemini_mode === "live" ? "Gemini Live" : "ML Demo Mode"}
                </span>
              ) : (
                <span className="text-amber-300">Connecting...</span>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 px-4 pb-24 pt-4">
          {tab === "scan" && <ScannerTab onScanSuccess={() => setRefreshKey((k) => k + 1)} />}
          {tab === "compare" && <CompareTab refreshKey={refreshKey} />}
          {tab === "dex" && <ShelfDexTab refreshKey={refreshKey} />}
          {tab === "ml" && <MlLabTab refreshKey={refreshKey} />}
        </main>

        {/* Bottom Mobile Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-lg border-t border-slate-800 bg-slate-950/95 px-2 py-1.5 backdrop-blur">
          <div className="grid grid-cols-4 gap-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-semibold transition ${
                    active ? "bg-emerald-500/15 text-emerald-400" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="mb-0.5 h-5 w-5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
