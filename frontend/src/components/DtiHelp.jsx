import React from "react";
import { titleOf } from "../lib/catalog";
import { monthYear } from "../lib/prices";
import { focusRing } from "./ui";

// Checked on dti.gov.ph on December 14, 2026.
export const DTI_LIST = "https://www.dti.gov.ph/dti-consumer-space/dti-latest-srps-basic-necessities-prime-commodities";
const DTI_COMPLAINTS = "https://www.dti.gov.ph/dti-consumer-space/dti-complaints";

const link = `rounded font-semibold text-good underline underline-offset-4 hover:text-ink ${focusRing}`;

/** Says which DTI price list a suggested price comes from. Shows nothing when DTI has no price. */
export function DtiSource({ product, className = "" }) {
  const newest = product.history?.[product.history.length - 1];
  if (product.srp == null || !newest) return null;
  return (
    <p className={`text-sm leading-relaxed text-muted ${className}`}>
      Based on DTI's {monthYear(newest.list)} price list{product.area && ` for ${product.area}`}.{" "}
      <a href={DTI_LIST} target="_blank" rel="noreferrer" className={link}>See DTI's list</a>
    </p>
  );
}

/** Steps for a price above DTI's. It never says the store did something wrong, because we can't know that. */
export function WhatToDo({ product }) {
  const steps = [
    ["Check the tag again.", `Make sure the price is for ${titleOf(product, product.size)}.`],
    ["Ask the store.", "The tag may be old or on the wrong shelf."],
    ["Compare.", "Try another brand or store."],
    [
      "Tell DTI if it still looks too high.",
      <>
        Call <a href="tel:1384" className={link}>1-384</a>, daily from 8 AM to 5 PM except holidays, or{" "}
        <a href={DTI_COMPLAINTS} target="_blank" rel="noreferrer" className={link}>file a complaint on DTI's website</a>.
      </>,
    ],
  ];
  return (
    <section className="rounded-xl border border-line bg-card p-5 text-left">
      <h2 className="text-lg font-bold text-ink">What can I do?</h2>
      <ol className="mt-3 space-y-3">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3 leading-relaxed">
            <span aria-hidden="true" className="w-4 shrink-0 font-black text-good">{i + 1}</span>
            <span className="min-w-0 text-soft"><span className="font-semibold text-ink">{title}</span> {text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm leading-relaxed text-muted">
        DTI's price is a suggestion, so a higher price doesn't always mean the store did something wrong.
      </p>
    </section>
  );
}
