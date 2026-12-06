import "server-only";
import { db } from "./db";
import { findMentions } from "./mentions";

/** Re-reads contact reports for names of other prospects in the same campaign and stores the links. */
export async function refreshMentions(campaignId: string, reportIds?: string[]) {
  const people = await db.prospect.findMany({ where: { campaignId }, select: { id: true, name: true } });
  const reports = await db.contactReport.findMany({
    where: { prospect: { campaignId }, ...(reportIds ? { id: { in: reportIds } } : {}) },
    select: { id: true, prospectId: true, summary: true, nextStep: true },
  });
  let made = 0;
  for (let i = 0; i < reports.length; i += 100) {
    const chunk = reports.slice(i, i + 100);
    await db.mention.deleteMany({ where: { reportId: { in: chunk.map((r) => r.id) } } });
    const data = chunk.flatMap((r) => findMentions(`${r.summary}\n${r.nextStep}`, r.prospectId, people).map((m) => ({ reportId: r.id, sourceId: r.prospectId, targetId: m.targetId, snippet: m.snippet })));
    if (data.length) made += (await db.mention.createMany({ data, skipDuplicates: true })).count;
  }
  return made;
}
