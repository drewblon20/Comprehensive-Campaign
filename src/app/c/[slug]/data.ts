import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";

/** Public data only: published content, public events, totals. No donor names. */
export const loadPublic = cache(async (slug: string) => {
  const org = await db.organization.findUnique({
    where: { slug },
    include: {
      campaign: { include: { priorities: { orderBy: { sort: "asc" } } } },
    },
  });
  if (!org || !org.campaign) return null;
  const c = org.campaign;
  const [byPrio, total, posts, episodes, events] = await Promise.all([
    db.gift.groupBy({ by: ["priorityId"], where: { campaignId: c.id }, _sum: { amount: true } }),
    db.gift.aggregate({ where: { campaignId: c.id }, _sum: { amount: true, giftCount: true } }),
    db.post.findMany({ where: { orgId: org.id, status: "PUBLISHED", kind: { not: "UPDATE" } }, orderBy: { publishedAt: "desc" }, take: 12 }),
    db.episode.findMany({ where: { orgId: org.id, status: "PUBLISHED", audioUrl: { not: "" } }, orderBy: { number: "desc" } }),
    db.liveEvent.findMany({ where: { orgId: org.id, access: "PUBLIC" }, orderBy: { startsAt: "asc" } }),
  ]);
  const raisedFor = (id: string) => Number(byPrio.find((b) => b.priorityId === id)?._sum.amount ?? 0);
  return {
    org: { id: org.id, name: org.name, tagline: org.tagline, slug, giveUrl: org.giveUrl, caseStatement: org.caseStatement, hidden: org.siteHidden },
    campaign: { name: c.name, goal: Number(c.goal), startDate: c.startDate, endDate: c.endDate },
    committed: Number(total._sum.amount ?? 0),
    gifts: total._sum.giftCount ?? 0,
    priorities: c.priorities.map((p) => ({ id: p.id, name: p.name, goal: Number(p.goal), raised: raisedFor(p.id) })),
    posts,
    episodes,
    events: events.map((e) => ({ ...e, goal: Number(e.goal), raised: Number(e.raised) })),
  };
});

/** Counts a visit to the public page (one row per organization per day). */
export async function countView(orgId: string) {
  const day = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  try {
    await db.siteView.upsert({ where: { orgId_day: { orgId, day } }, create: { orgId, day, count: 1 }, update: { count: { increment: 1 } } });
  } catch {
    // A visit that can't be counted shouldn't break the page.
  }
}
