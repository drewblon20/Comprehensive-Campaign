"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { embedUrl, isUploadedVideo, VIDEO_CATEGORIES } from "@/lib/video";
import type { FormState } from "./actions";

/** Who may change videos for a scope: CC admins for the platform library, owners and admins for their own team. */
async function scopeOrg(scope: string): Promise<string | null> {
  const s = await requireSession();
  if (scope === "platform") {
    if (!s.user.superAdmin) return null;
    const cc = await db.organization.findFirst({ where: { isPlatform: true }, select: { id: true } });
    return cc?.id ?? null;
  }
  return canManageTeam(s.role) ? s.org.id : null;
}

const refresh = () => {
  revalidatePath("/learn/videos");
  revalidatePath("/admin/videos");
};

const VideoSchema = z.object({
  title: z.string().trim().min(3, "Give the video a title.").max(160),
  description: z.string().trim().max(3000).default(""),
  url: z.string().trim().refine((u) => !!embedUrl(u) || isUploadedVideo(u), "Use a YouTube, Vimeo or Loom link, or upload a video file."),
  category: z.string().refine((c) => VIDEO_CATEGORIES.includes(c), "Choose a category."),
  minutes: z.preprocess((v) => (v === "" || v == null ? 0 : v), z.coerce.number().int().min(0).max(600)),
  presenter: z.string().trim().max(160).default(""),
});

export async function addVideo(_: FormState, fd: FormData): Promise<FormState> {
  const orgId = await scopeOrg(String(fd.get("scope") ?? ""));
  if (!orgId) return { error: "You can't add videos here." };
  const r = VideoSchema.safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  const last = await db.videoTraining.aggregate({ where: { orgId }, _max: { sort: true } });
  await db.videoTraining.create({ data: { ...r.data, orgId, sort: (last._max.sort ?? 0) + 1 } });
  refresh();
  return { ok: `Added "${r.data.title}".` };
}

async function ownVideo(fd: FormData) {
  const v = await db.videoTraining.findUnique({ where: { id: String(fd.get("id") ?? "") }, include: { org: { select: { isPlatform: true } } } });
  if (!v) return null;
  const orgId = await scopeOrg(v.org.isPlatform ? "platform" : "org");
  return orgId === v.orgId ? v : null;
}

export async function toggleVideo(fd: FormData) {
  const v = await ownVideo(fd);
  if (!v) return;
  await db.videoTraining.update({ where: { id: v.id }, data: { published: !v.published } });
  refresh();
}

export async function deleteVideo(fd: FormData) {
  const v = await ownVideo(fd);
  if (!v) return;
  await db.videoTraining.delete({ where: { id: v.id } });
  refresh();
}

export async function markWatched(fd: FormData) {
  const s = await requireSession();
  const id = String(fd.get("id") ?? "");
  const v = await db.videoTraining.findFirst({ where: { id, published: true, OR: [{ orgId: s.org.id }, { org: { isPlatform: true } }] }, select: { id: true } });
  if (!v) return;
  await db.videoView.upsert({ where: { userId_videoId: { userId: s.user.id, videoId: v.id } }, create: { userId: s.user.id, videoId: v.id }, update: {} });
  revalidatePath("/learn/videos");
  revalidatePath(`/learn/videos/${v.id}`);
}

/** CC admins attach the video file (or a YouTube, Vimeo or Loom link) to a CC Academy entry; that also publishes it. */
export async function setAcademyVideo(id: string, url: string): Promise<{ error?: string }> {
  const s = await requireSession();
  if (!s.user.superAdmin) return { error: "Only CC admins can do this." };
  const u = url.trim();
  if (!embedUrl(u) && !isUploadedVideo(u)) return { error: "Use an uploaded file or a YouTube, Vimeo or Loom link." };
  const v = await db.videoTraining.findFirst({ where: { id, academyNo: { not: null }, org: { isPlatform: true } }, select: { id: true } });
  if (!v) return { error: "That academy video wasn't found." };
  await db.videoTraining.update({ where: { id: v.id }, data: { url: u, published: true } });
  refresh();
  return {};
}
