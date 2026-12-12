"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { seesAllProspects } from "@/lib/permissions";
import { parseDateInput, todayUTC } from "@/lib/dates";
import { audit } from "@/lib/audit";
import type { FormState } from "./actions";

const DAY = 86_400_000;

async function prospectFor(id: string) {
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true, name: true, followUpOn: true } });
  if (!p) throw new Error("Prospect not found.");
  return { s, p };
}

function refresh(id: string) {
  revalidatePath("/pipeline");
  revalidatePath(`/pipeline/${id}`);
  revalidatePath("/dashboard");
}

/** Sets or changes the next follow-up date and what it is. */
export async function setFollowUp(_: FormState, fd: FormData): Promise<FormState> {
  const { s, p } = await prospectFor(String(fd.get("prospectId") ?? ""));
  const on = parseDateInput(String(fd.get("followUpOn") ?? ""));
  if (!on) return { error: "Choose the date you'll follow up." };
  if (on < new Date(todayUTC().getTime() - 366 * DAY) || on > new Date(todayUTC().getTime() + 3 * 366 * DAY)) return { error: "Choose a date within the next three years." };
  const note = String(fd.get("followUpNote") ?? "").trim().slice(0, 300);
  await db.prospect.update({ where: { id: p.id }, data: { followUpOn: on, followUpNote: note } });
  await audit(s, "followup.set", p.id, p.name);
  refresh(p.id);
  return { ok: "Reminder saved." };
}

/** Pushes a follow-up back by a few days (from today if it's already overdue). */
export async function snoozeFollowUp(fd: FormData) {
  const { p } = await prospectFor(String(fd.get("prospectId") ?? ""));
  const days = Math.min(30, Math.max(1, Number(fd.get("days") ?? 7) || 7));
  const today = todayUTC();
  const base = p.followUpOn && p.followUpOn > today ? p.followUpOn : today;
  await db.prospect.update({ where: { id: p.id }, data: { followUpOn: new Date(base.getTime() + days * DAY) } });
  refresh(p.id);
}

/** Removes the reminder (for example when the step is done and there's nothing scheduled next). */
export async function clearFollowUp(fd: FormData) {
  const { s, p } = await prospectFor(String(fd.get("prospectId") ?? ""));
  await db.prospect.update({ where: { id: p.id }, data: { followUpOn: null, followUpNote: "" } });
  await audit(s, "followup.clear", p.id, p.name);
  refresh(p.id);
}
