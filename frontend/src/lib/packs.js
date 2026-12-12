// Picks which packaging drawing (components/PackIcon.jsx) fits a product.

const LOOKS = {
  "Corned beef": { shape: "can", color: "#dc2626", mark: "steak" },
  "Beef loaf": { shape: "can", color: "#ea580c", mark: "loaf" },
  "Meat loaf": { shape: "can", color: "#be185d", mark: "loaf" },
  "Luncheon meat": { shape: "tin", color: "#2563eb", mark: "loaf" },
  "Canned sardines": { shape: "can", color: "#0284c7", mark: "fish" },
  "Condensed milk": { shape: "can", color: "#d97706", mark: "drop" },
  "Evaporated milk": { shape: "can", color: "#2563eb", mark: "drop" },
  "Powdered milk": { shape: "pouch", color: "#ca8a04", mark: "glass" },
  "Fresh milk": { shape: "carton", color: "#0284c7", mark: "glass" },
  "Cultured milk": { shape: "shot", color: "#fde6c8" },
  "Coffee 3-in-1": { shape: "sachet", color: "#92400e", mark: "cup" },
  "Choco malt drink": { shape: "sachet", color: "#15803d", mark: "cup" },
  Seasoning: { shape: "sachet", color: "#b91c1c", mark: "dots" },
  "Instant noodles": { shape: "packet", color: "#ea580c", mark: "noodles" },
  "Dry noodles": { shape: "packet", color: "#ca8a04", mark: "noodles" },
  "Cup noodles": { shape: "cup", color: "#dc2626", mark: "noodles" },
  Snacks: { shape: "snack", color: "#ca8a04", mark: "crackers" },
  Bread: { shape: "bread", color: "#d08a45" },
  "Processed meat": { shape: "sausage", color: "#b91c1c" },
  "Distilled water": { shape: "bottle", color: "#2563eb", mark: "drop" },
  "Purified water": { shape: "bottle", color: "#0891b2", mark: "drop" },
  "Mineral water": { shape: "bottle", color: "#0d9488", mark: "drop" },
  "Soy sauce": { shape: "sauce", color: "#7c3f1d", mark: "drop" },
  Vinegar: { shape: "sauce", color: "#8fae7f", mark: "drop" },
  "Fish sauce (patis)": { shape: "sauce", color: "#c2761b", mark: "fish" },
  Sauces: { shape: "sauce", color: "#b91c1c", mark: "dots" },
  "Condiment set": { shape: "pair", color: "#7c3f1d" },
  "Iodized salt": { shape: "salt", color: "#2563eb" },
  "Rock salt": { shape: "salt", color: "#b45309", mark: "coarse" },
  "Toilet soap": { shape: "soap", color: "#0d9488" },
  "Laundry soap": { shape: "bar", color: "#2563eb", mark: "bubbles" },
  Candles: { shape: "candles", color: "#f1e9d2" },
  Batteries: { shape: "batteries", color: "#475569" },
};

// Anything new, such as a product a shopper added, still gets a plain box.
const OTHER = { shape: "box", color: "#b08457" };

const LIQUIDS = ["bottle", "sauce", "can"];

export function packFor({ name, category, size }) {
  const look = LOOKS[category] || OTHER;
  const text = `${name} ${size || ""}`;
  if (look.shape === "bottle") {
    const liters = /([\d.]+)\s*L\b/.exec(text); // a capital L only, so "500mL" doesn't count
    return liters && Number(liters[1]) >= 4 ? { ...look, shape: "jug" } : look;
  }
  if (LIQUIDS.includes(look.shape) && /\bsachet\b/i.test(text)) return { ...look, shape: "sachet" };
  if (LIQUIDS.includes(look.shape) && /\b(doy|pouch)\b/i.test(text)) return { ...look, shape: "pouch" };
  return look;
}
