// The three "at a glance" pictures on a donor's page, as plain data plus a
// one-line takeaway each: giving by year, contact rhythm, and room to grow.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const usd = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`);

export type YearBar = { year: number; total: number; gifts: number };
export type GivingTrend = { bars: YearBar[]; takeaway: string; tone: "up" | "steady" | "down" | "lapsed" | "none" };

/** Totals by calendar year for the last `span` years (always includes this year). */
export function givingByYear(gifts: { date: Date; amount: number; giftCount?: number }[], today: Date, span = 10): GivingTrend {
  const end = today.getUTCFullYear();
  const start = end - span + 1;
  const bars: YearBar[] = Array.from({ length: span }, (_, i) => ({ year: start + i, total: 0, gifts: 0 }));
  for (const g of gifts) {
    const y = g.date.getUTCFullYear();
    if (y < start || y > end) continue;
    bars[y - start].total += g.amount;
    bars[y - start].gifts += g.giftCount ?? 1;
  }
  if (!gifts.length) return { bars, takeaway: "No gifts on record yet.", tone: "none" };
  const last = [...gifts].sort((a, b) => b.date.getTime() - a.date.getTime())[0].date.getUTCFullYear();
  // Compare the last three full years with the three before them.
  const sumRange = (a: number, b: number) => bars.filter((x) => x.year >= a && x.year <= b).reduce((s, x) => s + x.total, 0);
  const recent = sumRange(end - 3, end - 1) + (bars[span - 1].total > 0 ? bars[span - 1].total : 0);
  const before = sumRange(end - 6, end - 4);
  if (last <= end - 2) return { bars, takeaway: `No gift since ${last}. Reconnect before any ask: find out what changed.`, tone: "lapsed" };
  if (before > 0 && recent >= before * 1.25) return { bars, takeaway: "Giving is growing. A good sign they're ready to be asked for more.", tone: "up" };
  if (before > 0 && recent <= before * 0.75) return { bars, takeaway: "Giving is slipping. Ask what they care about now before asking for more.", tone: "down" };
  return { bars, takeaway: before > 0 ? "Giving is steady and loyal. Loyal donors are often your best upgrade and planned-gift prospects." : "Giving is recent. Thank them well and learn what inspired the gift.", tone: "steady" };
}

export type MonthCell = { label: string; year: number; month: number; touches: { kind: string; date: Date }[] };
export type Rhythm = { months: MonthCell[]; gap: { from: number; to: number } | null; total: number; takeaway: string };

const TOUCH_KINDS = new Set(["VISIT", "CALL", "EMAIL", "EVENT"]);

/** The last 12 months of real contact, month by month, with the longest silence called out. */
export function contactRhythm(reports: { date: Date; kind: string }[], today: Date): Rhythm {
  const months: MonthCell[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
    months.push({ label: MONTHS[d.getUTCMonth()], year: d.getUTCFullYear(), month: d.getUTCMonth(), touches: [] });
  }
  for (const r of reports) {
    if (!TOUCH_KINDS.has(r.kind)) continue;
    const m = months.find((x) => x.year === r.date.getUTCFullYear() && x.month === r.date.getUTCMonth());
    if (m) m.touches.push({ kind: r.kind, date: r.date });
  }
  // Longest run of empty months (2 or more counts as a gap worth showing).
  let gap: { from: number; to: number } | null = null;
  for (let i = 0, start = -1; i < months.length; i++) {
    if (months[i].touches.length) { start = -1; continue; }
    if (start < 0) start = i;
    if (!gap || i - start > gap.to - gap.from) gap = { from: start, to: i };
  }
  const total = months.reduce((s, m) => s + m.touches.length, 0);
  const len = gap ? gap.to - gap.from + 1 : 0;
  const span = gap ? (len === 12 ? "all year" : `${months[gap.from].label}–${months[gap.to].label}${gap.to === 11 ? " (and counting)" : ""}`) : "";
  const takeaway = !total
    ? "No logged contact in the last 12 months. Plan a personal touch soon."
    : gap && len >= 3
      ? `${total} ${total === 1 ? "touch" : "touches"} this year, but ${len === 8 || len === 11 ? "an" : "a"} ${len}-month silence ${span}. Aim for a touch every 6–8 weeks.`
      : `${total} ${total === 1 ? "touch" : "touches"} this year with no long silences. Keep that rhythm.`;
  return { months, gap: len >= 2 ? gap : null, total, takeaway };
}

export type Room = { capacity: number; largest: number; ask: number; lifetime: number; share: number; takeaway: string; source: string } | null;

/** Largest gift and current ask against estimated capacity. */
export function roomToGrow(o: { capacity: number | null; largest: number; ask: number; lifetime: number; source: string }): Room {
  if (!o.capacity || o.capacity <= 0) return null;
  const share = o.largest / o.capacity;
  let takeaway: string;
  if (o.ask > o.capacity * 1.1) takeaway = `The ${usd(o.ask)} ask is above estimated capacity. Consider a pledge over 3–5 years, a planned gift, or a smaller first step.`;
  else if (!o.largest) takeaway = `No gift yet. Their capacity suggests up to about ${usd(o.capacity)} over time; start with a first gift that fits their interest.`;
  else if (share < 0.25) takeaway = `Their largest gift is ${Math.max(1, Math.round(share * 100))}% of estimated capacity. There's real room to grow; don't ask small.`;
  else if (share < 0.7) takeaway = "They've given at a meaningful level. A stretch ask tied to a project they love is realistic.";
  else takeaway = "They're giving near estimated capacity. Focus on stewardship, a multi-year pledge, or a planned gift.";
  return { capacity: o.capacity, largest: o.largest, ask: o.ask, lifetime: o.lifetime, share, takeaway, source: o.source };
}

export const shortMoney = usd;
