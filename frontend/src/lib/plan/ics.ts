// Turns a plan into an iCalendar (.ics) file that Google Calendar, Apple
// Calendar and Outlook can import. Times are "floating": 15:30 means 15:30 at
// the destination, whatever time zone the phone is in.

export type IcsActivity = {
  period?: string;
  time?: string;
  title?: string;
  description?: string;
  duration?: string;
  localTip?: string;
};

export type IcsDay = {
  day?: string;
  location?: string;
  title?: string;
  stay?: string;
  activities?: (string | IcsActivity)[];
};

export type IcsPlan = { title: string; destination: string; dailyItinerary: IcsDay[] };

const PERIOD_START: Record<string, number> = { morning: 9 * 60, afternoon: 14 * 60, evening: 19 * 60 };

/** Minutes after midnight for "15:30", "9 am", "7:30 PM", "14:00-16:00"; null when there is no time. */
export function parseStart(time: string | undefined): number | null {
  const match = /(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(time ?? "");
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const suffix = (match[3] ?? "").toLowerCase().replace(/\./g, "");
  if (suffix === "pm" && hour < 12) hour += 12;
  if (suffix === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

/** End of a "14:00-16:00" range, in minutes, if the time gives one. */
function parseRangeEnd(time: string | undefined): number | null {
  const parts = (time ?? "").split(/\s*(?:-|–|—|to)\s*/);
  return parts.length > 1 ? parseStart(parts[1]) : null;
}

/** "1.5 hours" → 90, "45 min" → 45, "2-3 hours" → 120. Defaults to 60. */
export function parseDurationMinutes(duration: string | undefined): number {
  const text = (duration ?? "").toLowerCase();
  const number = /(\d+(?:\.\d+)?)/.exec(text);
  if (!number) return 60;
  const value = Number(number[1]);
  const minutes = /min/.test(text) && !/hour|hr/.test(text) ? value : value * 60;
  return Math.min(Math.max(Math.round(minutes), 15), 12 * 60);
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)));
}

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** RFC 5545 line folding: at most 75 octets per line, continuation lines start with a space. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines lose one octet to the leading space
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

function compactDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

function localDateTime(isoDate: string, minutes: number): string {
  const extraDays = Math.floor(minutes / (24 * 60));
  const date = extraDays ? addDays(isoDate, extraDays) : isoDate;
  const m = minutes % (24 * 60);
  return `${compactDate(date)}T${String(Math.floor(m / 60)).padStart(2, "0")}${String(m % 60).padStart(2, "0")}00`;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "trip";
}

export function buildIcs(plan: IcsPlan, startDate: string, now: Date = new Date()): string {
  if (!isIsoDate(startDate)) throw new Error("Choose a valid start date for the calendar.");
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const id = slug(`${plan.title}-${startDate}`);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VOYAGE//Trip planner//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(plan.title)}`,
  ];
  const event = (uid: string, fields: string[]) => {
    lines.push("BEGIN:VEVENT", `UID:${uid}@voyage`, `DTSTAMP:${stamp}`, ...fields, "END:VEVENT");
  };

  plan.dailyItinerary.forEach((day, dayIndex) => {
    const date = addDays(startDate, dayIndex);
    const heading = [day.day || `Day ${dayIndex + 1}`, day.title].filter(Boolean).join(" · ");
    const dayNotes = [day.location && `In ${day.location}`, day.stay && `Stay: ${day.stay}`].filter(Boolean).join("\n");
    event(`${id}-d${dayIndex + 1}`, [
      `DTSTART;VALUE=DATE:${compactDate(date)}`,
      `DTEND;VALUE=DATE:${compactDate(addDays(date, 1))}`,
      `SUMMARY:${escapeText(`${plan.title}: ${heading}`)}`,
      ...(dayNotes ? [`DESCRIPTION:${escapeText(dayNotes)}`] : []),
      "TRANSP:TRANSPARENT",
    ]);

    (day.activities ?? []).forEach((raw, activityIndex) => {
      const activity: IcsActivity = typeof raw === "string" ? { title: raw } : raw;
      const title = (activity.title || "").trim();
      if (!title) return;
      const start = parseStart(activity.time) ?? PERIOD_START[(activity.period || "").toLowerCase()] ?? null;
      const description = [activity.description, activity.localTip && `Local tip: ${activity.localTip}`].filter(Boolean).join("\n");
      const timing = start === null
        ? [`DTSTART;VALUE=DATE:${compactDate(date)}`, `DTEND;VALUE=DATE:${compactDate(addDays(date, 1))}`]
        : (() => {
            const rangeEnd = parseRangeEnd(activity.time);
            const end = rangeEnd !== null && rangeEnd > start ? rangeEnd : start + parseDurationMinutes(activity.duration);
            return [`DTSTART:${localDateTime(date, start)}`, `DTEND:${localDateTime(date, end)}`];
          })();
      event(`${id}-d${dayIndex + 1}-a${activityIndex + 1}`, [
        ...timing,
        `SUMMARY:${escapeText(title)}`,
        ...(description ? [`DESCRIPTION:${escapeText(description)}`] : []),
        ...(day.location ? [`LOCATION:${escapeText(day.location)}`] : []),
      ]);
    });
  });

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function icsFileName(title: string): string {
  return `${slug(title)}.ics`;
}

/** Browser-only: save the text as a file. */
export function downloadIcs(title: string, text: string) {
  const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = icsFileName(title);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
