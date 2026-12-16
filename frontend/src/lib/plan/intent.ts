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

const WORD_NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

/** Party size stated in free text ("for 5 people", "two adults", "solo", "honeymoon"), or null. */
export function travellersFromText(text: string): number | null {
  const lower = text.toLowerCase();
  const match = lower.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:people|persons|travell?ers|adults|friends|pax|of us|guests)\b/);
  if (match) {
    const value = WORD_NUMBERS[match[1]] ?? Number(match[1]);
    return value >= 1 && value <= 50 ? value : null;
  }
  if (/\b(?:solo|by myself|alone|just me)\b/.test(lower)) return 1;
  if (/\b(?:couple|honeymoon|my (?:wife|husband|partner|girlfriend|boyfriend) and i|two of us)\b/.test(lower)) return 2;
  return null;
}

/** Total budget stated in free text ("under ₹10 lakh", "budget 2.5L", "$3,000", "50k"), as a plain number, or null. */
export function budgetFromText(text: string): number | null {
  const match = text.match(/(?:₹|rs\.?|inr|\$|usd|€|eur|£|gbp|budget(?: of| is)?|under|within|around|max(?:imum)?)\s*([\d][\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|k\b|thousand|crore|cr\b)?/i);
  if (!match) return null;
  const base = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(base) || base <= 0) return null;
  const unit = (match[2] ?? "").toLowerCase();
  const multiplier = /^(lakhs?|lacs?|l)$/.test(unit) ? 100_000 : /^(k|thousand)$/.test(unit) ? 1_000 : /^(crore|cr)$/.test(unit) ? 10_000_000 : 1;
  const value = Math.round(base * multiplier);
  return value >= 100 ? value : null;
}

/** Trip length stated in free text ("3-day", "a 10 day trip", "2 weeks"), mirroring the API's rule. */
export function durationFromText(text: string): number | null {
  const days = text.match(/\b(\d{1,2})\s*[- ]?days?\b/i);
  if (days) return Number(days[1]);
  const weeks = text.match(/\b(\d{1,2})\s*[- ]?weeks?\b/i);
  return weeks ? Number(weeks[1]) * 7 : null;
}
