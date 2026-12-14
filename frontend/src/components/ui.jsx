import React from "react";

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-good";

/** Shown while the catalog loads, or if it can't be loaded. */
export function CatalogNotice({ error, onRetry }) {
  if (!error) {
    return (
      <p role="status" className="py-16 text-center text-soft">
        Loading products… The first visit can take up to a minute.
      </p>
    );
  }
  return (
    <div role="alert" className="py-16 text-center">
      <p className="text-lg font-bold text-ink">We couldn't load the products</p>
      <p className="mt-1 text-soft">Check your connection, then try again.</p>
      <button
        type="button"
        onClick={onRetry}
        className={`mt-5 min-h-[48px] rounded-xl bg-brand px-6 font-bold text-on-brand hover:bg-brand-hover ${focusRing}`}
      >
        Try again
      </button>
    </div>
  );
}
