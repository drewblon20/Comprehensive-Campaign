"use server";
// Bulk changes to many donors at once, always after a preview. Owners and admins only; every change is logged.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import { canManageTeam, isStaff } from "@/lib/permissions";
import { audit } from "@/lib/audit";
import { todayUTC } from "@/lib/dates";

export async function applyBulk(fd: FormData) {
  const s = await requireFeature("PIPELINE");
  if (!canManageTeam(s.role)) redirect("/pipeline");
  const ids = fd.getAll("ids").map(String).slice(0, 500);
  const act = String(fd.get("act") ?? "");
  const donors = await db.prospect.findMany({ where: { id: { in: ids }, campaign: { orgId: s.org.id } }, select: { id: true, ownerId: true, owner: { select: { name: true } } } });
  if (!donors.length) redirect("/pipeline");
  const today = todayUTC();
  if (act === "reassign") {
    const to = String(fd.get("to") ?? "");
    const dest = await db.membership.findFirst({ where: { orgId: s.org.id, userId: to }, select: { role: true, user: { select: { name: true } } } });
    if (!dest || !isStaff(dest.role)) redirect("/pipeline");
    const moving = donors.filter((d) => d.ownerId !== to);
    await db.$transaction([
      db.prospect.updateMany({ where: { id: { in: moving.map((d) => d.id) } }, data: { ownerId: to } }),
      db.contactReport.createMany({ data: moving.map((d) => ({ prospectId: d.id, authorId: s.user.id, authorName: s.user.name ?? "", date: today, kind: "HANDOFF", summary: `Relationship handed from ${d.owner?.name || "no one"} to ${dest.user.name}.`, nextStep: "" })) }),
      db.stewardTask.updateMany({ where: { prospectId: { in: moving.map((d) => d.id) }, doneOn: null }, data: { ownerId: to } }),
    ]);
    await audit(s, "portfolio.bulk-reassign", to, `${moving.length} donors to ${dest.user.name}`);
    revalidatePath("/pipeline");
    redirect(`/pipeline?done=${encodeURIComponent(`${moving.length} ${moving.length === 1 ? "donor" : "donors"} moved to ${dest.user.name}`)}`);
  }
  if (act === "followup") {
    const on = String(fd.get("on") ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || new Date(on + "T00:00:00Z") < today) redirect("/pipeline");
    await db.prospect.updateMany({ where: { id: { in: donors.map((d) => d.id) } }, data: { followUpOn: new Date(on + "T00:00:00Z") } });
    await audit(s, "portfolio.bulk-followup", "", `${donors.length} donors, ${on}`);
    revalidatePath("/pipeline");
    redirect(`/pipeline?done=${encodeURIComponent(`Follow-up set for ${donors.length} ${donors.length === 1 ? "donor" : "donors"}`)}`);
  }
  redirect("/pipeline");
}
