// Tavus calls this when a video conversation changes state. When the transcript is ready,
// it becomes the meeting transcript so the debrief can score it.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { checkVideoToken } from "@/lib/tavus";
import type { Line } from "@/lib/simulator";

type Event = { event_type?: string; conversation_id?: string; properties?: { transcript?: { role?: string; content?: string }[] } };

export async function POST(req: Request) {
  const u = new URL(req.url);
  const sim = u.searchParams.get("sim") ?? "";
  if (!checkVideoToken(sim, u.searchParams.get("token") ?? "")) return NextResponse.json({ ok: false }, { status: 401 });
  const e = (await req.json().catch(() => ({}))) as Event;
  const s = await db.simSession.findUnique({ where: { id: sim }, select: { id: true, videoId: true, videoEnd: true, transcript: true } });
  if (!s || !s.videoId || (e.conversation_id && e.conversation_id !== s.videoId)) return NextResponse.json({ ok: true });
  if (e.event_type === "system.shutdown" && !s.videoEnd) await db.simSession.update({ where: { id: s.id }, data: { videoEnd: new Date() } });
  if (e.event_type === "application.transcription_ready" && Array.isArray(e.properties?.transcript)) {
    const lines: Line[] = e.properties.transcript
      .filter((t) => (t.role === "user" || t.role === "assistant") && t.content?.trim())
      .map((t) => ({ role: t.role === "user" ? "you" : "donor", text: t.content!.trim().slice(0, 1500) }));
    if (lines.length) await db.simSession.update({ where: { id: s.id }, data: { transcript: [...(s.transcript as Line[]), ...lines].slice(-120), videoEnd: s.videoEnd ?? new Date() } });
  }
  return NextResponse.json({ ok: true });
}
