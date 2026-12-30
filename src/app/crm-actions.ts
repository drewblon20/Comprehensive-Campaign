"use server";
// Settings for the live Raiser's Edge NXT connection. Owners and admins only.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { constituentLists, runSync, type SyncResult } from "@/lib/crmsync";
import type { FormState } from "./actions";

const manager = () => requireFeature("PIPELINE", canManageTeam);
const done = () => revalidatePath("/pipeline/import");

/** Chooses the saved constituent list to keep in step (an officer's portfolio, say). */
export async function chooseCrmList(_: FormState, fd: FormData): Promise<FormState> {
  const s = await manager();
  const id = String(fd.get("listId") ?? "");
  if (!id) return { error: "Choose a list." };
  const list = (await constituentLists(s.org.id).catch(() => [])).find((l) => l.id === id);
  if (!list) return { error: "That list isn't in Raiser's Edge any more. Reload and choose again." };
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { listId: list.id, listName: (list.name ?? "").slice(0, 120), syncState: "", lastResult: "List chosen. Sync to bring its donors in." } });
  await audit(s, "crm.settings", "List", list.name ?? list.id);
  done();
  return { ok: `Keeping “${list.name}” in step. Choose Sync now to bring its donors in.` };
}

/** Turns sending contact reports to Raiser's Edge on or off. */
export async function setCrmWriteBack(_: FormState, fd: FormData): Promise<FormState> {
  const s = await manager();
  const on = fd.get("writeBack") === "on";
  await db.crmConnection.update({ where: { orgId: s.org.id }, data: { writeBack: on } });
  await audit(s, "crm.settings", "Send reports", on ? "on" : "off");
  done();
  return { ok: on ? "Contact reports logged here will go to Raiser's Edge as completed actions at each sync." : "Contact reports stay here; you can still download them for your CRM team." };
}

/** Removes the connection and its tokens. Donors, gifts and reports already brought in stay. */
export async function disconnectCrm(_: FormState, _fd: FormData): Promise<FormState> {
  const s = await manager();
  await db.crmConnection.deleteMany({ where: { orgId: s.org.id } });
  await audit(s, "crm.disconnect", "Raiser's Edge NXT");
  done();
  return { ok: "Disconnected. The sign-in was deleted; donors already here stay. You can also withdraw the app in Raiser's Edge NXT." };
}

/** One step of a sync; the page calls this again until it's done. */
export async function syncCrmNow(): Promise<SyncResult> {
  const s = await manager();
  const r = await runSync(s.org.id, 40_000);
  if (r.done) { await audit(s, "crm.sync", "Raiser's Edge NXT", r.message.slice(0, 200)); done(); revalidatePath("/pipeline"); }
  return r;
}
