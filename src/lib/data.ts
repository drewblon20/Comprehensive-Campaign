import "server-only";
import { db } from "./db";

/** Loads the organization's campaign with Decimal values turned into numbers. */
export async function loadCampaign(orgId: string) {
  const c = await db.campaign.findUniqueOrThrow({
    where: { orgId },
    include: {
      priorities: { orderBy: { sort: "asc" } },
      gifts: { orderBy: { date: "desc" } },
      prospects: { include: { owner: { select: { id: true, name: true } } } },
    },
  });
  return {
    ...c,
    goal: Number(c.goal),
    priorities: c.priorities.map((p) => ({ ...p, goal: Number(p.goal) })),
    gifts: c.gifts.map((g) => ({ ...g, amount: Number(g.amount) })),
    prospects: c.prospects.map((p) => ({ ...p, ask: Number(p.ask) })),
  };
}

export type CampaignData = Awaited<ReturnType<typeof loadCampaign>>;
