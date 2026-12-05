import "server-only";
import { db } from "./db";
import { todayUTC } from "./dates";

const DAY = 86_400_000;
export const daysAgo = (n: number) => new Date(todayUTC().getTime() - (n - 1) * DAY);

type Scope = { orgId?: string; userId?: string; userIds?: string[] };
const where = (s: Scope, days: number) => ({
  day: { gte: daysAgo(days) },
  ...(s.orgId ? { orgId: s.orgId } : {}),
  ...(s.userId ? { userId: s.userId } : {}),
  ...(s.userIds ? { userId: { in: s.userIds } } : {}),
});

/** Seconds per person over the last `days` days. */
export async function secondsByUser(s: Scope, days: number): Promise<Map<string, number>> {
  const rows = await db.usage.groupBy({ by: ["userId"], where: where(s, days), _sum: { seconds: true } });
  return new Map(rows.map((r) => [r.userId, r._sum.seconds ?? 0]));
}

/** Seconds per organization over the last `days` days. */
export async function secondsByOrg(days: number): Promise<Map<string, number>> {
  const rows = await db.usage.groupBy({ by: ["orgId"], where: where({}, days), _sum: { seconds: true } });
  return new Map(rows.map((r) => [r.orgId, r._sum.seconds ?? 0]));
}

/** Seconds per section, most used first. */
export async function secondsBySection(s: Scope, days: number): Promise<{ section: string; seconds: number }[]> {
  const rows = await db.usage.groupBy({ by: ["section"], where: where(s, days), _sum: { seconds: true } });
  return rows.map((r) => ({ section: r.section, seconds: r._sum.seconds ?? 0 })).sort((a, b) => b.seconds - a.seconds);
}

/** Seconds per day for the last `days` days, oldest first, including empty days. */
export async function secondsByDay(s: Scope, days: number): Promise<{ day: Date; seconds: number }[]> {
  const rows = await db.usage.groupBy({ by: ["day"], where: where(s, days), _sum: { seconds: true } });
  const m = new Map(rows.map((r) => [r.day.getTime(), r._sum.seconds ?? 0]));
  return Array.from({ length: days }, (_, i) => {
    const d = daysAgo(days - i);
    return { day: d, seconds: m.get(d.getTime()) ?? 0 };
  });
}

export const sumMap = (m: Map<string, number>, keys?: string[]) => (keys ?? [...m.keys()]).reduce((a, k) => a + (m.get(k) ?? 0), 0);
