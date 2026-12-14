import React, { useState } from "react";
import { searchProducts } from "../lib/catalog";
import { packFor } from "../lib/packs";
import { focusRing } from "./ui";
import PackIcon from "./PackIcon";

const details = (p) => [p.category, p.sm?.size || p.size, p.area].filter(Boolean).join(", ");

/**
 * Choose which product a tag is for. `value` is null, a catalog product, or { name } for one we don't have.
 * `suggestions` are the closest matches found on the tag. `printed` is the name read from it, to search for or correct.
 */
export default function ProductPicker({ products, suggestions, printed = "", value, onChange, error }) {
  const [query, setQuery] = useState(printed);

  if (value) {
    return (
      <div>
        <p className="text-sm font-semibold text-soft">Product</p>
        <div className="mt-1 flex items-center gap-3 rounded-xl border border-edge bg-card py-2 pl-3 pr-2">
          <PackIcon pack={packFor(value)} size={40} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">{value.name}</p>
            <p className="text-sm text-muted">{value.id ? details(value) : "New product"}</p>
          </div>
          <button type="button" onClick={() => onChange(null)} className={`min-h-[44px] shrink-0 rounded-lg px-3 font-semibold text-good hover:text-ink ${focusRing}`}>
            Change
          </button>
        </div>
      </div>
    );
  }

  const typed = query.trim();
  const found = typed ? searchProducts(products, typed).slice(0, 6) : [];
  const options = found.length || (typed && typed !== printed) ? found : suggestions;
  return (
    <div>
      <label htmlFor="product-search" className="text-sm font-semibold text-soft">
        {suggestions.length && !typed ? "Which product is this?" : "Product"}
      </label>
      <input
        id="product-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or brand"
        autoComplete="off"
        maxLength={100}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "product-error" : undefined}
        className="mt-1 min-h-[48px] w-full rounded-xl border border-edge bg-card px-4 text-ink placeholder:text-muted focus:border-good focus:outline-none focus:ring-2 focus:ring-good/30"
      />
      {error && <p id="product-error" className="mt-1 text-sm text-bad">{error}</p>}
      <ul className="mt-2 divide-y divide-line rounded-xl border border-line empty:hidden">
        {options.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onChange(p)} className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-raised ${focusRing}`}>
              <PackIcon pack={packFor(p)} size={40} />
              <span className="min-w-0">
                <span className="block font-semibold text-ink">{p.name}</span>
                <span className="block text-sm text-muted">{details(p)}</span>
              </span>
            </button>
          </li>
        ))}
        {typed.length >= 2 && (
          <li>
            <button type="button" onClick={() => onChange({ name: typed })} className={`min-h-[52px] w-full rounded-xl px-4 py-2 text-left font-semibold text-good hover:bg-raised ${focusRing}`}>
              It's not listed. Add "{typed}"
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
