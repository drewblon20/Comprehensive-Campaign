/** Points for the team leaderboard. Donor work counts most; practice and learning count, with a cap so they cannot outweigh it. */
export const POINTS = { forward: 3, asks: 5, closed: 10, reports: 2, practice: 2, lessons: 1 } as const;
export const CAPS = { practice: 10, lessons: 15 } as const;

export type Tally = { forward: number; asks: number; closed: number; reports: number; practice: number; lessons: number };
export const EMPTY: Tally = { forward: 0, asks: 0, closed: 0, reports: 0, practice: 0, lessons: 0 };

export function points(t: Tally): number {
  return t.forward * POINTS.forward + t.asks * POINTS.asks + t.closed * POINTS.closed + t.reports * POINTS.reports
    + Math.min(t.practice, CAPS.practice) * POINTS.practice + Math.min(t.lessons, CAPS.lessons) * POINTS.lessons;
}

export type Row<T> = T & { tally: Tally; points: number; rank: number };

/** Sorts by points (ties share a rank). */
export function rank<T>(rows: (T & { tally: Tally })[]): Row<T>[] {
  const out = rows.map((r) => ({ ...r, points: points(r.tally) })).sort((a, b) => b.points - a.points);
  let last = -1, r = 0;
  return out.map((x, i) => { if (x.points !== last) { r = i + 1; last = x.points; } return { ...x, rank: r }; });
}

export function add(a: Tally, b: Tally): Tally {
  return { forward: a.forward + b.forward, asks: a.asks + b.asks, closed: a.closed + b.closed, reports: a.reports + b.reports, practice: a.practice + b.practice, lessons: a.lessons + b.lessons };
}
