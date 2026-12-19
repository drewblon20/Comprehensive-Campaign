import { db } from "./db";
import type { Persona } from "./simulator";
import { callPool, poolState, type CallSetup } from "./coldcall";

export type CallPersona = Persona & { call: CallSetup; caller?: { name: string; gender: "woman" | "man" } };

const monthStart = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1));
};

/** Practice calls the organization has placed this month (voicemail drills don't count), and its pool. */
export async function callsThisMonth(orgId: string, features: readonly string[]): Promise<{ used: number; pool: number; state: "ok" | "warn" | "out" }> {
  const [used, people] = await Promise.all([
    db.simSession.count({ where: { orgId, mode: "call", videoStart: { not: null }, createdAt: { gte: monthStart() } } }),
    db.membership.groupBy({ by: ["audience"], where: { orgId }, _count: { _all: true } }),
  ]);
  const full = people.filter((g) => g.audience === "OFFICER").reduce((n, g) => n + g._count._all, 0);
  const light = people.filter((g) => g.audience !== "OFFICER").reduce((n, g) => n + g._count._all, 0);
  const pool = callPool(features, full, light);
  return { used, pool, state: poolState(used, pool) };
}
