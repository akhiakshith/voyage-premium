// Turns what the AI read from tickets, bookings or plans into text for the planner.
// The traveller confirms the items first; only ticked items are used.

export type DocumentItem = { kind: string; title: string; when: string; details: string };
export type DocumentResult = {
  summary: string;
  destination: string;
  startDate: string;
  endDate: string;
  items: DocumentItem[];
  notes: string[];
};

/** Matches the backend limits. */
export const MAX_FILES = 4;
export const MAX_IMAGES = 3;
export const MAX_PDFS = 2;
export const MAX_TEXT_CHARS = 30000;
export const MAX_PDF_BYTES = 2_200_000;
/** Total request size kept under the host's body limit (base64 adds about a third). */
export const MAX_TOTAL_BYTES = 3_400_000;

/** The planner takes up to 4000 characters, and the plan should stay the main subject. */
export const MAX_COMPOSED_CHARS = 1800;
/** Changing an existing plan accepts a shorter instruction. */
export const MAX_CHANGE_CHARS = 950;

export type ComposeMode = "new" | "change";

function dateLabel(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? iso
    : parsed.toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

export function describeItem(item: DocumentItem): string {
  const when = item.when ? ` (${item.when})` : "";
  const details = item.details ? `: ${item.details}` : "";
  return `${item.title}${when}${details}`;
}

/** Builds the message the traveller can edit and send. Returns "" when nothing is ticked.
 *  It is one line, because the chat box is a single-line field. */
export function composeFixedPoints(result: DocumentResult, selected: ReadonlySet<number>, mode: ComposeMode = "new"): string {
  const limit = mode === "change" ? MAX_CHANGE_CHARS : MAX_COMPOSED_CHARS;
  const items = result.items.filter((_, index) => selected.has(index));
  if (items.length === 0) return "";
  const place = result.destination ? ` to ${result.destination}` : "";
  const dates = result.startDate
    ? ` Dates: ${dateLabel(result.startDate)}${result.endDate && result.endDate !== result.startDate ? ` to ${dateLabel(result.endDate)}` : ""}.`
    : "";
  const notes = result.notes.length ? ` Also: ${result.notes.join("; ")}.` : "";
  const head = mode === "change"
    ? `Change my plan${place} to fit these things I have already arranged, and keep them exactly as they are:`
    : `Plan my trip${place} around these things I have already arranged, and keep them exactly as they are:`;
  const build = (count: number) =>
    `${head} ${items.slice(0, count).map((item, index) => `${index + 1}) ${describeItem(item)}`).join("; ")}.${dates}${notes}`;
  // Drop the last items rather than cutting one in half.
  let count = items.length;
  let text = build(count);
  while (text.length > limit && count > 1) {
    count -= 1;
    text = build(count);
  }
  return text.slice(0, limit);
}

/** Size of a base64 data URL once decoded, roughly. */
export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}
