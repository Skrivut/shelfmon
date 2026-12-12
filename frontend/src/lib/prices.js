export const peso = (n) => `₱${n.toFixed(2)}`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-05" or "2026-05-11" becomes "May 2026". */
export const monthYear = (text) => `${MONTHS[Number(text.slice(5, 7)) - 1]} ${text.slice(0, 4)}`;

/** Under half of DTI's price is more likely a mistake than a bargain, so we don't call it fair. */
export const tooLow = (price, srp) => price < srp / 2;

/** Judge a typed shelf price against the DTI suggested price (null when DTI has none). */
export function judge(text, srp) {
  const price = /^\d+(\.\d*)?$/.test(text.trim()) ? Number(text) : NaN;
  if (!(price > 0)) {
    return { status: "unknown", title: "Enter a price", detail: "Type the price you see on the shelf.", tone: "text-slate-200" };
  }
  if (srp === null) {
    return {
      status: "unknown",
      title: "No DTI price to compare",
      detail: "DTI doesn't set a suggested price for this one, so we can't call it fair or overpriced.",
      tone: "text-slate-200",
    };
  }
  const diff = Math.round((price - srp) * 100) / 100;
  if (diff > 0) {
    return { status: "above", title: `${peso(diff)} above the suggested price`, detail: "You may want to check another brand or store first.", tone: "text-amber-300" };
  }
  if (tooLow(price, srp)) {
    return {
      status: "unknown",
      title: "That's unusually low",
      detail: `It's ${peso(-diff)} below the suggested price. Check the price, pack size and expiry date.`,
      tone: "text-slate-200",
    };
  }
  return {
    status: "fair",
    title: "Fair price",
    detail: diff === 0 ? "It matches the suggested price." : `It's ${peso(-diff)} below the suggested price.`,
    tone: "text-emerald-300",
  };
}
