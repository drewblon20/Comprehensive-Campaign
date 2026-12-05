"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { fetchPreview, isPublicHttps } from "@/lib/og";
import { embedUrl } from "@/lib/video";
import type { FormState } from "./actions";

function parse<T extends z.ZodTypeAny>(schema: T, fd: FormData): { data: z.infer<T> } | { error: string } {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  const r = schema.safeParse(obj);
  return r.success ? { data: r.data } : { error: r.error.issues[0]?.message ?? "Check the form and try again." };
}

async function tooFast(userId: string) {
  const since = new Date(Date.now() - 10 * 60_000);
  const [a, b] = await Promise.all([
    db.comment.count({ where: { authorId: userId, createdAt: { gte: since } } }),
    db.share.count({ where: { authorId: userId, createdAt: { gte: since } } }),
  ]);
  return a + b >= 20;
}

/** Share a link, story or video with every organization. */
export async function shareWithEveryone(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(
    z.object({
      kind: z.enum(["LINK", "STORY", "VIDEO"]),
      url: z.string().trim().max(1000).refine((u) => u === "" || isPublicHttps(u), "Links must be a public address starting with https://"),
      title: z.string().trim().max(200),
      body: z.string().trim().max(5000),
    }),
    fd,
  );
  if ("error" in r) return r;
  const d = r.data;
  if (d.kind !== "STORY" && !d.url) return { error: "Add the link." };
  if (d.kind === "VIDEO" && !embedUrl(d.url)) return { error: "Videos need a YouTube or Vimeo link." };
  if (d.kind === "STORY" && !d.body) return { error: "Write your story." };
  if (await tooFast(s.user.id)) return { error: "You're posting very quickly. Wait a few minutes and try again." };
  const preview = d.url && d.kind === "LINK" ? await fetchPreview(d.url, 5000) : null;
  const title = d.title || preview?.title || "";
  if (!title) return { error: "Add a title." };
  await db.share.create({
    data: { kind: d.kind, url: d.url, title, body: d.body || (d.kind === "LINK" ? preview?.description ?? "" : ""), imageUrl: preview?.image ?? "", authorId: s.user.id, orgId: s.org.id },
  });
  revalidatePath("/feed");
  return { ok: "Shared with every organization on The Comprehensive Campaign." };
}

export async function deleteShare(fd: FormData) {
  const s = await requireSession();
  await db.share.deleteMany({ where: { id: String(fd.get("id")), authorId: s.user.id } });
  revalidatePath("/feed");
  redirect("/feed?tab=shared");
}

export async function postComment(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(z.object({ storyId: z.string().optional(), shareId: z.string().optional(), body: z.string().trim().min(1, "Write a comment.").max(4000, "That comment is too long.") }), fd);
  if ("error" in r) return r;
  const { storyId, shareId, body } = r.data;
  if (!storyId === !shareId) return { error: "Something went wrong. Reload and try again." };
  if (await tooFast(s.user.id)) return { error: "You're commenting very quickly. Wait a few minutes and try again." };
  if (storyId) {
    if (!(await db.story.findUnique({ where: { id: storyId }, select: { id: true } }))) return { error: "That story is no longer available." };
    await db.$transaction([
      db.comment.create({ data: { storyId, body, authorId: s.user.id, orgId: s.org.id } }),
      db.story.update({ where: { id: storyId }, data: { commentCount: { increment: 1 } } }),
    ]);
    revalidatePath(`/feed/story/${storyId}`);
  } else if (shareId) {
    if (!(await db.share.findUnique({ where: { id: shareId }, select: { id: true } }))) return { error: "That post was removed." };
    await db.$transaction([
      db.comment.create({ data: { shareId, body, authorId: s.user.id, orgId: s.org.id } }),
      db.share.update({ where: { id: shareId }, data: { commentCount: { increment: 1 } } }),
    ]);
    revalidatePath(`/feed/share/${shareId}`);
  }
  revalidatePath("/feed");
  return { ok: "Comment posted." };
}

export async function deleteComment(fd: FormData) {
  const s = await requireSession();
  const c = await db.comment.findFirst({ where: { id: String(fd.get("id")), authorId: s.user.id } });
  if (!c) return;
  await db.comment.delete({ where: { id: c.id } });
  if (c.storyId) await db.story.update({ where: { id: c.storyId }, data: { commentCount: { decrement: 1 } } });
  if (c.shareId) await db.share.update({ where: { id: c.shareId }, data: { commentCount: { decrement: 1 } } });
  revalidatePath("/feed");
  revalidatePath(c.storyId ? `/feed/story/${c.storyId}` : `/feed/share/${c.shareId}`);
}
