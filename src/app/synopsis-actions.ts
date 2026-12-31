"use server";
// Rewrites a donor's "relationship so far" paragraph with AI when the record has changed since it was written.
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { seesAllProspects } from "@/lib/permissions";
import { aiEnabled, askClaude } from "@/lib/ai";
import { historyText } from "@/lib/handoff";
import { donorRecord } from "@/lib/handoff-data";
import { SYNOPSIS_SYSTEM, synopsisKey } from "@/lib/synopsis";

export async function refreshSynopsis(id: string): Promise<boolean> {
  if (!aiEnabled()) return false;
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true, synopsisKey: true, lifetimeGiving: true, reports: { select: { date: true, summary: true } } } });
  if (!p) return false;
  const key = synopsisKey(p.reports, Number(p.lifetimeGiving));
  if (key === p.synopsisKey) return false;
  const rec = await donorRecord(id, s.org.id);
  if (!rec) return false;
  const out = await askClaude({ tier: "fast", effort: "low", maxTokens: 1000, system: SYNOPSIS_SYSTEM, messages: [{ role: "user", content: historyText(rec.facts, rec.reports) }] });
  const text = (out ?? "").trim();
  if (!text) return false;
  // Saved against the key it was written from, so two people opening the page at once can't loop.
  await db.prospect.update({ where: { id }, data: { synopsis: text.slice(0, 2000), synopsisKey: key, synopsisAt: new Date() } });
  return true;
}
