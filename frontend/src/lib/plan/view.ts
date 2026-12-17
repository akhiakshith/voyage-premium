// One shape for showing a plan, whether it came from this device, the account,
// or a public share link.
import type { SavedPlan } from "@/lib/plan/store";
import type { SharedTrip, StoredTrip } from "@/lib/supabase/data";
import type { ViewDay } from "@/components/plan/TripView";

export type PlanView = {
  title: string;
  destination: string;
  overview: string;
  days: ViewDay[];
  notes: string[];
  currency: string;
  budget: string | null;
  travellers: number | null;
  startDate: string | null;
  endDate: string | null;
};

type Itinerary = { overview?: string; dailyItinerary?: ViewDay[]; practicalNotes?: string[] };

function fromItinerary(raw: Record<string, unknown> | null | undefined) {
  const it = (raw ?? {}) as Itinerary;
  return {
    overview: typeof it.overview === "string" ? it.overview : "",
    days: Array.isArray(it.dailyItinerary) ? it.dailyItinerary : [],
    notes: Array.isArray(it.practicalNotes) ? it.practicalNotes.filter((n): n is string => typeof n === "string") : [],
  };
}

export function viewFromTrip(trip: StoredTrip | SharedTrip): PlanView {
  return {
    title: trip.title,
    destination: trip.destination,
    ...fromItinerary(trip.itinerary),
    currency: trip.currency || "INR",
    budget: trip.budget,
    travellers: trip.travellers ?? null,
    startDate: trip.start_date,
    endDate: trip.end_date,
  };
}

export function viewFromPlan(plan: SavedPlan): PlanView {
  const count = Number(/\d+/.exec(plan.inputs.travellers)?.[0] ?? "");
  return {
    title: plan.trip.title,
    destination: plan.trip.destination,
    overview: plan.trip.overview,
    days: plan.trip.dailyItinerary as ViewDay[],
    notes: plan.trip.practicalNotes ?? [],
    currency: plan.trip.currency || plan.inputs.currency || "INR",
    budget: plan.trip.estimatedBudget || null,
    travellers: Number.isFinite(count) && count > 0 ? count : null,
    startDate: plan.inputs.startDate || null,
    endDate: plan.inputs.endDate || null,
  };
}
