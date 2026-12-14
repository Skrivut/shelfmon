import React, { useState } from "react";
import { CHECK_PRODUCTS } from "../data/landingExamples";
import PriceChecker from "./PriceChecker";

export default function PriceTryout() {
  const [product, setProduct] = useState(CHECK_PRODUCTS[0]);

  return (
    <section aria-label="Try a price check" className="w-full">
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Choose a product">
        {CHECK_PRODUCTS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === product.id}
            onClick={() => setProduct(p)}
            className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-good ${
              p.id === product.id
                ? "border-good bg-tint text-good"
                : "border-edge text-soft hover:border-muted"
            }`}
          >
            {p.shortName}
          </button>
        ))}
      </div>
      <PriceChecker key={product.id} {...product} showCategory={false} />
    </section>
  );
}
