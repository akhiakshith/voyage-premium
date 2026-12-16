// Itemised budget from the plan itself: every activity, night and day of local
// transport carries a group cost, so the total can be added up and checked
// against the traveller's budget instead of trusting one AI number.

type CostDay = {
  activities: (string | { estimatedCost?: string })[];
  stayCost?: string;
  transportCost?: string;
};

export type BudgetBreakdown = {
  stays: number;
  activities: number;
  transport: number;
  buffer: number;
  total: number;
  budget: number | null;
  difference: number | null; // positive = left over, negative = over budget
  status: "within" | "tight" | "over" | "unknown";
  itemised: boolean; // false for older plans without per-night costs
};

export const BUFFER_RATE = 0.1;

function amount(value: unknown): number {
  const text = String(value ?? "").replace(/,/g, "");
  const match = text.match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

export function computeBudget(days: CostDay[], userBudget: string): BudgetBreakdown {
  let stays = 0;
  let activities = 0;
  let transport = 0;
  let itemised = false;
  for (const day of days) {
    if (day.stayCost !== undefined && day.stayCost !== "") itemised = true;
    stays += amount(day.stayCost);
    transport += amount(day.transportCost);
    for (const activity of day.activities) {
      if (typeof activity !== "string") activities += amount(activity.estimatedCost);
    }
  }
  const subtotal = stays + activities + transport;
  const buffer = Math.round(subtotal * BUFFER_RATE);
  const total = subtotal + buffer;
  const budgetValue = amount(userBudget);
  const budget = budgetValue > 0 ? budgetValue : null;
  const difference = budget === null ? null : budget - total;
  const status: BudgetBreakdown["status"] =
    budget === null || total === 0 ? "unknown" : total > budget ? "over" : total > budget * 0.9 ? "tight" : "within";
  return { stays, activities, transport, buffer, total, budget, difference, status, itemised };
}
