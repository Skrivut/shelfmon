import React from "react";
import { Link } from "react-router-dom";
import PriceTryout from "../components/PriceTryout";
import { focusRing } from "../components/ui";

const STEPS = [
  { title: "Read the tag", text: "We find the price tag in your photo and turn it into text. This happens on your device.", method: "Image processing and Tesseract OCR" },
  { title: "Find the product", text: "We match the name with our product list, even if a letter was misread.", method: "TF-IDF and cosine similarity" },
  { title: "Compare the price", text: "A price is fair if it's at or below DTI's suggested price for the same size. We also check if the pack got smaller.", method: "Rules" },
  { title: "Catch odd prices", text: "We compare the price per gram or mL with known prices to catch mistakes and fake prices.", method: "Isolation Forest, Z-score and IQR" },
  { title: "Review it", text: "Other shoppers only see a shelf price after a store owner or admin approves it.", method: "A person" },
];

const link = `rounded text-ink underline underline-offset-4 hover:text-good ${focusRing}`;

export default function HowPage() {
  return (
    <div className="max-w-3xl">
      <h1 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">How it works</h1>
      <ol className="mt-6 divide-y divide-line border-y border-line">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4 py-4">
            <span aria-hidden="true" className="w-6 shrink-0 text-2xl font-black leading-tight text-good">{i + 1}</span>
            <div>
              <h2 className="text-lg font-bold text-ink">{step.title}</h2>
              <p className="mt-0.5 leading-relaxed text-soft">{step.text}</p>
              <p className="mt-1 text-sm text-muted">Method: {step.method}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 leading-relaxed text-soft">
        We also trained a model to estimate prices, but a simple average did better, so the app doesn't use it.{" "}
        <Link to="/model" className={link}>See the training results</Link>
      </p>

      <section className="mt-12">
        <h2 className="text-2xl font-bold tracking-tight text-ink">Try a price check</h2>
        <p className="mt-1 leading-relaxed text-soft">Change the price on the tag to see what happens. Nothing is saved.</p>
        <div className="mt-5 max-w-lg"><PriceTryout /></div>
      </section>

      <section className="mt-12 max-w-2xl">
        <h2 className="text-2xl font-bold tracking-tight text-ink">Why do some products have no suggested price?</h2>
        <p className="mt-2 leading-relaxed text-soft">
          DTI only sets suggested prices for certain basic goods, such as sardines, milk, coffee, noodles and soap. Other products,
          like snacks, are still fine to buy. We show their store price, but we don't call it fair or overpriced.
        </p>
      </section>

      <p className="mt-12 text-sm leading-relaxed text-muted">
        Suggested prices come from the{" "}
        <a href="https://www.dti.gov.ph/dti-consumer-space/dti-latest-srps-basic-necessities-prime-commodities" target="_blank" rel="noreferrer" className={link}>
          DTI price list effective May 11, 2026
        </a>
        . ShelfMon is a student project and isn't affiliated with DTI or SM Markets.
      </p>
    </div>
  );
}
