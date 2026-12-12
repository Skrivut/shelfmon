import React from "react";
import { Link } from "react-router-dom";
import AccountLinks from "../components/AccountLinks";
import Logo from "../components/Logo";
import PriceTryout from "../components/PriceTryout";
import { ShrunkPack } from "../components/PackIcon";
import { SHRINK_EXAMPLES } from "../data/landingExamples";
import { packFor } from "../lib/packs";

const COFFEE = SHRINK_EXAMPLES[2];

const STEPS = [
  { title: "Scan the price tag", text: "Take a photo of the tag on the shelf. No tag? Scan the product or search for it by name." },
  { title: "See if it's fair", text: "We compare it with the DTI suggested price for the same pack size, and tell you if the pack got smaller." },
  { title: "Help other shoppers", text: "Your scan is saved with the store and date. Each one is reviewed before it's used." },
];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-400";

const perUnitIncrease = ({ before, after }) =>
  Math.round((after.srp / after.size / (before.srp / before.size) - 1) * 100);

function ShrinkRow({ item }) {
  const { name, unit, before, after } = item;
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="font-bold text-white">{name}</h3>
        <p className="text-sm font-semibold tabular-nums text-purple-300">
          {perUnitIncrease(item)}% more per {unit}
        </p>
      </div>
      <dl className="mt-3 space-y-2 text-sm tabular-nums">
        {[
          ["2024", before, "bg-slate-600"],
          ["2026", after, "bg-purple-500"],
        ].map(([year, pack, color]) => (
          <div key={year} className="grid grid-cols-[2.5rem_1fr_7.5rem] items-center gap-3">
            <dt className="text-slate-400">{year}</dt>
            <dd aria-hidden="true">
              <div className={`h-3 rounded-sm ${color}`} style={{ width: `${(pack.size / before.size) * 100}%` }} />
            </dd>
            <dd className="text-right text-slate-200">
              {pack.size}
              {unit}, ₱{pack.srp.toFixed(2)}
            </dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Logo />
          <span className="text-lg font-black tracking-tight">ShelfMon</span>
        </div>
        <AccountLinks />
      </header>

      <main>
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-8 lg:grid-cols-2 lg:gap-16 lg:pt-12">
          <div className="text-center lg:text-left">
            <h1 className="text-balance text-5xl font-black leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Is this price fair?
            </h1>
            <p className="mx-auto mt-5 max-w-md text-pretty text-lg leading-relaxed text-slate-300 lg:mx-0">
              Check grocery prices against the DTI's suggested retail price before you pay. Change the price on the tag to try it.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <Link
                to="/app/scan"
                className={`flex min-h-[48px] items-center rounded-xl bg-emerald-500 px-6 font-bold text-slate-950 transition hover:bg-emerald-400 ${focusRing}`}
              >
                Scan a price tag
              </Link>
              <Link
                to="/app"
                className={`flex min-h-[48px] items-center rounded-xl border border-slate-700 px-6 font-semibold text-slate-200 hover:border-slate-500 ${focusRing}`}
              >
                Search products
              </Link>
            </div>
            <p className="mt-4 text-slate-400">
              No account needed.{" "}
              <a href="#how-it-works" className={`text-slate-200 underline underline-offset-4 hover:text-white ${focusRing}`}>
                See how it works
              </a>
            </p>
          </div>
          <PriceTryout />
        </div>

        <section className="border-y border-slate-800 bg-slate-900">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-2 lg:gap-16 lg:py-20">
            <div>
              <h2 className="text-balance text-3xl font-black tracking-tight text-white sm:text-4xl">
                Same product, smaller pack
              </h2>
              <p className="mt-4 max-w-md leading-relaxed text-slate-300">
                Sometimes the price hardly changes but you get less. This is called shrinkflation, and it's easy to miss.
                These packs all got smaller between DTI's January 2024 and February 2026 price lists.
              </p>
              <div className="mt-8 flex items-center gap-5">
                <ShrunkPack pack={packFor({ name: COFFEE.name, category: "Coffee 3-in-1" })} ratio={COFFEE.after.size / COFFEE.before.size} size={120} />
                <p className="text-sm leading-relaxed text-slate-300">
                  One 3-in-1 coffee sachet went from {COFFEE.before.size}g to {COFFEE.after.size}g. The dashed line shows the old size.
                </p>
              </div>
            </div>
            <ul className="divide-y divide-slate-800">
              {SHRINK_EXAMPLES.map((item) => (
                <ShrinkRow key={item.name} item={item} />
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-6 px-5 py-16 lg:py-20">
          <h2 className="text-3xl font-black tracking-tight text-white sm:text-4xl">How it works</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t-4 border-emerald-500 pt-4">
                <h3 className="text-lg font-bold text-white">
                  {i + 1}. {step.title}
                </h3>
                <p className="mt-2 leading-relaxed text-slate-300">{step.text}</p>
              </li>
            ))}
          </ol>

          <div className="mt-14 max-w-2xl">
            <h2 className="text-xl font-bold text-white">Why do some products have no suggested price?</h2>
            <p className="mt-2 leading-relaxed text-slate-300">
              DTI only sets suggested prices for certain basic goods, such as sardines, milk, coffee, noodles and soap.
              Other products, like snacks, are still fine to buy. We show their store price, but we don't call it fair or
              overpriced.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800">
        <div className="mx-auto max-w-6xl space-y-2 px-5 py-8 text-sm leading-relaxed text-slate-400">
          <p>
            Suggested prices come from the{" "}
            <a
              href="https://www.dti.gov.ph/dti-consumer-space/dti-latest-srps-basic-necessities-prime-commodities"
              target="_blank"
              rel="noreferrer"
              className={`text-slate-200 underline underline-offset-2 hover:text-white ${focusRing}`}
            >
              DTI price list effective May 11, 2026
            </a>
            .
          </p>
          <p>ShelfMon is short for Shelf Monitor. It's a student project and isn't affiliated with DTI or SM Markets.</p>
        </div>
      </footer>
    </div>
  );
}
