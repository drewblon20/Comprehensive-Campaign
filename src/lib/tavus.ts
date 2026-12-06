// Video donor through Tavus Conversational Video Interface. Off unless TAVUS_API_KEY and
// TAVUS_REPLICA_ID are set (and the organization has the SIMULATOR_VIDEO feature).
// Each call is capped in length, and each organization has a monthly minute budget,
// because Tavus bills by the minute.
import { createHmac, timingSafeEqual } from "node:crypto";
import { donorSystemPrompt, type Persona } from "@/lib/simulator";

const API = "https://tavusapi.com/v2";
export const videoEnabled = () => Boolean(process.env.TAVUS_API_KEY && process.env.TAVUS_REPLICA_ID);
/** Longest single call, in minutes. */
export const VIDEO_CALL_MINUTES = Math.max(1, Number(process.env.TAVUS_MAX_CALL_MINUTES) || 15);
/** Minutes each organization may use per calendar month. */
export const VIDEO_ORG_MINUTES = Math.max(0, Number(process.env.TAVUS_ORG_MINUTES_PER_MONTH) || 300);

const secret = () => process.env.CRON_SECRET || process.env.TAVUS_API_KEY || "dev";
export const videoToken = (simId: string) => createHmac("sha256", secret()).update(`tavus:${simId}`).digest("hex").slice(0, 40);
export function checkVideoToken(simId: string, token: string): boolean {
  const a = Buffer.from(videoToken(simId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function call(path: string, body?: unknown): Promise<Response> {
  return fetch(`${API}${path}`, {
    method: "POST",
    headers: { "x-api-key": process.env.TAVUS_API_KEY!, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
}

/** Starts a video conversation with the donor. Returns the room URL to embed. */
export async function startVideo(simId: string, p: Persona, appUrl: string): Promise<{ id: string; url: string } | { error: string }> {
  try {
    const res = await call("/conversations", {
      replica_id: process.env.TAVUS_REPLICA_ID,
      ...(process.env.TAVUS_PERSONA_ID ? { persona_id: process.env.TAVUS_PERSONA_ID } : {}),
      conversation_name: `Practice meeting with ${p.name}`,
      conversational_context: donorSystemPrompt(p),
      custom_greeting: p.personality === "busy" || p.personality === "skeptical" ? "Hello. I have about thirty minutes. What did you want to talk about?" : "Hello, it's nice to meet you. Please, have a seat.",
      callback_url: `${appUrl}/api/tavus?sim=${simId}&token=${videoToken(simId)}`,
      properties: { max_call_duration: VIDEO_CALL_MINUTES * 60, participant_left_timeout: 30, participant_absent_timeout: 120, language: "english" },
    });
    if (!res.ok) return { error: `The video service answered ${res.status}. Try the text conversation instead.` };
    const j = (await res.json()) as { conversation_id?: string; conversation_url?: string };
    if (!j.conversation_id || !j.conversation_url) return { error: "The video service didn't return a room." };
    return { id: j.conversation_id, url: j.conversation_url };
  } catch {
    return { error: "Couldn't reach the video service. Try the text conversation instead." };
  }
}

export async function endVideo(id: string): Promise<void> {
  try { await call(`/conversations/${encodeURIComponent(id)}/end`); } catch { /* the call ends on its own at the time limit */ }
}
