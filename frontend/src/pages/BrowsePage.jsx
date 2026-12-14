import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Camera, Search } from "lucide-react";
import { api } from "../api";
import { CatalogNotice, focusRing } from "../components/ui";
import PackIcon from "../components/PackIcon";
import { searchProducts, useCatalog } from "../lib/catalog";
import { packFor } from "../lib/packs";
import { peso } from "../lib/prices";

const PAGE = 24;

const FILTERS = [
  { id: "all", label: "All", test: () => true },
  { id: "sm", label: "Sold at SM", test: (p) => p.sm },
  { id: "dti", label: "Has DTI price", test: (p) => p.srp !== null },
  { id: "no-dti", label: "No DTI price", test: (p) => p.srp === null },
  { id: "smaller", label: "Got smaller", test: (p) => p.shrunk },
];

function verdict(p) {
  const each = p.sm?.pieces > 1 ? " each" : "";
  switch (p.status) {
    case "within_srp":
      return {
        tone: "text-good",
        text: p.difference === 0 ? "Matches DTI price" : `${peso(-p.difference)}${each} below DTI price`,
      };
    case "above_srp":
      return { tone: "text-warn", text: `${peso(p.difference)}${each} above DTI price` };
    case "size_mismatch":
      return { tone: "text-muted", text: "Different pack size" };
    case "no_dti_srp":
      return { tone: "text-muted", text: p.shopper ? "Price from a shopper" : "No DTI price" };
    default:
      return { tone: "text-muted", text: "DTI price" };
  }
}

function ProductRow({ product }) {
  const { tone, text } = verdict(product);
  const price = product.sm?.price ?? product.srp ?? product.shopper?.price;
  const pieces = (product.sm || product.shopper)?.pieces ?? 1;
  const size = product.sm?.size || product.size;
  return (
    <li className="border-b border-line">
      <Link
        to={`/app/product/${product.id}`}
        className={`flex items-center gap-3 rounded-lg py-3 transition hover:bg-raised sm:px-2 ${focusRing}`}
      >
        <PackIcon pack={packFor(product)} size={48} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-semibold leading-snug text-ink">{product.name}</span>
          <span className="mt-0.5 block text-sm text-muted">
            {product.category}
            {size && `, ${size}`}
            {product.area && `, ${product.area}`}
          </span>
          {product.shrunk && <span className="mt-0.5 block text-sm font-medium text-small">Pack got smaller</span>}
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-bold tabular-nums text-ink">{price == null ? "No price yet" : peso(price)}</span>
          {price != null && pieces > 1 && <span className="block text-sm text-muted">for {pieces} pcs</span>}
          <span className={`block text-sm ${tone}`}>{text}</span>
        </span>
      </Link>
    </li>
  );
}

/** When nothing matches, ask the backend for the closest names (it handles typos). */
function NoResults({ query, products, filtered, onClear }) {
  const [ids, setIds] = useState(null);
  useEffect(() => {
    let stale = false;
    setIds(null);
    const timer = setTimeout(() => {
      api
        .suggestProducts(query)
        .then((found) => !stale && setIds(found))
        .catch(() => !stale && setIds([]));
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  const close = (ids || []).map((id) => products.find((p) => p.id === id)).filter(Boolean);
  return (
    <div className="py-8" role="status">
      <p className="text-lg font-bold text-ink">{query.trim() ? `Nothing matches "${query.trim()}"` : "Nothing matches these filters"}</p>
      {close.length > 0 ? (
        <>
          <p className="mt-1 text-soft">Did you mean one of these?</p>
          <ul className="mt-3 border-t border-line">
            {close.map((p) => (
              <ProductRow key={p.id} product={p} />
            ))}
          </ul>
        </>
      ) : (
        ids && <p className="mt-1 text-soft">Try a shorter name or just the brand.</p>
      )}
      {filtered && (
        <button type="button" onClick={onClear} className={`mt-4 min-h-[44px] rounded-lg font-semibold text-good underline underline-offset-4 ${focusRing}`}>
          Clear the filters
        </button>
      )}
    </div>
  );
}

export default function BrowsePage() {
  const { products, error, retry } = useCatalog();
  // Kept in the address so the Back button returns to the same search.
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const category = params.get("category") || "";
  const filter = FILTERS.find((f) => f.id === params.get("show")) || FILTERS[0];
  const [shown, setShown] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);

  const set = (changes) => {
    setShown(PAGE);
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
        return next;
      },
      { replace: true }
    );
  };

  const categories = useMemo(() => [...new Set((products || []).map((p) => p.category))].sort(), [products]);
  const results = useMemo(
    () => searchProducts(products || [], deferredQuery).filter((p) => filter.test(p) && (!category || p.category === category)),
    [products, deferredQuery, filter, category]
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Find a product</h1>
        <Link
          to="/app/scan"
          className={`flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 font-bold text-on-brand hover:bg-brand-hover ${focusRing}`}
        >
          <Camera className="h-5 w-5" aria-hidden="true" /> Scan a price tag
        </Link>
      </div>

      <p className="mt-2 text-soft">
        Have a question?{" "}
        <Link to="/app/ask" className={`inline-flex min-h-[44px] items-center rounded font-semibold text-good underline underline-offset-4 ${focusRing}`}>
          Ask the shopping helper
        </Link>
      </p>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="Try corned beef or Safeguard"
          aria-label="Search products"
          autoComplete="off"
          maxLength={100}
          className="min-h-[52px] w-full rounded-xl border border-edge bg-card pl-12 pr-4 text-lg text-ink placeholder:text-muted focus:border-good focus:outline-none focus:ring-2 focus:ring-good/30"
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter products">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f === filter}
            onClick={() => set({ show: f.id === "all" ? "" : f.id })}
            className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold transition ${focusRing} ${
              f === filter ? "border-good bg-tint text-good" : "border-edge text-soft hover:border-muted"
            }`}
          >
            {f.label}
          </button>
        ))}
        <select
          value={category}
          onChange={(e) => set({ category: e.target.value })}
          aria-label="Category"
          className={`min-h-[44px] rounded-full border border-edge bg-page px-4 text-sm font-semibold text-soft ${focusRing}`}
        >
          <option value="">Every category</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>

      {!products ? (
        <CatalogNotice error={error} onRetry={retry} />
      ) : results.length === 0 ? (
        <NoResults
          query={deferredQuery}
          products={products}
          filtered={filter !== FILTERS[0] || Boolean(category)}
          onClear={() => set({ show: "", category: "" })}
        />
      ) : (
        <>
          <p role="status" className="mt-6 text-sm text-muted">
            {results.length} {results.length === 1 ? "product" : "products"}
          </p>
          <ul className="mt-2 border-t border-line">
            {results.slice(0, shown).map((p) => (
              <ProductRow key={p.id} product={p} />
            ))}
          </ul>
          {results.length > shown && (
            <button
              type="button"
              onClick={() => setShown(shown + PAGE)}
              className={`mt-6 min-h-[48px] w-full rounded-xl border border-edge font-semibold text-ink hover:border-muted ${focusRing}`}
            >
              Show more
            </button>
          )}
        </>
      )}
    </>
  );
}
