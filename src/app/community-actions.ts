"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { GROUP_BY_SLUG } from "@/lib/community";
import { canSeeCohort } from "@/lib/cohorts";
import type { FormState } from "./actions";

const required = (label: string, max: number) => z.string().trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);

function parse<T extends z.ZodTypeAny>(schema: T, fd: FormData): { data: z.infer<T> } | { error: string } {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  const r = schema.safeParse(obj);
  return r.success ? { data: r.data } : { error: r.error.issues[0]?.message ?? "Check the form and try again." };
}

/** A simple brake on floods: at most 20 posts in 10 minutes per person. */
async function tooFast(userId: string) {
  const since = new Date(Date.now() - 10 * 60_000);
  const [t, r] = await Promise.all([
    db.thread.count({ where: { authorId: userId, createdAt: { gte: since } } }),
    db.reply.count({ where: { authorId: userId, createdAt: { gte: since } } }),
  ]);
  return t + r >= 20;
}

const refresh = (group?: string) => {
  revalidatePath("/community");
  if (group) revalidatePath(`/community/${group}`);
  revalidatePath("/feed");
};

export async function startThread(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(
    z.object({
      group: z.string().refine((g) => g in GROUP_BY_SLUG || g === "cohort", "Choose a group."),
      cohortId: z.string().optional(),
      title: required("A title", 200),
      body: required("Your post", 10_000),
    }),
    fd,
  );
  if ("error" in r) return r;
  const cohortId = r.data.group === "cohort" ? r.data.cohortId ?? "" : null;
  if (cohortId !== null && (!cohortId || !(await canSeeCohort(s, cohortId)))) return { error: "You're not in that group." };
  if (await tooFast(s.user.id)) return { error: "You're posting very quickly. Wait a few minutes and try again." };
  const t = await db.thread.create({ data: { group: r.data.group, title: r.data.title, body: r.data.body, cohortId, authorId: s.user.id, orgId: s.org.id } });
  refresh(r.data.group);
  redirect(`/community/t/${t.id}`);
}

export async function postReply(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(z.object({ threadId: z.string().min(1), body: required("Your reply", 10_000) }), fd);
  if ("error" in r) return r;
  const thread = await db.thread.findUnique({ where: { id: r.data.threadId }, select: { id: true, group: true, cohortId: true } });
  if (!thread || !(await canSeeCohort(s, thread.cohortId))) return { error: "This discussion no longer exists." };
  if (await tooFast(s.user.id)) return { error: "You're posting very quickly. Wait a few minutes and try again." };
  await db.$transaction([
    db.reply.create({ data: { threadId: thread.id, body: r.data.body, authorId: s.user.id, orgId: s.org.id } }),
    db.thread.update({ where: { id: thread.id }, data: { replyCount: { increment: 1 }, lastActivityAt: new Date() } }),
  ]);
  refresh(thread.group);
  revalidatePath(`/community/t/${thread.id}`);
  return { ok: "Reply posted." };
}

export async function deleteThread(fd: FormData) {
  const s = await requireSession();
  const id = String(fd.get("id"));
  const t = await db.thread.findFirst({ where: { id, authorId: s.user.id }, select: { group: true } });
  if (!t) return;
  await db.thread.delete({ where: { id } });
  refresh(t.group);
  redirect(`/community/${t.group}`);
}

export async function deleteReply(fd: FormData) {
  const s = await requireSession();
  const id = String(fd.get("id"));
  const r = await db.reply.findFirst({ where: { id, authorId: s.user.id }, select: { threadId: true } });
  if (!r) return;
  await db.$transaction([
    db.reply.delete({ where: { id } }),
    db.thread.update({ where: { id: r.threadId }, data: { replyCount: { decrement: 1 } } }),
  ]);
  revalidatePath(`/community/t/${r.threadId}`);
  refresh();
}

/** People can fix their own discussion post or reply. Only the author can edit. */
export async function editThread(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(z.object({ id: z.string().min(1), title: required("A title", 200), body: required("Your post", 10_000) }), fd);
  if ("error" in r) return r;
  const t = await db.thread.findFirst({ where: { id: r.data.id, authorId: s.user.id }, select: { group: true } });
  if (!t) return { error: "You can only edit your own posts." };
  await db.thread.update({ where: { id: r.data.id }, data: { title: r.data.title, body: r.data.body, editedAt: new Date() } });
  revalidatePath(`/community/t/${r.data.id}`);
  refresh(t.group);
  return { ok: "Saved." };
}

export async function editReply(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = parse(z.object({ id: z.string().min(1), body: required("Your reply", 10_000) }), fd);
  if ("error" in r) return r;
  const reply = await db.reply.findFirst({ where: { id: r.data.id, authorId: s.user.id }, select: { threadId: true } });
  if (!reply) return { error: "You can only edit your own replies." };
  await db.reply.update({ where: { id: r.data.id }, data: { body: r.data.body, editedAt: new Date() } });
  revalidatePath(`/community/t/${reply.threadId}`);
  return { ok: "Saved." };
}

/** Like or unlike a discussion post or a reply. Clicking again takes the like back. */
export async function toggleLike(fd: FormData) {
  const s = await requireSession();
  const kind = String(fd.get("kind"));
  const id = String(fd.get("id"));
  if (kind === "thread") {
    const t = await db.thread.findUnique({ where: { id }, select: { id: true, cohortId: true } });
    if (!t || !(await canSeeCohort(s, t.cohortId))) return;
    const key = { threadId_userId: { threadId: id, userId: s.user.id } };
    if (await db.threadLike.findUnique({ where: key })) await db.threadLike.delete({ where: key });
    else await db.threadLike.create({ data: { threadId: id, userId: s.user.id } });
    revalidatePath(`/community/t/${id}`);
  } else if (kind === "reply") {
    const r = await db.reply.findUnique({ where: { id }, select: { threadId: true, thread: { select: { cohortId: true } } } });
    if (!r || !(await canSeeCohort(s, r.thread.cohortId))) return;
    const key = { replyId_userId: { replyId: id, userId: s.user.id } };
    if (await db.replyLike.findUnique({ where: key })) await db.replyLike.delete({ where: key });
    else await db.replyLike.create({ data: { replyId: id, userId: s.user.id } });
    revalidatePath(`/community/t/${r.threadId}`);
  }
}
