import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { api } from "../api";
import { CatalogNotice, focusRing } from "../components/ui";
import { DtiSource, WhatToDo } from "../components/DtiHelp";
import PriceChecker from "../components/PriceChecker";
import { ShrunkPack } from "../components/PackIcon";
import { titleOf, useCatalog } from "../lib/catalog";
import { packFor } from "../lib/packs";
import { monthYear, peso } from "../lib/prices";
import { packText, shortDate } from "../lib/reviews";

function Section({ title, children }) {
  return (
    <section className="border-t border-line py-6">
      <h2 className="text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-semibold tabular-nums text-ink">{children}</dd>
    </div>
  );
}

function StorePrice({ product }) {
  const { sm, status } = product;
  if (!sm) {
    return (
      <Section title="Store price">
        <p className="mt-2 leading-relaxed text-soft">
          We don't have an SM price for this yet. Type the price you see on the shelf to check it.
        </p>
      </Section>
    );
  }
  return (
    <Section title={sm.branch ? `Price at ${sm.branch}` : "Price at SM Markets"}>
      <dl className="mt-2">
        <Fact label={sm.pieces > 1 ? `Pack of ${sm.pieces}` : "Regular price"}>{peso(sm.price)}</Fact>
        {sm.pieces > 1 && <Fact label="Price each">{peso(sm.price_each)}</Fact>}
        {sm.sale_price && <Fact label="On sale for">{peso(sm.sale_price)}</Fact>}
        <Fact label="Pack size">{sm.size || "Not clear on SM's page"}</Fact>
        {sm.date_checked && (
          <Fact label="Checked">
            {new Date(`${sm.date_checked}T00:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" })}
          </Fact>
        )}
      </dl>
      {status === "size_mismatch" && (
        <p className="mt-2 leading-relaxed text-soft">
          DTI's price is for {product.size}
          {sm.size && `, but SM sells ${sm.size}`}. We don't compare different sizes.
        </p>
      )}
    </Section>
  );
}

/** Approved prices from scans. Hidden when there are none, or if they can't be loaded. */
function ShopperPrices({ id }) {
  const [prices, setPrices] = useState([]);
  useEffect(() => {
    let current = true;
    setPrices([]);
    api.getShopperPrices(id).then((found) => current && setPrices(found), () => {});
    return () => {
      current = false;
    };
  }, [id]);
  if (!prices.length) return null;
  return (
    <Section title="Prices from shoppers">
      <ul className="mt-2">
        {prices.map((p) => (
          <li key={p.store} className="flex items-baseline justify-between gap-4 py-1.5">
            <span className="min-w-0 break-words text-muted">{[p.store, packText(p), shortDate(p.created_at)].filter(Boolean).join(", ")}</span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{peso(p.price)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function SmallerPack({ product }) {
  const { before, after, less_pct: less, per_unit_increase_pct: increase } = product.shrunk;
  return (
    <Section title="This pack got smaller">
      <div className="mt-2 flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="leading-relaxed text-soft">
            You get {less}% less, and each {after.size.endsWith("g") ? "gram" : "mL"} costs{" "}
            <span className="font-semibold text-small">{increase}% more</span>.
          </p>
          <dl className="mt-4 space-y-3 text-sm tabular-nums">
            {[
              [before, "bg-gone"],
              [after, "bg-small-fill"],
            ].map(([pack, color]) => (
              <div key={pack.list}>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{monthYear(pack.list)}</dt>
                  <dd className="text-ink">
                    {pack.size}, {peso(pack.srp)}
                  </dd>
                </div>
                <div aria-hidden="true" className={`mt-1 h-3 rounded-sm ${color}`} style={{ width: `${(pack.size_value / before.size_value) * 100}%` }} />
              </div>
            ))}
          </dl>
        </div>
        <ShrunkPack pack={packFor(product)} ratio={after.size_value / before.size_value} size={84} />
      </div>
      <p className="mt-3 text-sm text-muted">Sizes and suggested prices are from DTI's lists.</p>
    </Section>
  );
}

function History({ rows }) {
  return (
    <Section title="DTI suggested price over time">
      <table className="mt-2 w-full tabular-nums">
        <thead className="sr-only">
          <tr><th>DTI list</th><th>Change</th><th>Suggested price</th></tr>
        </thead>
        <tbody>
          {rows
            .map((row, i) => ({ ...row, change: i ? Math.round((row.srp - rows[i - 1].srp) * 100) / 100 : null }))
            .reverse()
            .map((row) => (
              <tr key={row.list}>
                <td className="py-1.5 text-muted">{monthYear(row.list)}</td>
                <td className="py-1.5 text-right text-sm text-muted">
                  {row.change === null ? "" : row.change === 0 ? "No change" : `${row.change > 0 ? "Up" : "Down"} ${peso(Math.abs(row.change))}`}
                </td>
                <td className="w-24 py-1.5 text-right font-semibold text-ink">{peso(row.srp)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </Section>
  );
}

/** Cheapest first by price per 100 g or mL, so packs of different sizes compare fairly. */
function Similar({ product, products }) {
  const unit = product.per_100?.unit;
  const rows = products
    .filter((p) => p.category === product.category && p.per_100 && p.per_100.unit === unit)
    .sort((a, b) => a.per_100.price - b.per_100.price);
  const rank = rows.findIndex((p) => p.id === product.id);
  const others = rows.filter((p) => p.id !== product.id).slice(0, 5);
  if (!unit || others.length === 0) return null;
  const label = unit === "g" ? "g" : "mL";
  return (
    <Section title={`Cheapest ${product.category.toLowerCase()} per 100${label}`}>
      <p className="mt-1 text-sm leading-relaxed text-soft">
        This one is {peso(product.per_100.price)} per 100{label}, number {rank + 1} of {rows.length} from the cheapest.
      </p>
      <ul className="mt-3 divide-y divide-line">
        {others.map((p) => (
          <li key={p.id}>
            <Link
              to={`/app/product/${p.id}`}
              className={`flex min-h-[52px] items-center justify-between gap-4 rounded-lg py-2 hover:bg-raised ${focusRing}`}
            >
              <span className="min-w-0">
                <span className="block break-words font-semibold leading-snug text-ink">{titleOf(p)}</span>
                <span className="block text-sm text-muted">{p.sm ? "SM price" : "DTI price"}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-ink">{peso(p.per_100.price)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function checkerNote({ sm, status, size, srp }) {
  if (!sm) return size ? `Enter the price for one ${size} pack.` : null;
  if (status === "size_mismatch") return `Enter the price for the ${size} pack.`;
  const each = sm.pieces > 1 ? "SM's price for one piece" : "SM's price";
  return srp === null ? `This is ${each}.` : `This is ${each}. Change it to the one you see.`;
}

export default function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { products, error, retry } = useCatalog();
  const product = products?.find((p) => p.id === id);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);

  // "default" means this page was opened directly, so there is nothing to go back to.
  const back = (
    <button
      type="button"
      onClick={() => (location.key === "default" ? navigate("/app") : navigate(-1))}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg pr-3 font-semibold text-soft hover:text-ink ${focusRing}`}
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Back
    </button>
  );

  if (!product) {
    return (
      <>
        {back}
        {!products ? (
          <CatalogNotice error={error} onRetry={retry} />
        ) : (
          <div className="py-16 text-center">
            <h1 className="text-2xl font-bold text-ink">We don't have that product</h1>
            <Link to="/app" className={`mt-3 inline-flex min-h-[44px] items-center text-good underline underline-offset-4 ${focusRing}`}>
              Search all products
            </Link>
          </div>
        )}
      </>
    );
  }

  const comparable = product.sm && product.status !== "size_mismatch";
  return (
    <>
      {back}
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
        <section aria-label="Check a price">
          <PriceChecker
            key={product.id}
            nameAs="h1"
            name={product.name}
            category={product.category}
            size={product.size}
            srp={product.srp}
            startPrice={comparable ? product.sm.price_each : null}
            note={checkerNote(product)}
            after={(status) => (
              <div className="mx-auto mt-2 max-w-sm space-y-5 text-center">
                <DtiSource product={product} />
                {status === "above" && <WhatToDo product={product} />}
              </div>
            )}
          />
        </section>
        <div>
          {(product.variant || product.area) && (
            <p className="pb-5 leading-relaxed text-soft">
              {product.variant && `Covers: ${product.variant}. `}
              {product.area && `DTI's price applies to ${product.area}.`}
            </p>
          )}
          <StorePrice product={product} />
          <ShopperPrices id={product.id} />
          {product.shrunk && <SmallerPack product={product} />}
          {product.history.length > 0 && <History rows={product.history} />}
          <Similar product={product} products={products} />
        </div>
      </div>
    </>
  );
}
