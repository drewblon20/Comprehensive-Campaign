"use server";
// Settings for live CRM connections (Raiser's Edge NXT, Salesforce). Owners and admins only.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { CRM_NAME, portfolios, syncStep } from "@/lib/crmlive";
import { SF_PROVIDER, sfSetupInfo, sfUsers } from "@/lib/sfsync";
import { applyOfficerLinks } from "@/lib/crmsave";
import type { FormState } from "./actions";

const manager = () => requireFeature("PIPELINE", canManageTeam);
const done = () => revalidatePath("/pipeline/import");
const current = (orgId: string) => db.crmConnection.findUnique({ where: { orgId }, select: { provider: true } });

/** Chooses the list or portfolio to keep in step. */
export async function chooseCrmList(_: FormState, fd: FormData): Promise<FormState> {
  const s = await manager();
  const conn = await current(s.org.id);
  if (!conn) return { error: "Connect your CRM first." };
  const id = String(fd.get("listId") ?? "");
  if (!id) return { error: "Choose a list." };
  const list = (await portfolios(s.org.id, conn.provider).catch(() => [])).find((l) => l.id === id);
  if (!list) return { error: `That list isn't in ${CRM_NAME[conn.provider] ?? "your CRM"} any more. Reload and choose again.` };
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { listId: list.id, listName: list.name.slice(0, 120), syncState: "", lastResult: "List chosen. Sync to bring its donors in." } });
  await audit(s, "crm.settings", "List", list.name);
  done();
  return { ok: `Keeping “${list.name}” in step. Choose Sync now to bring its donors in.` };
}

/** Turns sending contact reports to the CRM on or off. */
export async function setCrmWriteBack(_: FormState, fd: FormData): Promise<FormState> {
  const s = await manager();
  const conn = await current(s.org.id);
  if (!conn) return { error: "Connect your CRM first." };
  const on = fd.get("writeBack") === "on";
  const asks = conn.provider === SF_PROVIDER && fd.get("asksWriteBack") === "on";
  const conn2 = await db.crmConnection.findUnique({ where: { orgId: s.org.id }, select: { writeBack: true } });
  // Turning sending on starts from now, unless the manager asks for earlier reports too.
  const since = on && !conn2?.writeBack ? { writeBackSince: fd.get("older") === "on" ? null : new Date() } : {};
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { writeBack: on, asksWriteBack: asks, ...since } });
  await audit(s, "crm.settings", "Send to CRM", `reports ${on ? "on" : "off"}, asks ${asks ? "on" : "off"}`);
  done();
  const name = CRM_NAME[conn.provider] ?? "your CRM";
  const r = on ? `Contact reports logged here will go to ${name} at each sync.` : "Contact reports stay here; you can still download them for your CRM team.";
  return { ok: conn.provider === SF_PROVIDER ? `${r} ${asks ? "Asks recorded here will go to Salesforce as opportunities." : "Asks stay here."}` : r };
}

/** Removes the connection and its tokens. Donors, gifts and reports already brought in stay. */
export async function disconnectCrm(_: FormState, _fd: FormData): Promise<FormState> {
  const s = await manager();
  const conn = await current(s.org.id);
  await db.crmConnection.deleteMany({ where: { orgId: s.org.id } });
  await audit(s, "crm.disconnect", CRM_NAME[conn?.provider ?? ""] ?? "CRM");
  done();
  return { ok: "Disconnected. The sign-in CC held was deleted; donors already here stay." };
}

export type SyncResult = { done: boolean; message: string; step: string; calls: number };

/** One step of a sync; the page calls this again until it's done. */
export async function syncCrmNow(full = false): Promise<SyncResult> {
  const s = await manager();
  const conn = await current(s.org.id);
  if (!conn) return { done: true, message: "Not connected.", step: "", calls: 0 };
  const r = await syncStep(s.org.id, conn.provider, 40_000, { full: full === true });
  if (r.done) { await audit(s, "crm.sync", CRM_NAME[conn.provider] ?? "CRM", r.message.slice(0, 200)); done(); revalidatePath("/pipeline"); }
  return r;
}

/**
 * Saves which person here each Salesforce user is. Reports and asks already brought in move to the person chosen; with
 * the switch on, donors with no owner here get their Salesforce owner's match. Owners set here are never changed.
 */
export async function saveOfficerLinks(_: FormState, fd: FormData): Promise<FormState> {
  const s = await manager();
  const conn = await db.crmConnection.findUnique({ where: { orgId: s.org.id }, select: { provider: true } });
  if (!conn || conn.provider !== SF_PROVIDER) return { error: "Connect Salesforce first." };
  const campaign = await db.campaign.findUnique({ where: { orgId: s.org.id }, select: { id: true } });
  if (!campaign) return { error: "This account has no campaign yet." };
  const users = await sfUsers(s.org.id).catch(() => null);
  if (!users) return { error: "Salesforce didn't answer. Try again in a minute." };
  const members = new Set((await db.membership.findMany({ where: { orgId: s.org.id }, select: { userId: true } })).map((m) => m.userId));
  const before = new Map((await db.crmUserLink.findMany({ where: { orgId: s.org.id, provider: SF_PROVIDER } })).map((l) => [l.crmUserId, l]));
  let matched = 0;
  for (const u of users) {
    const v = String(fd.get(`u_${u.id}`) ?? "");
    const userId = v && members.has(v) ? v : null;
    const old = before.get(u.id);
    if (!old && !userId) continue;
    await db.crmUserLink.upsert({ where: { orgId_provider_crmUserId: { orgId: s.org.id, provider: SF_PROVIDER, crmUserId: u.id } }, create: { orgId: s.org.id, provider: SF_PROVIDER, crmUserId: u.id, crmName: u.name, userId }, update: { crmName: u.name, userId } });
    // A match that changed takes what it had credited with it.
    if (old?.userId && old.userId !== userId) {
      await db.contactReport.updateMany({ where: { prospect: { campaignId: campaign.id }, authorId: old.userId, authorName: { equals: u.name, mode: "insensitive" } }, data: { authorId: userId } });
      await db.ask.updateMany({ where: { campaignId: campaign.id, solicitorId: old.userId, solicitorName: { equals: u.name, mode: "insensitive" } }, data: { solicitorId: userId } });
    }
    if (userId) matched++;
  }
  const assign = fd.get("assignOwners") === "on";
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { assignOwners: assign } });
  const r = await applyOfficerLinks(s.org.id, campaign.id, assign);
  await audit(s, "crm.officers", "Salesforce", `${matched} matched; ${r.donors} donors assigned`);
  done();
  revalidatePath("/pipeline/import/officers");
  revalidatePath("/pipeline");
  const n = (k: number, one: string) => `${k.toLocaleString("en-US")} ${one}${k === 1 ? "" : "s"}`;
  return { ok: `Saved: ${n(matched, "Salesforce user")} matched to people here. ${n(r.reports, "contact report")} and ${n(r.asks, "ask")} newly credited${assign ? `, ${n(r.donors, "donor")} given an owner` : ""}. New syncs follow these matches.` };
}

/** Saves which of the school's own Salesforce fields CC reads, and which campaign types count as events. */
export async function saveFieldMap(_: FormState, fd: FormData): Promise<FormState> {
  const s = await manager();
  const info = await sfSetupInfo(s.org.id).catch(() => null);
  if (!info) return { error: "Salesforce didn't answer. Try again in a minute." };
  const one = (k: "officer" | "capacity" | "interests") => { const v = String(fd.get(k) ?? ""); return info[k].some((f) => f.name === v) ? v : undefined; };
  const eventTypes = fd.getAll("eventTypes").map(String).filter((t) => info.campaignTypes.includes(t));
  const map = { officer: one("officer"), capacity: one("capacity"), interests: one("interests"), eventTypes };
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { fieldMap: JSON.stringify(map), fullSyncAt: null } });
  await audit(s, "crm.settings", "Salesforce fields", JSON.stringify(map).slice(0, 300));
  done();
  revalidatePath("/pipeline/import/salesforce");
  return { ok: "Saved. The next sync reads every donor again with these fields (it may take a little longer than usual)." };
}
