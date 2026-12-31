"use server";
// Stewardship steps: mark done (and log it as a contact if it was one), skip, reopen; and each organization's own plan.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam, isStaff, seesAllProspects } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { todayUTC } from "@/lib/dates";
import { parsePlan } from "@/lib/stewardship";
import type { FormState } from "./actions";

async function taskFor(id: string) {
  const s = await requireFeature("PIPELINE");
  if (!isStaff(s.role)) throw new Error("Not allowed.");
  const t = await db.stewardTask.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { prospect: { ownerId: s.user.id } }) }, include: { prospect: { select: { id: true, name: true, lastContact: true } } } });
  if (!t) throw new Error("Step not found.");
  return { s, t };
}

const kindOf = (title: string) => (/call|phone/i.test(title) ? "CALL" : /e-?mail/i.test(title) ? "EMAIL" : /visit|lunch|coffee|tour|meet/i.test(title) ? "VISIT" : /event|reception/i.test(title) ? "EVENT" : "NOTE");

export async function completeStep(_: FormState, fd: FormData): Promise<FormState> {
  const r = z.object({ id: z.string().min(1), note: z.string().trim().max(2000).default(""), log: z.string().default("") }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const { s, t } = await taskFor(r.data.id);
  const today = todayUTC();
  await db.stewardTask.update({ where: { id: t.id }, data: { doneOn: today, skipped: false, doneByName: s.user.name ?? "", note: r.data.note } });
  if (r.data.log === "on") {
    const kind = kindOf(t.title);
    await db.contactReport.create({ data: { prospectId: t.prospectId, authorId: s.user.id, authorName: s.user.name ?? "", date: today, kind, summary: `Stewardship: ${t.title}.${r.data.note ? ` ${r.data.note}` : ""}`, nextStep: "" } });
    if (kind !== "NOTE" && (!t.prospect.lastContact || t.prospect.lastContact < today)) await db.prospect.update({ where: { id: t.prospectId }, data: { lastContact: today } });
  }
  await audit(s, "steward.done", t.prospectId, `${t.prospect.name}: ${t.title}`);
  revalidatePath("/pipeline/stewardship");
  revalidatePath(`/pipeline/${t.prospectId}`);
  return { ok: `Done: ${t.title}${r.data.log === "on" ? ", and logged on the timeline" : ""}.` };
}

export async function skipStep(fd: FormData) {
  const { s, t } = await taskFor(String(fd.get("id") ?? ""));
  const undo = fd.get("undo") === "1";
  await db.stewardTask.update({ where: { id: t.id }, data: undo ? { doneOn: null, skipped: false, doneByName: "" } : { doneOn: todayUTC(), skipped: true, doneByName: s.user.name ?? "" } });
  await audit(s, undo ? "steward.reopen" : "steward.skip", t.prospectId, `${t.prospect.name}: ${t.title}`);
  revalidatePath("/pipeline/stewardship");
  revalidatePath(`/pipeline/${t.prospectId}`);
}

export async function saveStewardPlan(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("PIPELINE");
  if (!canManageTeam(s.role)) return { error: "Only owners and admins can change the stewardship plan." };
  const min = Number(String(fd.get("min") ?? "").replace(/[$,\s]/g, ""));
  if (!Number.isFinite(min) || min < 0 || min > 1e9) return { error: "Enter the smallest gift that gets a plan, e.g. 1000." };
  const text = String(fd.get("plan") ?? "");
  const plan = text.trim() ? parsePlan(text) : [];
  if (!Array.isArray(plan)) return plan;
  await db.campaign.update({ where: { orgId: s.org.id }, data: { stewardMin: min, stewardPlan: plan } });
  await audit(s, "steward.plan", "", `${plan.length || "default"} steps, from $${min}`);
  revalidatePath("/pipeline/stewardship");
  return { ok: plan.length ? `Saved: ${plan.length} steps for gifts of $${min.toLocaleString("en-US")} or more. New gifts get this plan; plans already made stay as they are.` : `Saved: the standard plan, for gifts of $${min.toLocaleString("en-US")} or more.` };
}
