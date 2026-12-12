export const REASONS = {
  price: "The price is wrong",
  product: "Wrong product or size",
  store: "Wrong store",
  not_real: "Not a real price",
};

export const SOURCES = { camera: "Camera", gallery: "Gallery photo", typed: "Typed in" };

export const shortDate = (iso) =>
  new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });

/** "150g, pack of 6" */
export const packText = ({ size, pieces }) => [size, pieces > 1 && `pack of ${pieces}`].filter(Boolean).join(", ");
