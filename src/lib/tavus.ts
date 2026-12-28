// Video donor through Tavus Conversational Video Interface. Off unless TAVUS_API_KEY is set
// (and the organization has the SIMULATOR_VIDEO feature). The on-screen donor is picked from
// Tavus stock replicas to match the donor's gender and age.
// Each call is capped in length, and each organization has a monthly minute budget,
// because Tavus bills by the minute.
import { createHmac, timingSafeEqual } from "node:crypto";
import { donorSystemPrompt, type Line, type Persona } from "./simulator";
import { officerGreeting, officerPrompt } from "./officer";

const API = "https://tavusapi.com/v2";
/** The Tavus key. Either spelling of the variable name works, since hosting dashboards keep the case you type. */
const apiKey = () => process.env.TAVUS_API_KEY || process.env.Tavus_API_Key || "";
export const videoEnabled = () => Boolean(apiKey());
/** Longest single call, in minutes. */
export const VIDEO_CALL_MINUTES = Math.max(1, Number(process.env.TAVUS_MAX_CALL_MINUTES) || 10);
/** Longest strategist session (see lib/strategist), for closing sessions left open. */
const STRATEGIST_SWEEP_MINUTES = 20;
/** Minutes each organization may use per calendar month. */
export const VIDEO_ORG_MINUTES = Math.max(0, Number(process.env.TAVUS_ORG_MINUTES_PER_MONTH) || 150);

/**
 * Tavus stock replicas recorded from real people (Tavus tags its AI-generated
 * faces "generated"; those look less lifelike, so they are left out). Gender,
 * and whether they read as over about 45. Realism comes before an exact age match.
 */
export const REPLICAS: { id: string; name: string; gender: "woman" | "man"; older: boolean; office?: boolean }[] = [
  { id: "r8fbdfb197a8", name: "Audrey", office: true, gender: "woman", older: true },
  { id: "r12de861fc9f", name: "Emily", gender: "woman", older: true },
  { id: "rc8992fe8e8e", name: "Brooke", office: true, gender: "woman", older: false },
  { id: "r3f427f43c9d", name: "Gloria", gender: "woman", older: false },
  { id: "r4067604db72", name: "Lucy", gender: "woman", older: false },
  { id: "r1ce7f5b22d4", name: "Maya", gender: "woman", older: false },
  { id: "r4b03c679d42", name: "Joyce", gender: "woman", older: false },
  { id: "rbb3d627a705", name: "Mateo", office: true, gender: "man", older: false },
  { id: "r7473bbefa5d", name: "Shane", office: true, gender: "man", older: false },
];

/** The replica for this donor: same gender (when given) and age group; random among the matches. */
export function pickReplica(p: Pick<Persona, "gender" | "age">, rand: () => number = Math.random, o: { office?: boolean } = {}): string {
  if (process.env.TAVUS_REPLICA_ID && !p.gender) return process.env.TAVUS_REPLICA_ID;
  const older = (p.age ?? 50) >= 45;
  let byGender = REPLICAS.filter((r) => !p.gender || r.gender === p.gender);
  // A development officer should look like they're at work, not at home.
  if (o.office && byGender.some((r) => r.office)) byGender = byGender.filter((r) => r.office);
  const best = byGender.filter((r) => r.older === older);
  const pool = best.length ? best : byGender.length ? byGender : REPLICAS;
  return pool[Math.floor(rand() * pool.length) % pool.length].id;
}

/** What the donor says first, by personality. */
export function greeting(p: Persona): string {
  const first = p.purpose === "stewardship" ? "It's good to see you again." : p.purpose === "discovery" ? "Hello. I wasn't sure what this was about, but come on in." : "Hello, it's nice to see you. Please, have a seat.";
  switch (p.personality) {
    case "busy": return "Hello. I have about ten minutes. What did you want to talk about?";
    case "skeptical": return "Hi. I'll be honest, I almost cancelled. What's this about?";
    case "reserved": return "Hello.";
    case "negotiator": return "Good to meet you. Let's see what you have in mind.";
    default: return first;
  }
}

const secret = () => process.env.CRON_SECRET || apiKey() || "dev";
export const videoToken = (simId: string) => createHmac("sha256", secret()).update(`tavus:${simId}`).digest("hex").slice(0, 40);
export function checkVideoToken(simId: string, token: string): boolean {
  const a = Buffer.from(videoToken(simId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function call(path: string, body?: unknown): Promise<Response> {
  return fetch(`${API}${path}`, {
    method: "POST",
    headers: { "x-api-key": apiKey(), "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
}

/** How a real person sounds on a video call, added to every video donor. */
const VIDEO_REALISM = `You are on a live video call, so talk the way people actually talk:
- Keep most replies short, about one to three spoken sentences. Answer what was asked, then stop.
- React before you answer when it fits ("That's a fair question." "Hm, I hadn't thought about it that way."), and use small natural words like "well" or "honestly" now and then, not in every reply.
- Refer back to specific things the professional said earlier, by their words.
- Ask them a question of your own sometimes, the way a curious donor would (about the program, the students, what the money really does).
- Have opinions and a memory of your own experiences with the organization; mention a concrete detail from your background when it's relevant.
- If you didn't catch what they said, or it was cut off, say so briefly ("Sorry, you cut out there, what was that?") instead of guessing.
- Never read out lists, never summarize the meeting, never sound like a customer-service agent.
- If the professional shares their screen (a rendering, a site plan, a pledge form, a proposal, a gift chart), look at it and react as this donor would: notice what's shown, ask about what interests or worries you (cost, naming, timing, payment terms, what the money really does), and push back if it doesn't fit what you care about. Don't describe the screen back to them or read it aloud; talk about it the way a person would. Only mention it while it's being shared.`;

type Start = { replica: string; persona?: string; name: string; context: string; greeting: string; audioOnly?: boolean; seconds?: number; timeNote?: boolean; documents?: string[] };

async function startConversation(simId: string, o: Start, appUrl: string): Promise<{ id: string; url: string } | { error: string }> {
  try {
    const res = await call("/conversations", {
      replica_id: o.replica,
      ...(o.persona ? { persona_id: o.persona } : {}),
      conversation_name: o.name,
      conversational_context: o.audioOnly || o.timeNote === false ? o.context : `${o.context}\n\nThis video meeting lasts at most ${VIDEO_CALL_MINUTES} minutes, so let it move at a realistic pace.`,
      ...(o.audioOnly ? { audio_only: true } : {}),
      custom_greeting: o.greeting,
      ...(o.documents?.length ? { document_ids: o.documents, document_retrieval_strategy: "quality" } : {}),
      // Tavus only calls back to public addresses; locally the transcript is fetched after the call instead.
      ...(/^https:\/\/(?!localhost|127\.)/.test(appUrl) ? { callback_url: `${appUrl}/api/tavus?sim=${simId}&token=${videoToken(simId)}` } : {}),
      properties: { max_call_duration: o.seconds ?? VIDEO_CALL_MINUTES * 60, participant_left_timeout: 30, participant_absent_timeout: 120, language: "english" },
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => "");
      if (/concurrent/i.test(msg)) return { error: "busy" };
      return { error: `The video service answered ${res.status}. Try the text conversation instead.` };
    }
    const j = (await res.json()) as { conversation_id?: string; conversation_url?: string };
    if (!j.conversation_id || !j.conversation_url) return { error: "The video service didn't return a room." };
    return { id: j.conversation_id, url: j.conversation_url };
  } catch {
    return { error: "Couldn't reach the video service. Try the text conversation instead." };
  }
}

/** Starts a video conversation with the donor. Returns the room URL to embed. */
export async function startVideo(simId: string, p: Persona, appUrl: string): Promise<{ id: string; url: string } | { error: string }> {
  return startConversation(simId, { replica: pickReplica(p), persona: process.env.TAVUS_PERSONA_ID, name: `Practice meeting with ${p.name}`, context: `${donorSystemPrompt(p)}\n\n${VIDEO_REALISM}`, greeting: greeting(p) }, appUrl);
}

/** How a skilled officer sounds on a video call. */
const OFFICER_VIDEO = `You are on a live video call. Keep each turn short (one to three spoken sentences), ask one question at a time, and leave pauses for the donor. Refer back to their exact words. If you didn't catch something, say so briefly instead of guessing. Never read out lists or summarize the meeting.`;

/** "Switch seats": starts a video call with the AI development officer, who leads the meeting with the person playing the donor. */
export async function startOfficerVideo(simId: string, p: Persona, appUrl: string): Promise<{ id: string; url: string } | { error: string }> {
  const o = p.officer;
  if (!o) return { error: "No officer for this meeting." };
  return startConversation(simId, {
    replica: process.env.TAVUS_OFFICER_REPLICA_ID || pickReplica({ gender: o.gender, age: 40 + Math.floor(Math.random() * 15) }, Math.random, { office: true }),
    persona: process.env.TAVUS_OFFICER_PERSONA_ID,
    name: `Officer demonstration with ${p.name}`,
    context: `${officerPrompt(p, o.knowledge, o.name)}\n\n${OFFICER_VIDEO}`,
    greeting: officerGreeting(p, o.name, o.knowledge.orgName),
  }, appUrl);
}

/**
 * Cold-call practice: a voice-only call (no face). The voice comes from a replica of the
 * answerer's gender. Voicemail drills are short: the greeting, then 30 seconds after the tone.
 */
export async function startPhoneCall(simId: string, o: { gender: "woman" | "man"; age: number; name: string; context: string; greeting: string; seconds: number }, appUrl: string): Promise<{ id: string; url: string } | { error: string }> {
  return startConversation(simId, { replica: pickReplica({ gender: o.gender, age: o.age }), persona: process.env.TAVUS_PERSONA_ID, name: o.name, context: o.context, greeting: o.greeting, audioOnly: true, seconds: o.seconds }, appUrl);
}

/** The strategist: a senior advisor on video, in an office setting, for up to the given minutes. */
export async function startStrategistVideo(simId: string, o: { gender: "woman" | "man"; name: string; context: string; greeting: string; minutes: number; documents?: string[] }, appUrl: string): Promise<{ id: string; url: string } | { error: string }> {
  return startConversation(simId, {
    replica: process.env.TAVUS_STRATEGIST_REPLICA_ID || pickReplica({ gender: o.gender, age: 55 }, Math.random, { office: true }),
    persona: process.env.TAVUS_OFFICER_PERSONA_ID,
    name: o.name,
    context: o.context,
    greeting: o.greeting,
    audioOnly: false,
    seconds: o.minutes * 60,
    timeNote: false,
    documents: o.documents,
  }, appUrl);
}

export async function endVideo(id: string): Promise<void> {
  try { await call(`/conversations/${encodeURIComponent(id)}/end`); } catch { /* the call ends on its own at the time limit */ }
}

/** Asks Tavus to delete its record of a finished call, once the transcript is saved here. Best effort. */
export async function deleteVideo(id: string): Promise<void> {
  try {
    await fetch(`${API}/conversations/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-api-key": apiKey() }, signal: AbortSignal.timeout(10_000) });
  } catch { /* nothing more to do */ }
}

/** The finished call's transcript from Tavus, once it's ready (usually within a minute of the call ending). */
export async function fetchTranscript(id: string): Promise<Line[] | null> {
  try {
    const res = await fetch(`${API}/conversations/${encodeURIComponent(id)}?verbose=true`, {
      headers: { "x-api-key": apiKey() },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { events?: { event_type?: string; properties?: { transcript?: { role?: string; content?: string }[] } }[] };
    const ev = j.events?.find((e) => e.event_type === "application.transcription_ready");
    return ev?.properties?.transcript ? toLines(ev.properties.transcript) : null;
  } catch {
    return null;
  }
}

/** Tavus transcript turns as meeting lines (the system prompt and empty turns dropped). */
export function toLines(t: { role?: string; content?: string }[]): Line[] {
  return dedupeLines(t
    .filter((x) => (x.role === "user" || x.role === "assistant") && x.content?.trim())
    .map((x) => ({ role: x.role === "user" ? "you" : "donor", text: x.content!.trim().slice(0, 1500) })));
}

/** The voice service's transcript can repeat the same turn 2–4 times in a row; keep one of each run. */
export function dedupeLines<T extends { role: string; text: string }>(lines: T[]): T[] {
  const norm = (x: T) => x.role + "|" + x.text.replace(/\s+/g, " ").trim().toLowerCase();
  return lines.filter((x, i) => i === 0 || norm(x) !== norm(lines[i - 1]));
}

/**
 * Ends video calls that were left open (tab closed without "End meeting"), so they stop
 * using minutes. A call past its time limit plus a margin is ended and marked as ended.
 */
export async function sweepOpenVideos(where: { userId?: string; anyAge?: boolean } = {}): Promise<number> {
  const { db } = await import("@/lib/db");
  const cutoff = new Date(Date.now() - (VIDEO_CALL_MINUTES + 3) * 60_000);
  const longCut = new Date(Date.now() - (STRATEGIST_SWEEP_MINUTES + 3) * 60_000);
  const found = await db.simSession.findMany({ where: { ...(where.userId ? { userId: where.userId } : {}), videoId: { not: null }, videoEnd: null, ...(where.anyAge ? {} : { videoStart: { lt: cutoff } }) }, select: { id: true, videoId: true, mode: true, videoStart: true }, take: 50 });
  // Strategist sessions run longer than practice meetings, so they get their own limit.
  const open = found.filter((s) => where.anyAge || s.mode !== "strategist" || (s.videoStart && s.videoStart < longCut));
  for (const s of open) {
    await endVideo(s.videoId!);
    await db.simSession.update({ where: { id: s.id }, data: { videoEnd: new Date() } });
  }
  return open.length;
}

// ---------- Documents the strategist reads (Tavus Knowledge Base) ----------

/** Hands Tavus a document to read. It fetches the file from the address given; reading takes a few minutes. */
export async function createDocument(name: string, url: string, tag: string): Promise<string | null> {
  try {
    const res = await call("/documents", { document_name: name.slice(0, 120), document_url: url, tags: [tag] });
    if (!res.ok) return null;
    const j = (await res.json()) as { document_id?: string; uuid?: string };
    return j.document_id ?? j.uuid ?? null;
  } catch { return null; }
}

/** Where Tavus is with reading a document: ready, error, or still working (null if it couldn't be asked). */
export async function documentStatus(id: string): Promise<"ready" | "error" | "processing" | null> {
  try {
    const res = await fetch(`${API}/documents/${encodeURIComponent(id)}`, { headers: { "x-api-key": apiKey() }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    if (res.status === 404) return "error";
    if (!res.ok) return null;
    const st = String(((await res.json()) as { status?: string }).status ?? "");
    return st === "ready" ? "ready" : st === "error" ? "error" : "processing";
  } catch { return null; }
}

export async function deleteDocument(id: string): Promise<void> {
  try {
    await fetch(`${API}/documents/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-api-key": apiKey() }, signal: AbortSignal.timeout(10_000) });
  } catch { /* nothing more to do */ }
}
