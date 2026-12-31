// Calendar dates are stored as UTC midnight (Postgres DATE columns), so all
// date math here works in UTC to avoid off-by-one days.

const DAY = 86_400_000;

/** The time zone "today" is decided in. Servers run on UTC, which turns over at 6 or 7pm in the US. */
export const APP_TIME_ZONE = process.env.APP_TIME_ZONE || "America/Chicago";

/** Today's calendar date where the team works (US Central unless set), as UTC midnight. */
export function todayUTC(now: Date = new Date(), timeZone = APP_TIME_ZONE): Date {
  let y = now.getUTCFullYear(), m = now.getUTCMonth() + 1, d = now.getUTCDate();
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now);
    const get = (t: string) => Number(parts.find((x) => x.type === t)?.value);
    if (get("year") && get("month") && get("day")) { y = get("year"); m = get("month"); d = get("day"); }
  } catch { /* an unknown time zone falls back to UTC */ }
  return new Date(Date.UTC(y, m - 1, d));
}

/** Parses "YYYY-MM-DD" from a date input. Returns null if invalid. */
export function parseDateInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 ? d : null;
}

export function toDateInput(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY);
}

export function formatDate(d: Date | null | undefined): string {
  if (!d) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
