"use server";
// Settings for live CRM connections (Raiser's Edge NXT, Salesforce). Owners and admins only.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { CRM_NAME, portfolios, syncStep } from "@/lib/crmlive";
import { SF_PROVIDER } from "@/lib/sfsync";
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
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { writeBack: on, asksWriteBack: asks } });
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
