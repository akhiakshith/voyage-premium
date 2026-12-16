// Pure helpers for the Plan page. Kept framework-free so they can be unit tested
// with `node --test` (see intent.test.ts).

const NOT_A_PLACE = new Set([
  "a", "an", "the", "my", "our", "your", "this", "that", "me", "home", "front",
  "between", "there", "here", "budget", "style", "mind", "total", "advance",
  "december", "january", "february", "march", "april", "may", "june", "july",
  "august", "september", "october", "november", "summer", "winter", "spring",
  "autumn", "monsoon", "peace", "comfort", "luxury",
  // verbs and generic scenery that follow "to"/"in" without naming a place
  "relax", "go", "travel", "see", "visit", "unwind", "chill", "enjoy", "celebrate",
  "spend", "stay", "eat", "experience", "do", "get", "take", "have", "be", "rest",
  "explore", "discover", "somewhere", "anywhere", "some", "any", "mountains", "hills",
  "beaches", "beach", "islands", "island", "coast", "countryside", "snow", "nature",
  "style", "person", "total", "april",
]);

// Descriptive words that commonly precede "trip"/"getaway" but are not places.
const GENERIC_TRIP_WORDS = new Set([
  "plan", "snow", "beach", "island", "mountain", "hill", "family", "road", "weekend",
  "food", "solo", "romantic", "adventure", "city", "ski", "desert", "wildlife", "culture",
  "cultural", "friends", "budget", "luxury", "winter", "summer", "spring", "autumn",
  "monsoon", "business", "work", "girls", "boys", "couple", "honeymoon", "relaxing",
  "relaxed", "quick", "short", "long", "day", "week", "trek", "trekking", "nature",
  "spiritual", "pilgrimage", "shopping", "party", "backpacking", "train", "cruise",
  "safari", "dream", "perfect", "cheap", "great", "fun", "birthday", "anniversary",
]);

/**
 * True when the request names a specific place ("…trip to Kyoto", "a week in
 * Lisbon", "Japan trip"), so VOYAGE should plan it directly instead of
 * suggesting alternative destinations.
 */
export function hasNamedDestination(text: string): boolean {
  const pattern = /\b(?:to|in|around|near|at|visit|visiting|explore|exploring)\s+([A-Za-z][A-Za-z-]*)/gi;
  for (const match of text.matchAll(pattern)) {
    if (!NOT_A_PLACE.has(match[1].toLowerCase())) return true;
  }
  // "Plan a 7-day Japan trip" / "Bali honeymoon": a capitalised word right before a trip noun.
  const before = /\b([A-Z][a-z]{2,})\s+(?:trip|holiday|vacation|getaway|honeymoon|itinerary|tour|escape)\b/g;
  for (const match of text.matchAll(before)) {
    if (!GENERIC_TRIP_WORDS.has(match[1].toLowerCase())) return true;
  }
  return false;
}

/** Inclusive number of calendar days between two YYYY-MM-DD dates, or null. */
export function inclusiveDays(start: string, end: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return null;
  return Math.round((endMs - startMs) / 86_400_000) + 1;
}

export function daysLabel(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

/** Escapes text for HTML strings handed to Leaflet popups. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return typeof lat === "number" && typeof lng === "number"
    && Number.isFinite(lat) && Number.isFinite(lng)
    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}
