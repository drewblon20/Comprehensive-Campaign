import "server-only";
import { db } from "./db";
import { STARTER_OPPORTUNITIES, starterPriority } from "./engage";

/** Adds the ready-made opportunities to an organization, skipping titles it already has. */
export async function seedStarters(orgId: string) {
  const [have, priorities] = await Promise.all([
    db.opportunity.findMany({ where: { orgId }, select: { title: true } }),
    db.priority.findMany({ where: { campaign: { orgId } }, select: { id: true, name: true } }),
  ]);
  const titles = new Set(have.map((h) => h.title.toLowerCase()));
  const rows = STARTER_OPPORTUNITIES.filter((o) => !titles.has(o.title.toLowerCase())).map((o) => ({
    orgId, title: o.title, kind: o.kind, tags: o.tags, description: o.description, amount: o.amount ?? null, priorityId: starterPriority(o.priority, priorities),
  }));
  if (rows.length) await db.opportunity.createMany({ data: rows });
  return rows.length;
}
