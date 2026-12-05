"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { FEATURE_KEYS } from "@/lib/features";
import { slugify } from "@/lib/slug";
import type { FormState } from "./actions";

const id = (fd: FormData, k = "id") => String(fd.get(k) ?? "");
const refresh = () => revalidatePath("/", "layout");

export async function setFeatures(_: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const features = FEATURE_KEYS.filter((f) => fd.get("f_" + f) === "on");
  const plan = z.enum(["STARTER", "PRO", "CAMPAIGN"]).safeParse(fd.get("plan"));
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org) return { error: "Organization not found." };
  await db.organization.update({
    where: { id: org.id },
    data: {
      features,
      ...(plan.success ? { plan: plan.data } : {}),
      // Turning the podcast on answers any pending request.
      ...(features.includes("PODCAST") ? { podcastRequestedAt: null } : {}),
    },
  });
  refresh();
  return { ok: "Saved. Changes apply on their next page view." };
}

export async function setSuspended(fd: FormData) {
  await requireSuperAdmin();
  const suspend = fd.get("suspend") === "1";
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org || org.isPlatform) return;
  await db.organization.update({ where: { id: org.id }, data: { suspendedAt: suspend ? new Date() : null } });
  refresh();
}

export async function decidePodcast(fd: FormData) {
  await requireSuperAdmin();
  const org = await db.organization.findUnique({ where: { id: id(fd) } });
  if (!org) return;
  const approve = fd.get("approve") === "1";
  await db.organization.update({
    where: { id: org.id },
    data: { podcastRequestedAt: null, ...(approve ? { features: Array.from(new Set([...org.features, "PODCAST"])) } : {}) },
  });
  refresh();
}

export async function setSuperAdmin(fd: FormData) {
  const s = await requireSuperAdmin();
  const userId = id(fd);
  if (userId === s.user.id) return; // can't remove yourself
  await db.user.update({ where: { id: userId }, data: { isSuperAdmin: fd.get("on") === "1" } });
  refresh();
}

export async function saveCohort(_: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const r = z
    .object({ id: z.string().optional(), name: z.string().trim().min(2, "Give the group a name.").max(80), description: z.string().trim().max(400) })
    .safeParse({ id: fd.get("id") || undefined, name: fd.get("name"), description: fd.get("description") ?? "" });
  if (!r.success) return { error: r.error.issues[0].message };
  if (r.data.id) {
    await db.cohort.update({ where: { id: r.data.id }, data: { name: r.data.name, description: r.data.description } });
    refresh();
    return { ok: "Saved." };
  }
  let slug = slugify(r.data.name) || "group";
  if (await db.cohort.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const c = await db.cohort.create({ data: { name: r.data.name, description: r.data.description, slug } });
  refresh();
  redirect(`/admin/groups/${c.id}`);
}

export async function deleteCohort(fd: FormData) {
  await requireSuperAdmin();
  await db.cohort.deleteMany({ where: { id: id(fd) } });
  refresh();
  redirect("/admin/groups");
}

export async function setCohortOrg(fd: FormData) {
  await requireSuperAdmin();
  const cohortId = id(fd, "cohortId");
  const orgId = id(fd, "orgId");
  if (fd.get("on") === "1") {
    await db.cohortOrg.upsert({ where: { cohortId_orgId: { cohortId, orgId } }, create: { cohortId, orgId }, update: {} });
  } else {
    await db.cohortOrg.deleteMany({ where: { cohortId, orgId } });
  }
  refresh();
}

/** Removes community content anywhere on the platform. */
export async function moderate(fd: FormData) {
  await requireSuperAdmin();
  const kind = String(fd.get("kind"));
  const target = id(fd);
  if (kind === "thread") await db.thread.deleteMany({ where: { id: target } });
  if (kind === "reply") {
    const r = await db.reply.findUnique({ where: { id: target } });
    if (r) await db.$transaction([db.reply.delete({ where: { id: target } }), db.thread.update({ where: { id: r.threadId }, data: { replyCount: { decrement: 1 } } })]);
  }
  if (kind === "share") await db.share.deleteMany({ where: { id: target } });
  if (kind === "comment") {
    const c = await db.comment.findUnique({ where: { id: target } });
    if (c) {
      await db.comment.delete({ where: { id: target } });
      if (c.storyId) await db.story.update({ where: { id: c.storyId }, data: { commentCount: { decrement: 1 } } });
      if (c.shareId) await db.share.update({ where: { id: c.shareId }, data: { commentCount: { decrement: 1 } } });
    }
  }
  refresh();
  const back = String(fd.get("back") ?? "");
  if (back.startsWith("/") && !back.startsWith("//")) redirect(back);
}
