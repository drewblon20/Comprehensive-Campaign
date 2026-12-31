import "server-only";
// Makes stewardship plans for new gifts of note. Safe to run any time: a gift only ever gets its plan once.
import { db } from "@/lib/db";
import { planOf, PLAN_WINDOW_DAYS, tasksForGift } from "@/lib/stewardship";

export async function planStewardship(campaignId: string, today = new Date(new Date().toISOString().slice(0, 10))) {
  const c = await db.campaign.findUnique({ where: { id: campaignId }, select: { stewardMin: true, stewardPlan: true } });
  if (!c) return 0;
  const min = Number(c.stewardMin), plan = planOf(c.stewardPlan);
  const gifts = await db.gift.findMany({
    where: { campaignId, prospectId: { not: null }, giftCount: 1, amount: { gte: min }, date: { gte: new Date(today.getTime() - PLAN_WINDOW_DAYS * 86_400_000), lte: today }, stewardTasks: { none: {} } },
    select: { id: true, amount: true, date: true, giftCount: true, prospectId: true, prospect: { select: { ownerId: true } } },
    take: 500,
  });
  const rows = gifts.flatMap((g) => tasksForGift({ amount: Number(g.amount), date: g.date, giftCount: g.giftCount }, plan, min, today).map((t) => ({ ...t, campaignId, prospectId: g.prospectId!, giftId: g.id, ownerId: g.prospect?.ownerId ?? null })));
  if (rows.length) await db.stewardTask.createMany({ data: rows, skipDuplicates: true });
  return gifts.length;
}
