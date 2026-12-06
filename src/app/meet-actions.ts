"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireFeature } from "@/lib/auth";
import type { FormState } from "./actions";

/** A private video room. Jitsi Meet rooms need no account to join; the host signs in to open the room. */
const newRoom = () => `https://meet.jit.si/TheComprehensiveCampaign-${randomBytes(9).toString("base64url")}`;

const refresh = () => {
  revalidatePath("/meet");
  revalidatePath("/live");
};

export async function requestMeeting(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("LIVE");
  const r = z
    .object({
      hostId: z.string().min(1),
      topic: z.string().trim().min(3, "What would you like to talk about?").max(160),
      message: z.string().trim().max(2000),
      proposed: z.string().trim().min(3, "Suggest a few days and times that work for you.").max(300),
      minutes: z.coerce.number().int().refine((n) => [15, 30, 45, 60].includes(n)),
      openToAll: z.string().optional(),
    })
    .safeParse(Object.fromEntries(fd));
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Check the form." };
  const d = r.data;
  if (d.hostId === s.user.id) return { error: "You can't request a conversation with yourself." };
  const host = await db.user.findUnique({ where: { id: d.hostId }, select: { openToTalk: true, talkMinTier: true, talkMaxTier: true } });
  if (!host?.openToTalk) return { error: "This person isn't taking conversation requests right now." };
  const mine = await myTier(s.user.id, s.org.id);
  if (mine !== null && (mine < host.talkMinTier || mine > host.talkMaxTier)) return { error: `This person takes requests from tiers ${host.talkMinTier} to ${host.talkMaxTier}. Your tier is ${mine}.` };
  const recent = await db.meeting.count({ where: { requesterId: s.user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (recent >= 10) return { error: "You've sent 10 requests today. Try again tomorrow." };
  const pending = await db.meeting.count({ where: { requesterId: s.user.id, hostId: d.hostId, status: "PENDING" } });
  if (pending) return { error: "You already have a request waiting with this person." };
  await db.meeting.create({ data: { requesterId: s.user.id, hostId: d.hostId, topic: d.topic, message: d.message, proposed: d.proposed, minutes: d.minutes, openToAll: d.openToAll === "on" } });
  refresh();
  redirect("/meet?sent=1");
}

/** The requester's own tier: the approved tier at their current organization (null for CC staff). */
async function myTier(userId: string, orgId: string): Promise<number | null> {
  const m = await db.membership.findUnique({ where: { userId_orgId: { userId, orgId } }, select: { tier: true } });
  return m?.tier ?? null;
}

/** The host accepts with a time (and gets a video room), or declines. */
export async function respondMeeting(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("LIVE");
  const accept = fd.get("decision") === "accept";
  const m = await db.meeting.findFirst({ where: { id: String(fd.get("id") ?? ""), hostId: s.user.id, status: "PENDING" } });
  if (!m) return { error: "That request was already answered or withdrawn." };
  const reply = String(fd.get("reply") ?? "").trim().slice(0, 1000);
  if (!accept) {
    await db.meeting.update({ where: { id: m.id }, data: { status: "DECLINED", reply } });
    refresh();
    return { ok: "Declined. They'll see your note." };
  }
  const iso = String(fd.get("scheduledAtISO") ?? "");
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return { error: "Choose a date and time." };
  if (at < Date.now() - 3600_000) return { error: "Choose a time in the future." };
  await db.meeting.update({ where: { id: m.id }, data: { status: "ACCEPTED", scheduledAt: new Date(at), roomUrl: newRoom(), reply } });
  refresh();
  return { ok: "Scheduled. It's on both of your calendars with a video room link." };
}

export async function cancelMeeting(fd: FormData) {
  const s = await requireFeature("LIVE");
  const id = String(fd.get("id") ?? "");
  await db.meeting.updateMany({
    where: { id, OR: [{ requesterId: s.user.id }, { hostId: s.user.id }], status: { in: ["PENDING", "ACCEPTED"] } },
    data: { status: "CANCELED" },
  });
  refresh();
}
