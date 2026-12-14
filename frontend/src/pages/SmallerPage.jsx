import React from "react";
import { Link } from "react-router-dom";
import { ShrunkPack } from "../components/PackIcon";
import { CatalogNotice, focusRing } from "../components/ui";
import { titleOf, useCatalog } from "../lib/catalog";
import { packFor } from "../lib/packs";
import { monthYear, peso } from "../lib/prices";

function SmallerRow({ product }) {
  const { before, after, less_pct: less, per_unit_increase_pct: increase } = product.shrunk;
  const unit = after.size.endsWith("g") ? "gram" : "mL";
  return (
    <li>
      <Link to={`/app/product/${product.id}`} className={`flex items-center gap-4 rounded-lg py-4 hover:bg-raised sm:gap-6 sm:px-2 ${focusRing}`}>
        <ShrunkPack pack={packFor(product)} ratio={after.size_value / before.size_value} size={76} />
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold leading-snug text-ink">{titleOf(product, after.size)}</span>
          <span className="mt-0.5 block tabular-nums text-soft">{before.size}, {peso(before.srp)} in {monthYear(before.list)}</span>
          <span className="block tabular-nums text-soft">{after.size}, {peso(after.srp)} in {monthYear(after.list)}</span>
          <span className="mt-1 block font-semibold text-small">{less}% less, and each {unit} costs {increase}% more</span>
        </span>
      </Link>
    </li>
  );
}

export default function SmallerPage() {
  const { products, error, retry } = useCatalog();
  const smaller = (products || []).filter((p) => p.shrunk).sort((a, b) => b.shrunk.less_pct - a.shrunk.less_pct);
  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">Smaller packs</h1>
      <p className="mt-3 max-w-2xl leading-relaxed text-soft">
        Sometimes a pack gets smaller but the price hardly changes. This is called shrinkflation. The dashed line shows the old size.
      </p>
      {!products ? (
        <CatalogNotice error={error} onRetry={retry} />
      ) : (
        <>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {smaller.map((product) => <SmallerRow key={product.id} product={product} />)}
          </ul>
          <p className="mt-4 text-sm text-muted">Sizes and suggested prices are from DTI's lists.</p>
        </>
      )}
    </div>
  );
}
