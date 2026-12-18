// A rough "is this day too much?" check. It uses straight-line distances between
// the stops that have coordinates, so it is an estimate, not a route.

export type LoadStop = { lat?: number | null; lng?: number | null };
export type DayLoad = {
  stops: number;
  mappedStops: number;
  /** Straight-line kilometres between consecutive mapped stops. */
  km: number;
  /** Rough travel time, assuming an average of 25 km/h door to door in and between towns. */
  travelMinutes: number;
  warning: string;
};

const EARTH_KM = 6371;
const AVERAGE_KMH = 25;
const MAX_STOPS = 6;
const MAX_TRAVEL_MINUTES = 180;

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function isMapped(stop: LoadStop): stop is { lat: number; lng: number } {
  return typeof stop.lat === "number" && typeof stop.lng === "number" && Number.isFinite(stop.lat) && Number.isFinite(stop.lng);
}

export function dayLoad(activities: readonly unknown[]): DayLoad {
  const stops = activities.filter((item): item is LoadStop => typeof item === "object" && item !== null);
  const mapped = stops.filter(isMapped);
  let km = 0;
  for (let i = 1; i < mapped.length; i += 1) km += haversineKm(mapped[i - 1], mapped[i]);
  const travelMinutes = Math.round((km / AVERAGE_KMH) * 60);

  let warning = "";
  if (mapped.length >= 2 && travelMinutes > MAX_TRAVEL_MINUTES) {
    warning = `About ${Math.round(travelMinutes / 60 * 10) / 10} hours of travel between stops. Consider moving something to another day.`;
  } else if (activities.length > MAX_STOPS) {
    warning = `${activities.length} activities in one day is a lot. Consider dropping one or two.`;
  }
  return { stops: activities.length, mappedStops: mapped.length, km: Math.round(km * 10) / 10, travelMinutes, warning };
}
