import "server-only";
import { previewDateRange } from "@/lib/shareDates";

export { previewDateRange };

/** What a link preview may show. Deliberately small: title, place, length, dates. Never the itinerary. */
export type SharedTripPreview = {
  title: string;
  destination: string;
  duration: string | null;
  travellers: number | null;
  startDate: string | null;
  endDate: string | null;
};

const TOKEN_FORMAT = /^[A-Za-z0-9_-]{22,64}$/;
/** Chat apps give up on a preview after a few seconds, and the free backend can be asleep. */
const TIMEOUT_MS = 4000;

function apiBase(): string | null {
  const base = process.env.VOYAGE_API_URL ?? process.env.NEXT_PUBLIC_VOYAGE_API_URL;
  return base ? base.replace(/\/$/, "") : null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, max) : null;
}

/** Returns the preview for a valid share token, or null for anything else (bad token, backend asleep, link turned off). */
export async function getSharedTripPreview(token: string): Promise<SharedTripPreview | null> {
  const base = apiBase();
  if (!base || !TOKEN_FORMAT.test(token)) return null;
  try {
    const response = await fetch(`${base}/api/v1/shared/${encodeURIComponent(token)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { trip?: Record<string, unknown> };
    const trip = payload.trip;
    if (!trip) return null;
    const title = text(trip.title, 90);
    const destination = text(trip.destination, 60);
    if (!title || !destination) return null;
    return {
      title,
      destination,
      duration: text(trip.duration, 30),
      travellers: typeof trip.travellers === "number" && trip.travellers > 0 ? trip.travellers : null,
      startDate: text(trip.start_date, 10),
      endDate: text(trip.end_date, 10),
    };
  } catch {
    return null;
  }
}
