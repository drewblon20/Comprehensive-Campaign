// Each officer's part in the campaign: what their donors gave, the asks they made and how much they're
// in front of people. Pure, so the counting rules are tested. A gift counts toward the officer who has
// the donor now; asks count toward whoever moved the donor to "Asked"; visits and contacts toward the
// report's author.

export type OfficerRow = {
  userId: string;
  name: string;
  title: string;
  donors: number;
  openPipeline: number;
  raised: number;
  gifts: number;
  majorGifts: number;
  asks: number;
  visitsQ: number;
  visitsPrevQ: number;
  contacts90: number;
  quiet: number;
};

const DAY = 86_400_000;
const TOUCH = new Set(["VISIT", "CALL", "EMAIL", "EVENT"]);

export const quarterStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1));
export const prevQuarterStart = (d: Date) => { const q = quarterStart(d); return new Date(Date.UTC(q.getUTCFullYear(), q.getUTCMonth() - 3, 1)); };

export function officerStats(input: {
  members: { userId: string; name: string; title: string }[];
  prospects: { id: string; ownerId: string | null; stage: string; ask: number; lastContact: Date | null }[];
  gifts: { prospectId: string | null; amount: number; giftCount: number; date: Date }[];
  asks: { userId: string | null }[];
  reports: { authorId: string | null; kind: string; date: Date }[];
  start: Date;
  today: Date;
  major?: number;
}): OfficerRow[] {
  const { today, start } = input;
  const major = input.major ?? 25_000;
  const q = quarterStart(today), pq = prevQuarterStart(today);
  const since90 = new Date(today.getTime() - 90 * DAY), quietBefore = new Date(today.getTime() - 180 * DAY);
  const rows = new Map<string, OfficerRow>(input.members.map((m) => [m.userId, { userId: m.userId, name: m.name, title: m.title, donors: 0, openPipeline: 0, raised: 0, gifts: 0, majorGifts: 0, asks: 0, visitsQ: 0, visitsPrevQ: 0, contacts90: 0, quiet: 0 }]));
  const ownerOf = new Map<string, string>();
  for (const p of input.prospects) {
    if (!p.ownerId) continue;
    ownerOf.set(p.id, p.ownerId);
    const r = rows.get(p.ownerId);
    if (!r) continue;
    r.donors++;
    if (p.stage !== "CLOSED") {
      r.openPipeline += p.ask;
      if (!p.lastContact || p.lastContact < quietBefore) r.quiet++;
    }
  }
  for (const g of input.gifts) {
    if (!g.prospectId || g.date < start || g.date > today) continue;
    const r = rows.get(ownerOf.get(g.prospectId) ?? "");
    if (!r) continue;
    r.raised += g.amount;
    r.gifts += g.giftCount;
    if (g.giftCount === 1 && g.amount >= major) r.majorGifts++;
  }
  for (const a of input.asks) { const r = a.userId ? rows.get(a.userId) : undefined; if (r) r.asks++; }
  for (const rep of input.reports) {
    const r = rep.authorId ? rows.get(rep.authorId) : undefined;
    if (!r || rep.date > today) continue;
    if (rep.kind === "VISIT") { if (rep.date >= q) r.visitsQ++; else if (rep.date >= pq) r.visitsPrevQ++; }
    if (TOUCH.has(rep.kind) && rep.date >= since90) r.contacts90++;
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Whether a row is worth a line in the managers' table: someone carrying donors or doing the work. */
export const active = (r: OfficerRow) => r.donors > 0 || r.raised > 0 || r.asks > 0 || r.contacts90 > 0 || r.visitsQ + r.visitsPrevQ > 0;
