"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseDateInput, todayUTC } from "@/lib/dates";
import { ACADEMY_SORT } from "@/lib/academy";
import { canManageTeam, canSeeTeamActivity } from "@/lib/permissions";
import type { FormState } from "./actions";

/** Managers and directors may assign learning and see readiness. */
async function canAssign() {
  const s = await requireSession();
  return { s, ok: canManageTeam(s.role) || canSeeTeamActivity(s) };
}

export async function assignLearning(_: FormState, fd: FormData): Promise<FormState> {
  const { s, ok } = await canAssign();
  if (!ok) return { error: "Only managers and directors can assign learning." };
  const courseId = String(fd.get("courseId") ?? "");
  const userId = String(fd.get("userId") ?? "");
  const due = parseDateInput(String(fd.get("due") ?? ""));
  const note = String(fd.get("note") ?? "").trim().slice(0, 300);
  if (!courseId) return { error: "Choose a module." };
  if (!due) return { error: "Choose a due date." };
  if (due < todayUTC()) return { error: "The due date can't be in the past." };
  // Academy modules (platform) or this organization's own courses.
  const course = await db.course.findFirst({ where: { id: courseId, OR: [{ orgId: s.org.id }, { org: { isPlatform: true }, sort: { gte: ACADEMY_SORT } }] }, select: { id: true, title: true } });
  if (!course) return { error: "That module wasn't found." };
  if (userId) {
    const m = await db.membership.findUnique({ where: { userId_orgId: { userId, orgId: s.org.id } } });
    if (!m) return { error: "That person isn't on your team." };
  }
  await db.assignment.create({ data: { orgId: s.org.id, courseId, userId: userId || null, dueDate: due, note, assignedById: s.user.id } });
  revalidatePath("/team/readiness");
  revalidatePath("/learn");
  return { ok: `Assigned "${course.title}".` };
}

export async function removeAssignment(fd: FormData) {
  const { s, ok } = await canAssign();
  if (!ok) return;
  await db.assignment.deleteMany({ where: { id: String(fd.get("id") ?? ""), orgId: s.org.id } });
  revalidatePath("/team/readiness");
  revalidatePath("/learn");
}

const pilotSchema = z.object({
  name: z.string().trim().min(1, "Your name is required.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid work email.").max(200),
  organization: z.string().trim().min(1, "Organization is required.").max(200),
  title: z.string().trim().max(120).default(""),
  sector: z.string().trim().max(60).default(""),
  teamSize: z.string().trim().max(30).default(""),
  message: z.string().trim().max(2000).default(""),
});

const recent = new Map<string, number>();

/** Public: a request for a pilot from the home page. */
export async function requestPilot(_: FormState, fd: FormData): Promise<FormState> {
  // A hidden field that people never fill in; bots usually do.
  if (String(fd.get("website") ?? "")) return { ok: "Thanks. We'll be in touch within one business day." };
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") obj[k] = v;
  const r = pilotSchema.safeParse(obj);
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form and try again." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  if ((recent.get(ip) ?? 0) > now - 30_000) return { error: "Please wait a moment before sending another request." };
  recent.set(ip, now);
  const dup = await db.pilotRequest.findFirst({ where: { email: r.data.email, createdAt: { gte: new Date(now - 86_400_000) } } });
  if (!dup) await db.pilotRequest.create({ data: r.data });
  return { ok: "Thanks. We'll be in touch within one business day to set up your pilot." };
}

/** CC Admin: mark a pilot request contacted, won or closed. */
export async function setPilotStatus(fd: FormData) {
  const s = await requireSession();
  if (!s.user.superAdmin) return;
  const status = String(fd.get("status") ?? "");
  if (!["NEW", "CONTACTED", "PILOT", "CUSTOMER", "CLOSED"].includes(status)) return;
  await db.pilotRequest.update({ where: { id: String(fd.get("id") ?? "") }, data: { status } });
  revalidatePath("/admin/pilots");
  revalidatePath("/admin");
}

/** One click from Team progress: a reminder at the top of the person's Your week, written from what they have open. */
export async function sendNudge(fd: FormData) {
  const { s, ok } = await canAssign();
  if (!ok) return;
  const userId = String(fd.get("userId") ?? "");
  if (!userId || userId === s.user.id) return;
  const m = await db.membership.findFirst({ where: { orgId: s.org.id, userId }, select: { userId: true } });
  if (!m) return;
  const recent = await db.nudge.findFirst({ where: { toUserId: userId, orgId: s.org.id, seenAt: null, createdAt: { gte: new Date(Date.now() - 3 * 86_400_000) } } });
  if (recent) return;
  const today = todayUTC();
  const open = await db.assignment.findMany({
    where: { orgId: s.org.id, OR: [{ userId }, { userId: null }], dueDate: { lt: today } },
    select: { dueDate: true, course: { select: { title: true, lessons: { select: { id: true } } } } },
    orderBy: { dueDate: "asc" },
  });
  const done = new Set((await db.lessonCompletion.findMany({ where: { userId }, select: { lessonId: true } })).map((d) => d.lessonId));
  const late = open.find((a) => a.course.lessons.some((l) => !done.has(l.id)));
  const practised = await db.simSession.count({ where: { userId, orgId: s.org.id, score: { not: null }, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } });
  const [text, href] = late
    ? [`Please finish “${late.course.title}”. It was due ${late.dueDate.toISOString().slice(0, 10)}.`, "/learn"]
    : s.org.features.includes("SIMULATOR") && !practised
      ? ["Have a practice donor meeting this week. It's 35% of your readiness.", "/simulator"]
      : ["Keep going: your next lesson and practice steps are on My progress.", "/progress"];
  await db.nudge.create({ data: { orgId: s.org.id, toUserId: userId, fromUserId: s.user.id, text, href } });
  revalidatePath("/team/readiness");
}

export async function dismissNudge(fd: FormData) {
  const s = await requireSession();
  await db.nudge.updateMany({ where: { id: String(fd.get("id") ?? ""), toUserId: s.user.id }, data: { seenAt: new Date() } });
  revalidatePath("/dashboard");
}
