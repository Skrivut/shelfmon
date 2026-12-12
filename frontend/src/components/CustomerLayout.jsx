import React from "react";
import { Link } from "react-router-dom";
import AccountLinks from "./AccountLinks";
import Logo from "./Logo";

export const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400";

/** Header and page frame shared by the customer screens. */
export default function CustomerLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
        <Link to="/" className={`flex min-h-[44px] items-center gap-2.5 rounded-lg ${focusRing}`}>
          <Logo size={28} />
          <span className="font-black tracking-tight">ShelfMon</span>
        </Link>
        <AccountLinks />
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-4">{children}</main>
    </div>
  );
}

/** Shown while the catalog loads, or if it can't be loaded. */
export function CatalogNotice({ error, onRetry }) {
  if (!error) {
    return (
      <p role="status" className="py-16 text-center text-slate-300">
        Loading products… The first visit can take up to a minute.
      </p>
    );
  }
  return (
    <div role="alert" className="py-16 text-center">
      <p className="text-lg font-bold text-white">We couldn't load the products</p>
      <p className="mt-1 text-slate-300">Check your connection, then try again.</p>
      <button
        type="button"
        onClick={onRetry}
        className={`mt-5 min-h-[48px] rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 hover:bg-emerald-400 ${focusRing}`}
      >
        Try again
      </button>
    </div>
  );
}
