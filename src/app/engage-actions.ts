"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canEditCampaignData, seesAllProspects } from "@/lib/permissions";
import { todayUTC } from "@/lib/dates";
import { audit } from "@/lib/audit";
import { seedStarters } from "@/lib/engage-seed";

const STATUSES = ["INVITED", "ATTENDED", "DECLINED"] as const;

async function prospectFor(id: string) {
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({ where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) }, select: { id: true, name: true, lastContact: true } });
  if (!p) throw new Error("Prospect not found.");
  return { s, p };
}

/** Records that a donor was invited to an opportunity (or offered a giving opportunity). */
export async function inviteDonor(fd: FormData) {
  const { s, p } = await prospectFor(String(fd.get("prospectId") ?? ""));
  const o = await db.opportunity.findFirst({ where: { id: String(fd.get("opportunityId") ?? ""), orgId: s.org.id }, select: { id: true, title: true } });
  if (!o) return;
  const open = await db.invitation.findFirst({ where: { prospectId: p.id, opportunityId: o.id, status: "INVITED" } });
  if (!open) await db.invitation.create({ data: { prospectId: p.id, opportunityId: o.id, title: o.title, userId: s.user.id } });
  await audit(s, "invite.create", p.id, o.title);
  revalidatePath(`/pipeline/${p.id}`);
}

/** Marks how an invitation went. Attending counts as a contact. */
export async function setInvitation(fd: FormData) {
  const inv = await db.invitation.findUnique({ where: { id: String(fd.get("id") ?? "") }, select: { id: true, prospectId: true } });
  if (!inv) return;
  const { p } = await prospectFor(inv.prospectId);
  const status = String(fd.get("status") ?? "");
  if (status === "REMOVE") await db.invitation.delete({ where: { id: inv.id } });
  else if ((STATUSES as readonly string[]).includes(status)) {
    await db.invitation.update({ where: { id: inv.id }, data: { status } });
    const today = todayUTC();
    if (status === "ATTENDED" && (!p.lastContact || p.lastContact < today)) await db.prospect.update({ where: { id: p.id }, data: { lastContact: today } });
  }
  revalidatePath(`/pipeline/${p.id}`);
  revalidatePath("/pipeline");
}

/** Adds the ready-made list of typical opportunities (skipping any with the same title). */
export async function addStarterOpportunities() {
  const s = await requireFeature("PIPELINE");
  if (!canEditCampaignData(s.role)) return;
  await seedStarters(s.org.id);
  await audit(s, "engage.starters");
  revalidatePath("/engage");
}
