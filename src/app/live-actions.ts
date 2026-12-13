"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { findVisibleEvent } from "@/lib/live-access";
import { sendRegistrationConfirmation } from "@/lib/reminders";
import type { FormState } from "./actions";

const refresh = (id: string) => {
  revalidatePath(`/live/e/${id}`);
  revalidatePath("/live");
};

export async function register(fd: FormData) {
  const s = await requireSession();
  const ev = await findVisibleEvent(s, String(fd.get("id")));
  if (!ev || !ev.registration) return;
  if (fd.get("cancel") === "1") {
    await db.eventRegistration.deleteMany({ where: { eventId: ev.id, userId: s.user.id } });
  } else {
    if (ev.capacity && (await db.eventRegistration.count({ where: { eventId: ev.id } })) >= ev.capacity) return;
    const had = await db.eventRegistration.findUnique({ where: { eventId_userId: { eventId: ev.id, userId: s.user.id } } });
    if (!had) {
      await db.eventRegistration.create({ data: { eventId: ev.id, userId: s.user.id, orgId: s.org.id } });
      await sendRegistrationConfirmation(s.user.id, ev.id);
    }
  }
  refresh(ev.id);
}

export async function addNote(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireSession();
  const r = z.object({ id: z.string(), kind: z.enum(["PLUS", "DELTA", "IDEA", "QUESTION"]), body: z.string().trim().min(1, "Write your note.").max(1000, "Keep notes under 1,000 characters.") }).safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0].message };
  const ev = await findVisibleEvent(s, r.data.id);
  if (!ev) return { error: "That event isn't available." };
  if ((await db.eventNote.count({ where: { userId: s.user.id, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } })) >= 20) return { error: "You're adding notes very quickly. Wait a few minutes." };
  await db.eventNote.create({ data: { eventId: ev.id, userId: s.user.id, orgId: s.org.id, kind: r.data.kind, body: r.data.body } });
  refresh(ev.id);
  return { ok: "Added." };
}

/** One vote per person per note; voting again takes it back. */
export async function voteNote(fd: FormData) {
  const s = await requireSession();
  const note = await db.eventNote.findUnique({ where: { id: String(fd.get("id")) } });
  if (!note || !(await findVisibleEvent(s, note.eventId))) return;
  const key = { noteId_userId: { noteId: note.id, userId: s.user.id } };
  if (await db.eventNoteVote.findUnique({ where: key })) {
    await db.$transaction([db.eventNoteVote.delete({ where: key }), db.eventNote.update({ where: { id: note.id }, data: { votes: { decrement: 1 } } })]);
  } else {
    await db.$transaction([db.eventNoteVote.create({ data: { noteId: note.id, userId: s.user.id } }), db.eventNote.update({ where: { id: note.id }, data: { votes: { increment: 1 } } })]);
  }
  refresh(note.eventId);
}

export async function deleteNote(fd: FormData) {
  const s = await requireSession();
  const note = await db.eventNote.findUnique({ where: { id: String(fd.get("id")) } });
  if (!note || (note.userId !== s.user.id && !s.user.superAdmin)) return;
  await db.eventNote.delete({ where: { id: note.id } });
  refresh(note.eventId);
}
