import React from "react";
import { Link } from "react-router-dom";
import { ScanLine, Search } from "lucide-react";
import { ShrunkPack } from "../components/PackIcon";
import { focusRing } from "../components/ui";
import { SHRINK_EXAMPLES } from "../data/landingExamples";
import { packFor } from "../lib/packs";
import { peso } from "../lib/prices";

const link = `inline-flex min-h-[44px] items-center rounded-lg font-semibold text-good underline underline-offset-4 ${focusRing}`;

function ShrunkRow({ item }) {
  const { id, name, category, unit, before, after } = item;
  return (
    <li>
      <Link to={`/app/product/${id}`} className={`flex items-center gap-4 rounded-lg py-3 hover:bg-raised sm:px-2 ${focusRing}`}>
        <ShrunkPack pack={packFor({ name, category })} ratio={after.size / before.size} size={60} />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink">{name} {after.size}{unit}</span>
          <span className="block text-muted">Was {before.size}{unit}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-bold tabular-nums text-ink">{peso(after.srp)}</span>
          <span className="block text-sm text-small">{before.srp === after.srp ? "Same price" : `Was ${peso(before.srp)}`}</span>
        </span>
      </Link>
    </li>
  );
}

export default function HomePage() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-balance text-4xl font-black leading-tight tracking-tight text-ink sm:text-5xl">Is this price fair?</h1>
      <p className="mt-4 max-w-xl text-lg leading-relaxed text-soft">
        Scan a price tag and compare it with DTI's suggested price before you pay. No account needed.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link to="/app/scan" className={`flex min-h-[52px] w-full items-center justify-center gap-2.5 sm:w-auto rounded-xl bg-brand px-6 text-lg font-bold text-on-brand hover:bg-brand-hover ${focusRing}`}>
          <ScanLine className="h-5 w-5" aria-hidden="true" /> Scan a price tag
        </Link>
        <Link to="/app" className={`flex min-h-[52px] w-full items-center justify-center gap-2.5 sm:w-auto rounded-xl border border-edge bg-card px-6 text-lg font-semibold text-ink hover:bg-raised ${focusRing}`}>
          <Search className="h-5 w-5" aria-hidden="true" /> Search products
        </Link>
      </div>

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight text-ink">These packs got smaller</h2>
        <p className="mt-1 leading-relaxed text-soft">The dashed line shows the old size.</p>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {SHRINK_EXAMPLES.map((item) => <ShrunkRow key={item.id} item={item} />)}
        </ul>
        <Link to="/smaller" className={`mt-2 ${link}`}>See all smaller packs</Link>
      </section>

      <p className="mt-12 text-sm leading-relaxed text-muted">
        ShelfMon is short for Shelf Monitor. It's a student project and isn't affiliated with DTI or SM Markets.
      </p>
    </div>
  );
}
