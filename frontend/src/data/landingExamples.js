// Real figures from backend/data/dti_srp_history.csv (DTI bulletin effective 11 May 2026)
// and backend/data/sm_markets_prices.csv. `startPrice` is only the number the checker opens with.

export const CHECK_PRODUCTS = [
  {
    id: "DTI092",
    name: "Argentina Corned Beef",
    category: "Corned beef",
    shortName: "Corned beef",
    size: "150g",
    srp: 36.75,
    startPrice: 39,
  },
  {
    id: "DTI193",
    name: "Bear Brand Powdered Milk",
    category: "Powdered milk",
    shortName: "Powdered milk",
    size: "135g",
    srp: 50,
    startPrice: 50,
  },
  {
    id: "DTI075",
    name: "Nescafe Original 3-in-1",
    category: "Coffee 3-in-1",
    shortName: "3-in-1 coffee",
    size: "20g",
    srp: 7.75,
    startPrice: 7.5,
  },
  {
    id: "SM002",
    name: "Boy Bawang Cornick",
    category: "Snacks",
    shortName: "Boy Bawang",
    size: "",
    srp: null,
    startPrice: 22.5,
  },
];

export const SHRINK_EXAMPLES = [
  { id: "DTI221", name: "Safeguard Pure White", category: "Toilet soap", unit: "g", before: { size: 130, srp: 49 }, after: { size: 119, srp: 49 } },
  { id: "DTI115", name: "Angel Filled Milk", category: "Evaporated milk", unit: "mL", before: { size: 410, srp: 44 }, after: { size: 370, srp: 48 } },
  { id: "DTI075", name: "Nescafe Original 3-in-1", category: "Coffee 3-in-1", unit: "g", before: { size: 28, srp: 7.25 }, after: { size: 20, srp: 7.75 } },
];
