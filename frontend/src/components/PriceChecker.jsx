import React, { useState } from "react";
import { CircleCheck, CircleHelp, Minus, Plus, TriangleAlert } from "lucide-react";
import { packFor } from "../lib/packs";
import { judge, peso } from "../lib/prices";
import PackIcon from "./PackIcon";

const BADGES = {
  fair: { Icon: CircleCheck, color: "text-good" },
  above: { Icon: TriangleAlert, color: "text-warn" },
  unknown: { Icon: CircleHelp, color: "text-muted" },
};

/**
 * A product standing on a shelf with an editable price tag under it.
 * Give it a `key` per product so the price resets when the product changes.
 * `after` can show more under the result. It gets the result's status.
 */
export default function PriceChecker({ name, category, size, srp, startPrice, note, showCategory = true, nameAs: Name = "p", after }) {
  const [text, setText] = useState(startPrice ? startPrice.toFixed(2) : "");
  const result = judge(text, srp);
  const { Icon, color } = BADGES[result.status] || BADGES.unknown;

  const step = (by) => setText(Math.max(0.25, (Number(text) || srp || 0) + by).toFixed(2));
  const stepButton =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";

  return (
    <>
      {/* The pack stands on the shelf; the price tag hangs from its edge. The result is also written out below. */}
      <div className="mt-6 flex justify-center" aria-hidden="true">
        <div className="relative">
          <PackIcon pack={packFor({ name, category, size })} size={144} className="-mb-1.5 block" />
          <Icon className={`absolute bottom-7 left-full ml-2 h-11 w-11 ${color}`} />
        </div>
      </div>
      <div className="h-3 rounded-sm bg-shelf" />

      <div className="mx-auto max-w-sm rounded-b-xl border border-t-0 border-line bg-white p-5 text-slate-900">
        <Name className="text-lg font-bold leading-tight">
          {name} {size && <span className="font-medium text-slate-600">{size}</span>}
        </Name>
        {showCategory && category && <p className="text-sm text-slate-600">{category}</p>}

        <label htmlFor="shelf-price" className="mt-4 block text-sm font-medium text-slate-600">
          Price on the shelf
        </label>
        <div className="mt-1 flex items-center gap-2">
          <button type="button" onClick={() => step(-0.25)} className={stepButton} aria-label="Lower the price by 25 centavos">
            <Minus className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/30">
            <span className="text-2xl font-black">₱</span>
            <input
              id="shelf-price"
              inputMode="decimal"
              autoComplete="off"
              maxLength={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-describedby={note ? "shelf-price-note" : undefined}
              className="w-28 bg-transparent py-1.5 text-center text-3xl font-black tabular-nums outline-none"
            />
          </div>
          <button type="button" onClick={() => step(0.25)} className={stepButton} aria-label="Raise the price by 25 centavos">
            <Plus className="h-5 w-5" />
          </button>
        </div>
        {note && (
          <p id="shelf-price-note" className="mt-2 text-sm leading-snug text-slate-600">
            {note}
          </p>
        )}

        <div className="mt-4 flex items-baseline justify-between border-t border-dashed border-slate-300 pt-3 text-sm">
          <span className="text-slate-600">DTI suggested price (SRP)</span>
          <span className="text-base font-bold tabular-nums">{srp === null ? "None" : peso(srp)}</span>
        </div>
      </div>

      <div aria-live="polite" className="mx-auto mt-5 min-h-[5rem] max-w-sm text-center">
        <p className={`text-xl font-bold ${result.tone}`}>{result.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-soft">{result.detail}</p>
      </div>
      {after?.(result.status)}
    </>
  );
}
