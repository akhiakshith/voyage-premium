/** "12–18 Mar 2027", "12 Mar – 2 Apr 2027", or "" when dates are missing or invalid. */
export function previewDateRange(start: string | null, end: string | null): string {
  if (!start) return "";
  const from = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(from.getTime())) return "";
  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
  const to = end ? new Date(`${end}T00:00:00Z`) : null;
  if (!to || Number.isNaN(to.getTime()) || to.getTime() === from.getTime()) {
    return fmt(from, { day: "numeric", month: "short", year: "numeric" });
  }
  if (from.getUTCFullYear() === to.getUTCFullYear() && from.getUTCMonth() === to.getUTCMonth()) {
    return `${from.getUTCDate()}–${fmt(to, { day: "numeric", month: "short", year: "numeric" })}`;
  }
  return `${fmt(from, { day: "numeric", month: "short" })} – ${fmt(to, { day: "numeric", month: "short", year: "numeric" })}`;
}
