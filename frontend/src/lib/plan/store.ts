// Plans kept on this device, so people can keep several plans open as tabs,
// compare them, and carry a plan into Stays, Explore and Maps without signing in.
// Saving to the account (Trips) is separate and still needs sign-in.

export type PlanActivity = {
  period: "morning" | "afternoon" | "evening" | "flexible";
  time: string;
  title: string;
  description: string;
  duration: string;
  estimatedCost: string;
  localTip: string;
  /** One short line on why this suits the traveller. Older plans do not have it. */
  why?: string;
  lat?: number | null;
  lng?: number | null;
};

export type PlanDay = {
  day: string;
  location: string;
  title: string;
  activities: (string | PlanActivity)[];
  transport: string;
  stay: string;
  stayCost?: string;
  transportCost?: string;
};

export type PlanTrip = {
  title: string;
  destination: string;
  overview: string;
  duration: string;
  estimatedBudget: string;
  currency: string;
  cities: { name: string; days: string; description: string; highlights: string[] }[];
  dailyItinerary: PlanDay[];
  practicalNotes: string[];
};

export type PlanInputs = {
  prompt: string;
  travellers: string;
  budget: string;
  currency: string;
  duration: string;
  startDate: string;
  endDate: string;
  arrivalTime: string;
  departureTime: string;
  departureCity: string;
  ageGroup: string;
  ageGroups: string;
};

export type SavedPlan = {
  id: string;
  createdAt: string;
  updatedAt: string;
  trip: PlanTrip;
  inputs: PlanInputs;
  messages: { role: "user" | "assistant"; content: string }[];
  savedToAccount?: boolean;
  /** The account trip this plan was saved as, once saved (used for share links). */
  tripId?: string;
};

const KEY = "voyage-plans-v1";
const ACTIVE_KEY = "voyage-active-plan";
export const MAX_PLANS = 12;
const CHANGE_EVENT = "voyage:plans-changed";

function read(): SavedPlan[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((p): p is SavedPlan => Boolean(p && typeof p === "object" && "id" in p && "trip" in p))
      : [];
  } catch {
    return [];
  }
}

function write(plans: SavedPlan[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(plans.slice(0, MAX_PLANS)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage full or blocked: plans stay in memory for this visit.
  }
}

/** Raw stored value; changes whenever plans change. For useSyncExternalStore. */
export function plansSnapshot(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parsePlans(raw: string): SavedPlan[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed
          .filter((p): p is SavedPlan => Boolean(p && typeof p === "object" && "id" in p && "trip" in p))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
  } catch {
    return [];
  }
}

export function listPlans(): SavedPlan[] {
  return read().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getPlan(id: string | null | undefined): SavedPlan | null {
  if (!id) return null;
  return read().find((plan) => plan.id === id) ?? null;
}

export function newPlanId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function upsertPlan(plan: SavedPlan) {
  const others = read().filter((item) => item.id !== plan.id);
  write([{ ...plan, updatedAt: new Date().toISOString() }, ...others]);
  setActivePlanId(plan.id);
}

export function deletePlan(id: string) {
  write(read().filter((plan) => plan.id !== id));
  if (getActivePlanId() === id) setActivePlanId(null);
}

export function getActivePlanId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActivePlanId(id: string | null) {
  try {
    if (id) window.localStorage.setItem(ACTIVE_KEY, id);
    else window.localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // ignore
  }
}

/** Subscribe to changes made in this tab or another tab. Returns an unsubscribe function. */
export function onPlansChanged(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) callback();
  };
  window.addEventListener(CHANGE_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

/** The plan a page should use: ?plan=<id> if valid, otherwise none. */
export function planFromLocation(): SavedPlan | null {
  try {
    const id = new URLSearchParams(window.location.search).get("plan");
    return getPlan(id);
  } catch {
    return null;
  }
}

export function travellerCount(value: string): number {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 30) : 2;
}

export function planActivities(trip: PlanTrip) {
  return trip.dailyItinerary.flatMap((day, dayIndex) =>
    day.activities
      .filter((a): a is PlanActivity => typeof a !== "string")
      .map((activity) => ({ ...activity, dayIndex, dayLabel: day.day, location: day.location })),
  );
}
