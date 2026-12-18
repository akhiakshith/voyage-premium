// Hand-written planning guidance for each curated destination. These are rough, general figures
// (not live data): months are when the weather and crowds are usually kind, days are a comfortable
// stay, and the budget is a mid-range day per person in rupees, excluding flights to get there.
export type DestinationFacts = {
  /** Months (1 = January) that are usually a good time to go. */
  months: number[];
  /** Comfortable length of stay, e.g. "3–4". */
  days: string;
  /** Rough mid-range spend per person per day in INR, [low, high], without flights. */
  budget: [number, number];
};

export const destinationFacts: Record<string, DestinationFacts> = {
  "amalfi-coast": { months: [4, 5, 6, 9, 10], days: "4–5", budget: [12000, 22000] },
  kyoto: { months: [3, 4, 10, 11], days: "3–4", budget: [8000, 15000] },
  "bora-bora": { months: [5, 6, 7, 8, 9, 10], days: "5–7", budget: [30000, 60000] },
  santorini: { months: [5, 6, 9, 10], days: "3–4", budget: [12000, 25000] },
  "swiss-alps": { months: [6, 7, 8, 9], days: "5–6", budget: [18000, 32000] },
  bali: { months: [4, 5, 6, 7, 8, 9, 10], days: "5–7", budget: [5000, 10000] },
  kamikochi: { months: [5, 6, 7, 8, 9, 10], days: "1–2", budget: [8000, 14000] },
  lisbon: { months: [3, 4, 5, 6, 9, 10], days: "3–4", budget: [7000, 13000] },
  jaipur: { months: [10, 11, 12, 1, 2, 3], days: "2–3", budget: [3000, 7000] },
  "kerala-backwaters": { months: [9, 10, 11, 12, 1, 2, 3], days: "3–4", budget: [3500, 8000] },
  ladakh: { months: [6, 7, 8, 9], days: "6–8", budget: [3500, 7000] },
  goa: { months: [11, 12, 1, 2], days: "3–5", budget: [3000, 8000] },
  rishikesh: { months: [2, 3, 4, 9, 10, 11], days: "2–3", budget: [2000, 5000] },
  udaipur: { months: [10, 11, 12, 1, 2, 3], days: "2–3", budget: [3000, 8000] },
  hampi: { months: [10, 11, 12, 1, 2], days: "2", budget: [2000, 4500] },
  varanasi: { months: [10, 11, 12, 1, 2, 3], days: "2–3", budget: [2000, 5000] },
  munnar: { months: [9, 10, 11, 12, 1, 2, 3], days: "2–3", budget: [2500, 6000] },
  "andaman-islands": { months: [10, 11, 12, 1, 2, 3, 4, 5], days: "5–6", budget: [5000, 12000] },
  darjeeling: { months: [3, 4, 5, 10, 11], days: "3–4", budget: [3000, 6500] },
  meghalaya: { months: [10, 11, 12, 1, 2, 3, 4], days: "4–5", budget: [3000, 6500] },
  coorg: { months: [10, 11, 12, 1, 2, 3], days: "2–3", budget: [3000, 7000] },
  pondicherry: { months: [10, 11, 12, 1, 2, 3], days: "2–3", budget: [3000, 7000] },
  "spiti-valley": { months: [6, 7, 8, 9], days: "6–8", budget: [3500, 6500] },
  amritsar: { months: [10, 11, 12, 1, 2, 3], days: "2", budget: [2000, 4500] },
  bangkok: { months: [11, 12, 1, 2], days: "3–4", budget: [4000, 9000] },
  hanoi: { months: [3, 4, 9, 10, 11], days: "3–4", budget: [3500, 7000] },
  "ha-long-bay": { months: [3, 4, 10, 11], days: "2", budget: [5000, 10000] },
  marrakech: { months: [3, 4, 5, 10, 11], days: "3–4", budget: [5000, 10000] },
  "cape-town": { months: [11, 12, 1, 2, 3], days: "4–6", budget: [6000, 12000] },
  "iceland-ring-road": { months: [6, 7, 8], days: "7–10", budget: [20000, 35000] },
  dolomites: { months: [6, 7, 8, 9], days: "4–6", budget: [12000, 22000] },
  barcelona: { months: [4, 5, 6, 9, 10], days: "3–4", budget: [8000, 15000] },
  istanbul: { months: [4, 5, 6, 9, 10, 11], days: "3–4", budget: [5000, 10000] },
  maldives: { months: [11, 12, 1, 2, 3, 4], days: "4–5", budget: [25000, 60000] },
  patagonia: { months: [11, 12, 1, 2, 3], days: "8–10", budget: [10000, 20000] },
};

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTH_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "Oct–Mar" style label; handles runs that wrap around the new year. */
export function formatMonths(months: number[]): string {
  const set = new Set(months);
  const runs: string[] = [];
  const visited = new Set<number>();
  for (let m = 1; m <= 12; m++) {
    if (!set.has(m) || visited.has(m)) continue;
    // start a run only at its first month (previous month not in set, wrapping around)
    const prev = m === 1 ? 12 : m - 1;
    if (set.has(prev) && set.size < 12) continue;
    let end = m;
    visited.add(m);
    while (set.has(end === 12 ? 1 : end + 1) && !visited.has(end === 12 ? 1 : end + 1)) {
      end = end === 12 ? 1 : end + 1;
      visited.add(end);
    }
    runs.push(end === m ? MONTH_NAMES[m - 1] : `${MONTH_NAMES[m - 1]}–${MONTH_NAMES[end - 1]}`);
  }
  return runs.join(", ");
}

export function formatInr(value: number): string {
  return value >= 1000 ? `₹${Number((value / 1000).toFixed(1))}k` : `₹${value}`;
}

export function formatBudget([low, high]: [number, number]): string {
  return `${formatInr(low)}–${formatInr(high)}`;
}
