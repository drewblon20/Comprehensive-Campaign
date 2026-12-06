// Readiness and results: does readiness show up in donor work? Pure functions
// so the numbers are testable and explainable.
import type { Stage } from "@prisma/client";

const ORDER: Record<Stage, number> = { IDENTIFIED: 0, CULTIVATING: 1, ASK_READY: 2, ASKED: 3, CLOSED: 4 };

export type Ev = { userId: string | null; from: Stage; to: Stage; at: Date; ask: number };
export type PersonResult = { forward: number; asks: number; closed: number; closedAmount: number };

export function resultsBy(events: Ev[], since: Date): Map<string, PersonResult> {
  const out = new Map<string, PersonResult>();
  for (const e of events) {
    if (!e.userId || e.at < since || ORDER[e.to] <= ORDER[e.from]) continue;
    const r = out.get(e.userId) ?? { forward: 0, asks: 0, closed: 0, closedAmount: 0 };
    r.forward++;
    if (e.to === "ASKED" || (e.to === "CLOSED" && ORDER[e.from] < ORDER.ASKED)) r.asks++;
    if (e.to === "CLOSED") { r.closed++; r.closedAmount += e.ask; }
    out.set(e.userId, r);
  }
  return out;
}

export type BandRow = { band: string; people: number; avgReadiness: number; forward: number; asks: number; closed: number; closedAmount: number };

/** Per-person averages for each readiness band, so bands of different sizes compare fairly. */
export function byBand(people: { band: string; score: number; res: PersonResult }[], bands: string[]): BandRow[] {
  return bands.map((band) => {
    const g = people.filter((p) => p.band === band);
    const avg = (f: (p: (typeof g)[number]) => number) => (g.length ? g.reduce((n, p) => n + f(p), 0) / g.length : 0);
    return { band, people: g.length, avgReadiness: Math.round(avg((p) => p.score)), forward: avg((p) => p.res.forward), asks: avg((p) => p.res.asks), closed: avg((p) => p.res.closed), closedAmount: avg((p) => p.res.closedAmount) };
  });
}
