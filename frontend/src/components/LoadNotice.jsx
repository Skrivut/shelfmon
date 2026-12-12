import React from "react";
import { focusRing } from "./CustomerLayout";

/** Shown while a list loads, or if it can't be loaded. */
export default function LoadNotice({ error, onRetry }) {
  if (!error) return <p role="status" className="py-12 text-center text-slate-300">Loading…</p>;
  return (
    <div role="alert" className="py-12 text-center text-slate-300">
      <p>We couldn't load this. Check your connection, then try again.</p>
      <button type="button" onClick={onRetry} className={`mt-5 min-h-[48px] rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 hover:bg-emerald-400 ${focusRing}`}>
        Try again
      </button>
    </div>
  );
}
