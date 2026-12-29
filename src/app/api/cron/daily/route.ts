// Daily job (see vercel.json): posts the day's discussion prompt and refreshes
// Sector news, the jobs board and the free-trainings queue. Vercel sends the CRON_SECRET as a bearer token.
import { sweepDocs } from "@/lib/strategist-docs";
import { timingSafeEqual } from "node:crypto";
import { ensurePrompts, refreshWire } from "@/lib/wire";
import { refreshJobs } from "@/lib/jobs";
import { pausedFeatures } from "@/lib/settings";
import { sendWeeklyDigests } from "@/lib/digest";
import { sendFollowUpReminders, sendLiveEventReminders } from "@/lib/reminders";
import { refreshTrainings } from "@/lib/trainings";
import { sweepOpenVideos } from "@/lib/tavus";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  await ensurePrompts();
  // A paused jobs board is left exactly as it was (no refresh, no pruning).
  const jobsPaused = (await pausedFeatures()).includes("JOBS");
  const [wire, jobs] = await Promise.all([refreshWire(), jobsPaused ? Promise.resolve("paused") : refreshJobs().catch((e) => ({ error: String(e) }))]);
  const [digest, followUps, eventReminders, trainings, videosClosed, docsSettled] = await Promise.all([
    sendWeeklyDigests().catch((e) => `error: ${String(e)}`),
    sendFollowUpReminders().catch((e) => `error: ${String(e)}`),
    sendLiveEventReminders().catch((e) => `error: ${String(e)}`),
    refreshTrainings().catch((e) => ({ error: String(e) })),
    sweepOpenVideos().catch(() => 0),
    sweepDocs().catch(() => 0),
  ]);
  return Response.json({ ok: true, ...wire, jobs, digest, followUps, eventReminders, trainings, videosClosed, docsSettled });
}
