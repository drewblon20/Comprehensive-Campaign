"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireFeature, requireSession } from "@/lib/auth";
import type { FormState } from "./actions";
import type { Persona } from "@/lib/simulator";
import { CALL_MINUTES, VOICEMAIL_SECONDS, callPrompt, newCall, officerCallPrompt, pickUpLine, scoreCall, scoreVoicemail, whoAnswers, type CallFeedback, type CallSetup, type Said, type VoicemailFeedback } from "@/lib/coldcall";
import { deleteVideo, endVideo, fetchTranscript, startPhoneCall, sweepOpenVideos, videoEnabled } from "@/lib/tavus";
import { knowledgeText, officerName } from "@/lib/officer";
import { loadKnowledge } from "./sim-actions";
import { callsThisMonth } from "@/lib/call-usage";

import type { CallPersona } from "@/lib/call-usage";

/** Places a practice call. The person chooses who answers (or random), the situation, the mood and the difficulty. */
export async function startCall(_: FormState, fd: FormData): Promise<FormState> {
  const s = await requireFeature("SIMULATOR");
  if (!videoEnabled()) return { error: "Phone practice needs the voice service, which isn't set up yet." };
  const v = (k: string) => String(fd.get(k) ?? "");
  const school = s.org.name.replace(/\s*\(demo\)\s*$/i, "");
  const { persona, call } = newCall({ answerer: v("answerer"), situation: v("situation"), mood: v("mood"), difficulty: v("difficulty") }, school);
  return place(s, persona, call, v("seat") === "donor" ? "donor" : "pro");
}

/** Calls the same person again, the same way: a second try after the debrief. */
export async function redialCall(fd: FormData) {
  const s = await requireFeature("SIMULATOR");
  const sim = await ownCall(String(fd.get("id") ?? ""));
  if (!sim) redirect("/simulator/call");
  const { call, caller: _caller, ...persona } = sim.persona as unknown as CallPersona;
  const r = await place(s, persona, call, sim.seat === "donor" ? "donor" : "pro");
  if (r?.error) redirect(`/simulator/call?error=${encodeURIComponent(r.error)}`);
}

async function place(s: Awaited<ReturnType<typeof requireFeature>>, persona: Persona, call: CallSetup, seat: "pro" | "donor"): Promise<FormState> {
  if (!videoEnabled()) return { error: "Phone practice needs the voice service, which isn't set up yet." };
  const school = call.school;
  const voicemail = call.answerer === "voicemail" && seat === "pro";
  if (!voicemail) {
    const m = await callsThisMonth(s.org.id, s.org.features);
    if (m.state === "out") return { error: `Your team has used all ${m.pool} practice calls for this month. Voicemail drills still work, and the calls reset on the 1st.` };
  }
  const today = await db.simSession.count({ where: { userId: s.user.id, mode: { in: ["call", "voicemail"] }, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= 25) return { error: "You've made 25 practice calls today. Come back tomorrow." };

  const p: CallPersona = { ...persona, call };
  let context: string;
  let greeting: string;
  let voice: { gender: "woman" | "man"; age: number };
  if (seat === "donor") {
    // Switch seats: the AI officer calls, and the person plays whoever answers.
    const off = officerName("");
    p.caller = off;
    context = officerCallPrompt(persona, call, off.name, knowledgeText(await loadKnowledge(s.org.id)));
    greeting = `Hi, this is ${off.name.split(" ")[0]} calling from ${school}. Is this ${call.answerer === "donor" ? persona.name.split(" ")[0] : `the ${persona.name.split(" ").slice(-1)[0]} residence`}?`;
    voice = { gender: off.gender, age: 40 };
  } else {
    context = callPrompt(persona, call);
    greeting = pickUpLine(persona, call);
    voice = call.helper ? { gender: call.helper.gender, age: 45 } : { gender: persona.gender === "man" ? "man" : "woman", age: persona.age ?? 55 };
  }
  const sim = await db.simSession.create({ data: { persona: p, seat, mode: voicemail ? "voicemail" : "call", engine: "practice", userId: s.user.id, orgId: s.org.id } });
  await sweepOpenVideos({ userId: s.user.id, anyAge: true }).catch(() => 0);
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const seconds = voicemail ? VOICEMAIL_SECONDS + 30 : CALL_MINUTES * 60;
  const go = () => startPhoneCall(sim.id, { ...voice, name: `Practice call: ${whoAnswers(persona, call)}`, context, greeting, seconds }, base);
  let r = await go();
  if ("error" in r && r.error === "busy") {
    await new Promise((ok) => setTimeout(ok, 4000));
    r = await go();
  }
  if ("error" in r) {
    await db.simSession.delete({ where: { id: sim.id } });
    return { error: r.error === "busy" ? "The phone line is busy (another practice call is still closing). Try again in a minute." : r.error };
  }
  await db.simSession.update({ where: { id: sim.id }, data: { videoId: r.id, videoUrl: r.url, videoStart: new Date() } });
  redirect(`/simulator/call/${sim.id}`);
}

async function ownCall(id: string) {
  const s = await requireSession();
  const sim = await db.simSession.findFirst({ where: { id, userId: s.user.id, mode: { in: ["call", "voicemail"] } } });
  return sim;
}

/** Scores the call from what was said. */
async function scoreIt(id: string, said: Said[] | null, seconds?: number, theyHungUp = false) {
  const sim = await db.simSession.findUnique({ where: { id } });
  if (!sim || sim.endedAt) return;
  const p = sim.persona as unknown as CallPersona;
  let lines = said && said.some((l) => l.role === "you") ? said : null;
  if (!lines && sim.videoId) {
    const t = await fetchTranscript(sim.videoId);
    if (t) lines = t.map((l) => ({ role: l.role, text: l.text }));
  }
  lines ??= [];
  if (sim.seat === "donor") {
    await db.simSession.update({ where: { id }, data: { endedAt: new Date(), transcript: lines.map(({ role, text }) => ({ role, text })) } });
  } else {
    const fb: CallFeedback | VoicemailFeedback = sim.mode === "voicemail" ? scoreVoicemail(lines, p, p.call, seconds) : scoreCall(lines, p, p.call, seconds, theyHungUp);
    await db.simSession.update({ where: { id }, data: { endedAt: new Date(), score: fb.score, feedback: fb, transcript: lines.map(({ role, text }) => ({ role, text })) } });
  }
  if (sim.videoId) await deleteVideo(sim.videoId);
  revalidatePath("/simulator/call");
}

/** Hangs up. The browser sends what it heard, with timings; otherwise the service's transcript is used. */
export async function hangUp(id: string, said: Said[], seconds: number, theyHungUp = false): Promise<{ done: boolean }> {
  const sim = await ownCall(id);
  if (!sim) return { done: true };
  if (sim.videoId && !sim.videoEnd) {
    await endVideo(sim.videoId);
    await db.simSession.update({ where: { id }, data: { videoEnd: new Date() } });
  }
  if (sim.endedAt) return { done: true };
  const clean = (Array.isArray(said) ? said : []).slice(0, 200).map((l) => ({ role: l.role === "you" ? "you" as const : "donor" as const, text: String(l.text ?? "").slice(0, 1500), t: Number.isFinite(l.t) ? Math.max(0, Number(l.t)) : undefined })).filter((l) => l.text.trim());
  const secs = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, CALL_MINUTES * 60 + 30) : undefined;
  if (clean.some((l) => l.role === "you") || !secs) {
    await scoreIt(id, clean, secs, theyHungUp);
    return { done: true };
  }
  // Nothing captured in the browser: wait for the service's transcript (polled by the page).
  if (sim.videoId && (await fetchTranscript(sim.videoId))) {
    await scoreIt(id, null, secs, theyHungUp);
    return { done: true };
  }
  return { done: false };
}

/** Polled after hanging up while the transcript is on its way; scores after two minutes regardless. */
export async function finishCall(id: string): Promise<{ done: boolean }> {
  const sim = await ownCall(id);
  if (!sim || sim.endedAt) return { done: true };
  const waited = Date.now() - (sim.videoEnd ?? new Date()).getTime();
  const t = sim.videoId ? await fetchTranscript(sim.videoId) : null;
  if (t || waited > 120_000) {
    await scoreIt(id, null);
    return { done: true };
  }
  return { done: false };
}

/** How comfortable the call felt, 1 to 5 (tracked from the first call to the tenth). */
export async function rateComfort(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  const sim = await ownCall(id);
  const comfort = Math.max(1, Math.min(5, Number(fd.get("comfort")) || 0));
  if (sim?.endedAt && sim.feedback && comfort) {
    await db.simSession.update({ where: { id }, data: { feedback: { ...(sim.feedback as object), comfort } } });
  }
  redirect(`/simulator/call/${id}`);
}
