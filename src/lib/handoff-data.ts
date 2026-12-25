import "server-only";
import { db } from "@/lib/db";
import { STAGE_LABEL } from "@/lib/format";
import { toBrief, type Brief, type DonorFacts, type HistoryReport } from "@/lib/handoff";

const SELECT = {
  id: true, name: true, stage: true, ask: true, lastContact: true, lifetimeGiving: true, largestGift: true, interests: true, notes: true, followUpNote: true, brief: true,
  owner: { select: { name: true } },
  reports: { orderBy: { date: "asc" as const }, select: { date: true, kind: true, summary: true, nextStep: true, authorName: true, author: { select: { name: true } } } },
} as const;

type Row = { name: string; stage: keyof typeof STAGE_LABEL; ask: unknown; lastContact: Date | null; lifetimeGiving: unknown; largestGift: unknown; interests: string; notes: string; followUpNote: string; brief: unknown; owner: { name: string } | null; reports: { date: Date; kind: string; summary: string; nextStep: string; authorName: string; author: { name: string } | null }[] };

function shape(p: Row): { facts: DonorFacts; reports: HistoryReport[]; brief: Brief | null } {
  return {
    facts: { name: p.name, stage: STAGE_LABEL[p.stage], ask: Number(p.ask), owner: p.owner?.name ?? "", lastContact: p.lastContact, lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift), interests: p.interests, notes: p.notes, followUpNote: p.followUpNote },
    reports: p.reports.map((r) => ({ date: r.date, kind: r.kind, summary: r.summary, nextStep: r.nextStep, author: r.author?.name || r.authorName })),
    brief: toBrief(p.brief),
  };
}

/** One donor's full record, every officer's history included. The caller checks access first. */
export async function donorRecord(prospectId: string, orgId: string) {
  const p = await db.prospect.findFirst({ where: { id: prospectId, campaign: { orgId } }, select: SELECT });
  return p ? { id: p.id, ...shape(p as unknown as Row) } : null;
}

/** The donors someone is assigned, largest asks first, with history, for the onboarding session. */
export async function portfolio(userId: string, orgId: string, take = 25) {
  const rows = await db.prospect.findMany({ where: { ownerId: userId, campaign: { orgId } }, orderBy: [{ ask: "desc" }], take, select: SELECT });
  return rows.map((p) => ({ id: p.id, ...shape(p as unknown as Row) }));
}
