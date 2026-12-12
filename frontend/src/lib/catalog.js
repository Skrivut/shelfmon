import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

let loaded = null;

/** The whole catalog is small, so it's fetched once and searched in the browser. */
export function useCatalog() {
  const [products, setProducts] = useState(loaded);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    api
      .getCatalog()
      .then((data) => {
        loaded = data;
        setProducts(data);
      })
      .catch(setError);
  }, []);

  useEffect(() => {
    if (!loaded) load();
  }, [load]);

  return { products, error, retry: load };
}

const plain = (text) => text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9.]+/g, " ").trim();

/** Every typed word must appear somewhere in the product's name, category or size. */
export function searchProducts(products, query) {
  const words = plain(query).split(" ").filter(Boolean);
  if (!words.length) return products;
  return products.filter((p) => {
    const text = plain(`${p.name} ${p.variant} ${p.category} ${p.size}`);
    return words.every((word) => text.includes(word));
  });
}
