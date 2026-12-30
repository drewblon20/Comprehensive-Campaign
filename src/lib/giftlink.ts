// Ties gifts to the donor they belong to: by the donor's CRM ID first, then by
// exact name, but only when exactly one donor in the campaign has that name.
import { db } from "@/lib/db";
import { giftMatcher } from "@/lib/crm";

/** Links any unlinked gifts in a campaign. Returns how many were linked. */
export async function linkGifts(campaignId: string): Promise<number> {
  const open = await db.gift.findMany({ where: { campaignId, prospectId: null }, select: { id: true, crmDonorId: true, donorName: true } });
  if (!open.length) return 0;
  const match = giftMatcher(await db.prospect.findMany({ where: { campaignId }, select: { id: true, name: true, externalId: true } }));
  const by = new Map<string, string[]>();
  for (const g of open) { const pid = match(g); if (pid) by.set(pid, [...(by.get(pid) ?? []), g.id]); }
  const ops = [...by].map(([prospectId, ids]) => db.gift.updateMany({ where: { id: { in: ids } }, data: { prospectId } }));
  for (let i = 0; i < ops.length; i += 200) await db.$transaction(ops.slice(i, i + 200));
  return [...by.values()].reduce((n, ids) => n + ids.length, 0);
}
