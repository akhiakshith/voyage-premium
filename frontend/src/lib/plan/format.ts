// Display helpers for planner output. Model costs arrive as strings ("500",
// "1,500 INR", "₹30000-40000", "Free"); show numbers as real money and leave
// anything else exactly as written.

const CURRENCY_SYMBOLS = /[₹$€£¥]|\b(?:INR|USD|EUR|GBP|JPY|Rs\.?)\b/gi;

function toNumber(text: string): number | null {
  const cleaned = text.replace(CURRENCY_SYMBOLS, "").replace(/[,\s]/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

// Indian digit grouping (₹1,20,000) only for rupees; Western grouping otherwise.
const LOCALE_BY_CURRENCY: Record<string, string> = { INR: "en-IN", USD: "en-US", EUR: "en-IE", GBP: "en-GB" };

export function formatMoney(value: unknown, currency: string, locale?: string): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const code = /^[A-Z]{3}$/.test(currency) ? currency : "INR";
  const resolvedLocale = locale ?? LOCALE_BY_CURRENCY[code] ?? "en-US";
  const fmt = (amount: number) =>
    new Intl.NumberFormat(resolvedLocale, { style: "currency", currency: code, maximumFractionDigits: 0 }).format(amount);

  const single = toNumber(text);
  if (single !== null) return single === 0 ? "Free" : fmt(single);

  const range = text.split(/\s*(?:-|–|—|to)\s*/i);
  if (range.length === 2) {
    const [low, high] = range.map(toNumber);
    if (low !== null && high !== null) return `${fmt(low)}–${fmt(high)}`;
  }
  return text;
}

/** True when the budget field holds a usable amount. */
export function hasBudget(value: string): boolean {
  const text = value.trim();
  return Boolean(text) && text !== "To confirm" && toNumber(text) !== null && (toNumber(text) ?? 0) > 0;
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
