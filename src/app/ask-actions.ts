"use server";
// Asks: create, edit, move through their statuses, delete. An ask from a live CRM keeps the CRM in charge of its
// amount, stage and dates; officers can still add the vehicle, priority, objections, next step and notes here.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { seesAllProspects } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { todayUTC } from "@/lib/dates";
import { ASK_LABEL, ASK_STATUSES, statusChange, VEHICLES, type AskStatus } from "@/lib/asks";
import type { FormState } from "./actions";

const day = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Choose a valid date").default("");
const toDate = (s: string) => (s ? new Date(s + "T00:00:00Z") : null);
const EARLY = ["IDENTIFIED", "CULTIVATING", "ASK_READY"];

async function prospectFor(id: string) {
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true, name: true, campaignId: true, stage: true } });
  if (!p) throw new Error("Donor not found.");
  return { s, p };
}

async function askFor(id: string) {
  const a = await db.ask.findUnique({ where: { id }, select: { id: true, prospectId: true, status: true, presentedOn: true, decidedOn: true, externalId: true, crm: true, sentAt: true } });
  if (!a) throw new Error("Ask not found.");
  const { s, p } = await prospectFor(a.prospectId);
  return { s, p, a };
}

// Making an ask is what "Asked" means for the relationship, so an ask presented moves an earlier stage forward.
// It never moves a donor back, and a decline doesn't change the stage: that's the officer's call.
async function advanceStage(p: { id: string; stage: string }, userId: string) {
  if (!EARLY.includes(p.stage)) return;
  await db.prospect.update({ where: { id: p.id }, data: { stage: "ASKED" } });
  await db.stageEvent.create({ data: { prospectId: p.id, from: p.stage as never, to: "ASKED", userId } });
}

const schema = z.object({
  id: z.string().default(""),
  prospectId: z.string().min(1),
  amount: z.coerce.number({ message: "Enter the amount" }).positive("The amount must be above $0").max(1e11),
  purpose: z.string().trim().min(2, "Say what the gift would fund").max(200),
  vehicle: z.enum(VEHICLES.map(([v]) => v) as [string, ...string[]]).default(""),
  priorityId: z.string().default(""),
  status: z.enum(ASK_STATUSES).default("PLANNED"),
  presentedOn: day,
  decisionBy: day,
  objections: z.string().trim().max(2000).default(""),
  nextStep: z.string().trim().max(300).default(""),
});

export async function saveAsk(_: FormState, fd: FormData): Promise<FormState> {
  const r = schema.safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const { s, p } = await prospectFor(r.data.prospectId);
  const d = r.data;
  const pri = d.priorityId ? await db.priority.findFirst({ where: { id: d.priorityId, campaignId: p.campaignId }, select: { id: true } }) : null;
  const today = todayUTC();
  const presentedOn = toDate(d.presentedOn);
  if (presentedOn && presentedOn > today) return { error: "The date it was presented can't be in the future." };
  const officer = { solicitorId: s.user.id, solicitorName: s.user.name ?? "" };
  const mine = { vehicle: d.vehicle, priorityId: pri?.id ?? null, objections: d.objections, nextStep: d.nextStep };
  if (d.id) {
    const { a } = await askFor(d.id);
    if (a.prospectId !== p.id) return { error: "That ask belongs to another donor." };
    // The CRM owns an imported ask's amount, purpose, stage and dates. An ask CC sent to the CRM stays CC's to edit.
    const managed = !!a.externalId && !a.sentAt;
    const owned = managed ? {} : { amount: d.amount, purpose: d.purpose, decisionBy: toDate(d.decisionBy), ...(presentedOn ? { presentedOn } : {}), sendError: "", ...(a.sentAt ? { sendPending: true } : {}) };
    await db.ask.update({ where: { id: a.id }, data: { ...mine, ...owned } });
    await audit(s, "ask.save", p.id, `${p.name}: ${d.purpose}`);
  } else {
    const st = statusChange(d.status as AskStatus, { presentedOn, decidedOn: null }, today);
    const n = await db.ask.create({ data: { campaignId: p.campaignId, prospectId: p.id, amount: d.amount, purpose: d.purpose, decisionBy: toDate(d.decisionBy), ...mine, ...officer, ...st, ...(presentedOn && d.status !== "PLANNED" ? { presentedOn } : {}) } });
    await db.askEvent.create({ data: { askId: n.id, to: n.status, userId: s.user.id, userName: s.user.name ?? "" } });
    if (n.status === "PRESENTED") await advanceStage(p, s.user.id);
    await audit(s, "ask.create", p.id, `${p.name}: ${d.purpose}`);
  }
  revalidatePath(`/pipeline/${p.id}`);
  revalidatePath("/pipeline/asks");
  return { ok: d.id ? "Ask updated." : "Ask added." };
}

export async function setAskStatus(_: FormState, fd: FormData): Promise<FormState> {
  const r = z.object({ id: z.string().min(1), to: z.enum(ASK_STATUSES), committed: z.string().default(""), note: z.string().trim().max(1000).default("") }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const { s, p, a } = await askFor(r.data.id);
  if (a.externalId && !a.sentAt) return { error: `This ask is managed in ${a.crm || "your CRM"}. Change its stage there and it updates here on the next sync.` };
  const to = r.data.to as AskStatus;
  const committed = r.data.committed ? Number(r.data.committed.replace(/[$,\s]/g, "")) : null;
  if (committed !== null && !(committed > 0)) return { error: "Enter the amount committed, or leave it blank." };
  await db.ask.update({ where: { id: a.id }, data: { ...statusChange(to, a, todayUTC()), ...(to === "ACCEPTED" ? { committed } : {}), ...(r.data.note ? { outcomeNote: r.data.note } : {}), sendError: "", ...(a.sentAt ? { sendPending: true } : {}) } });
  await db.askEvent.create({ data: { askId: a.id, from: a.status, to, note: r.data.note, userId: s.user.id, userName: s.user.name ?? "" } });
  if (to === "PRESENTED") await advanceStage(p, s.user.id);
  await audit(s, "ask.status", p.id, `${p.name}: ${ASK_LABEL[to]}`);
  revalidatePath(`/pipeline/${p.id}`);
  revalidatePath("/pipeline/asks");
  return { ok: `Marked ${ASK_LABEL[to].toLowerCase()}.${to === "ACCEPTED" ? " Record the gift or pledge on the Gifts tab when it arrives, so the campaign total counts it once." : ""}` };
}

export async function deleteAsk(fd: FormData) {
  const { s, p, a } = await askFor(String(fd.get("id") ?? ""));
  if (a.externalId) return;
  await db.ask.delete({ where: { id: a.id } });
  await audit(s, "ask.delete", p.id, p.name);
  revalidatePath(`/pipeline/${p.id}`);
  revalidatePath("/pipeline/asks");
}
