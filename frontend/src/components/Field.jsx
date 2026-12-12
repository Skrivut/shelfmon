import React from "react";

export const fieldStyle =
  "mt-1 min-h-[48px] w-full rounded-xl border bg-slate-900 px-4 text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/30";

/** A labelled text box with its error or hint underneath. */
export default function Field({ id, label, error, hint, ...input }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-slate-300">{label}</label>
      <input
        id={id}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`${fieldStyle} ${error ? "border-rose-400" : "border-slate-700"}`}
        {...input}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "text-rose-300" : "text-slate-400"}`}>{error || hint}</p>
      )}
    </div>
  );
}
