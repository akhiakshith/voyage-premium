// Outbound search links built from a plan. These open real availability on
// established sites; VOYAGE does not claim prices or availability itself.

type StaySearch = {
  place: string;
  checkin?: string; // YYYY-MM-DD
  checkout?: string;
  adults: number;
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function bookingSearchUrl({ place, checkin, checkout, adults }: StaySearch): string {
  const url = new URL("https://www.booking.com/searchresults.html");
  url.searchParams.set("ss", place);
  url.searchParams.set("group_adults", String(Math.max(1, adults)));
  url.searchParams.set("no_rooms", String(Math.max(1, Math.ceil(adults / 2))));
  if (checkin && checkout && ISO.test(checkin) && ISO.test(checkout)) {
    url.searchParams.set("checkin", checkin);
    url.searchParams.set("checkout", checkout);
  }
  return url.toString();
}

export function googleHotelsUrl(place: string): string {
  return `https://www.google.com/travel/hotels?q=${encodeURIComponent(`hotels in ${place}`)}`;
}

export function googleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Add days to a YYYY-MM-DD date (UTC), returning YYYY-MM-DD, or "" if invalid. */
export function addDays(date: string, days: number): string {
  if (!ISO.test(date)) return "";
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/**
 * Group consecutive itinerary days by where the traveller sleeps, so Stays can
 * offer one search per base: e.g. nights 1–2 in Gion, night 3 near Kyoto Station.
 */
export function stayBases(
  days: { stay: string; location: string }[],
  startDate: string,
): { area: string; location: string; nights: number; checkin: string; checkout: string; dayNumbers: number[] }[] {
  const bases: { area: string; location: string; nights: number; checkin: string; checkout: string; dayNumbers: number[] }[] = [];
  // The last day is departure: no night is needed for it unless it is a 1-day trip.
  const nightsDays = days.length > 1 ? days.slice(0, -1) : days;
  nightsDays.forEach((day, index) => {
    const area = (day.stay || day.location || "").split(/[.;]/)[0].trim().slice(0, 120) || day.location;
    const previous = bases[bases.length - 1];
    const sameBase = previous && previous.area.toLowerCase() === area.toLowerCase();
    if (sameBase) {
      previous.nights += 1;
      previous.dayNumbers.push(index + 1);
      previous.checkout = addDays(startDate, index + 1);
    } else {
      bases.push({
        area,
        location: day.location,
        nights: 1,
        checkin: addDays(startDate, index),
        checkout: addDays(startDate, index + 1),
        dayNumbers: [index + 1],
      });
    }
  });
  return bases;
}

// ---- Getting there: flights, trains and buses -------------------------------
// These open the provider's own search with your route filled in. VOYAGE does
// not show prices or availability itself.

export const ORIGINS = [
  { name: "Delhi", code: "DEL" },
  { name: "Mumbai", code: "BOM" },
  { name: "Bengaluru", code: "BLR" },
  { name: "Chennai", code: "MAA" },
  { name: "Hyderabad", code: "HYD" },
  { name: "Kolkata", code: "CCU" },
  { name: "Pune", code: "PNQ" },
  { name: "Ahmedabad", code: "AMD" },
  { name: "Kochi", code: "COK" },
  { name: "Goa", code: "GOI" },
] as const;

/** Skyscanner dates are yymmdd in the path. Returns "" for anything that is not YYYY-MM-DD. */
function skyscannerDate(date?: string): string {
  return date && ISO.test(date) ? date.slice(2).replace(/-/g, "") : "";
}

export function skyscannerFlightsUrl(opts: { from: string; to: string; date?: string; adults: number }): string {
  const from = opts.from.trim().toLowerCase();
  const to = opts.to.trim().toLowerCase();
  const day = skyscannerDate(opts.date);
  const url = new URL(`https://www.skyscanner.co.in/transport/flights/${encodeURIComponent(from)}/${encodeURIComponent(to)}/${day ? `${day}/` : ""}`);
  url.searchParams.set("adultsv2", String(Math.max(1, opts.adults)));
  return url.toString();
}

export function googleFlightsUrl(opts: { from: string; to: string; date?: string }): string {
  const when = opts.date && ISO.test(opts.date) ? ` on ${opts.date}` : "";
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights to ${opts.to} from ${opts.from}${when}`)}`;
}

export function rome2rioUrl(from: string, to: string): string {
  return `https://www.rome2rio.com/map/${encodeURIComponent(from)}/${encodeURIComponent(to)}`;
}

export const IRCTC_TRAIN_SEARCH_URL = "https://www.irctc.co.in/nget/train-search";

export type TravelMode = "driving" | "transit" | "walking" | "bicycling";

/** Google Maps directions between two places for one mode of travel. */
export function googleMapsDirectionsUrl(origin: string, destination: string, mode: TravelMode): string {
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("origin", origin);
  url.searchParams.set("destination", destination);
  url.searchParams.set("travelmode", mode);
  return url.toString();
}

/** redBus route page for Indian bus travel, e.g. /bus-tickets/delhi-to-jaipur. */
export function redbusUrl(from: string, to: string): string {
  const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `https://www.redbus.in/bus-tickets/${slug(from)}-to-${slug(to)}`;
}
