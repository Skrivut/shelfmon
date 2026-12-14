import React from "react";
import { focusRing } from "./ui";

/** Shown while a list loads, or if it can't be loaded. */
export default function LoadNotice({ error, onRetry }) {
  if (!error) return <p role="status" className="py-12 text-center text-soft">Loading…</p>;
  return (
    <div role="alert" className="py-12 text-center text-soft">
      <p>We couldn't load this. Check your connection, then try again.</p>
      <button type="button" onClick={onRetry} className={`mt-5 min-h-[48px] rounded-xl bg-brand px-6 font-bold text-on-brand hover:bg-brand-hover ${focusRing}`}>
        Try again
      </button>
    </div>
  );
}
