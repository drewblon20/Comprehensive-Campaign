"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam, isStaff, seesAllProspects } from "@/lib/permissions";
import { aiEnabled, askClaude } from "@/lib/ai";
import { audit } from "@/lib/audit";
import { todayUTC } from "@/lib/dates";
import { BRIEF_SCHEMA, BRIEF_SYSTEM, historyText, plainBrief, toBrief } from "@/lib/handoff";
import { donorRecord } from "@/lib/handoff-data";
import type { FormState } from "./actions";

/** Writes (or rewrites) the handoff brief for a donor the person can see. */
export async function writeBrief(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  const id = String(fd.get("id") ?? "");
  const ok = await db.prospect.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true } });
  if (!ok) redirect("/pipeline");
  const rec = await donorRecord(id, s.org.id);
  if (!rec) redirect("/pipeline");
  let brief = null;
  if (aiEnabled()) {
    const out = await askClaude({ tier: "fast", effort: "low", maxTokens: 1500, schema: BRIEF_SCHEMA as unknown as Record<string, unknown>, system: BRIEF_SYSTEM, messages: [{ role: "user", content: historyText(rec.facts, rec.reports) }] });
    try { brief = toBrief(JSON.parse(out ?? "")); } catch { brief = null; }
  }
  brief ??= plainBrief(rec.facts, rec.reports);
  await db.prospect.update({ where: { id }, data: { brief, briefAt: new Date() } });
  await audit(s, "brief.write", id);
  revalidatePath(`/pipeline/${id}`);
  redirect(`/pipeline/${id}#brief`);
}

/** Moves every donor from one officer (or the unassigned pile) to another, and notes the handoff on each record. */
export async function reassignPortfolio(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PIPELINE");
  if (!canManageTeam(s.role)) return { error: "Only owners and admins can reassign donors." };
  const from = String(fd.get("from") ?? "");
  const to = String(fd.get("to") ?? "");
  if (!from || !to) return { error: "Choose both people." };
  if (from === to) return { error: "Choose two different people." };
  const dest = await db.membership.findFirst({ where: { orgId: s.org.id, userId: to }, select: { role: true, user: { select: { name: true } } } });
  if (!dest || !isStaff(dest.role)) return { error: "The new officer must be a staff member of your organization." };
  const where = { campaign: { orgId: s.org.id }, ownerId: from === "none" ? null : from };
  const donors = await db.prospect.findMany({ where, select: { id: true } });
  if (!donors.length) return { error: "That person has no donors assigned." };
  const prev = from === "none" ? null : await db.user.findUnique({ where: { id: from }, select: { name: true } });
  const fromName = prev?.name || "no one";
  const today = todayUTC();
  await db.$transaction([
    db.prospect.updateMany({ where: { id: { in: donors.map((d) => d.id) } }, data: { ownerId: to } }),
    db.contactReport.createMany({ data: donors.map((d) => ({ prospectId: d.id, authorId: s.user.id, authorName: s.user.name ?? "", date: today, kind: "HANDOFF", summary: `Relationship handed from ${fromName} to ${dest.user.name}.`, nextStep: "" })) }),
  ]);
  await audit(s, "portfolio.reassign", to, `${donors.length} donors from ${fromName}`);
  revalidatePath("/pipeline");
  return { ok: `${donors.length} ${donors.length === 1 ? "donor" : "donors"} moved from ${fromName} to ${dest.user.name}. Each record keeps its full history, and ${dest.user.name.split(" ")[0]} can open a brief on each one.` };
}
