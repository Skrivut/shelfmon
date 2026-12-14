import React from "react";

export const fieldStyle =
  "mt-1 min-h-[48px] w-full rounded-xl border bg-card px-4 text-ink placeholder:text-muted focus:border-good focus:outline-none focus:ring-2 focus:ring-good/30";

/** A labelled text box with its error or hint underneath. */
export default function Field({ id, label, error, hint, ...input }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-soft">{label}</label>
      <input
        id={id}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? `${id}-note` : undefined}
        className={`${fieldStyle} ${error ? "border-bad" : "border-edge"}`}
        {...input}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${error ? "text-bad" : "text-muted"}`}>{error || hint}</p>
      )}
    </div>
  );
}
