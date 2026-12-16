export type VoyageTripContext = {
  trip: {
    title: string;
    destination: string;
    overview: string;
    duration: string;
    estimatedBudget: string;
    currency: string;
    cities: {
      name: string;
      days: string;
      description: string;
      highlights: string[];
    }[];
    dailyItinerary: {
      day: string;
      location: string;
      title: string;
      activities: unknown[];
      transport: string;
      stay: string;
    }[];
    practicalNotes: string[];
  };
  travellers: string;
  budget: string;
  duration: string;
  currency: string;
  startDate: string;
  endDate: string;
  departureCity: string;
};

const KEY = "voyage-active-trip";

export function saveActiveTrip(context: VoyageTripContext) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(context));
  } catch {
    console.warn("VOYAGE could not save the active trip.");
  }
}

export function getActiveTrip(): VoyageTripContext | null {
  if (typeof window === "undefined") return null;
  try {
    const value = sessionStorage.getItem(KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as VoyageTripContext;
    if (!parsed.trip || !parsed.trip.destination) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveTrip() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(KEY);
}
