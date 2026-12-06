// Second daily run for the jobs board only (see vercel.json). Busy searches turn over
// within a day, so reading them twice catches openings the morning run would miss.
import { timingSafeEqual } from "node:crypto";
import { refreshJobs } from "@/lib/jobs";
import { pausedFeatures } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Unauthorized", { status: 401 });
  if ((await pausedFeatures()).includes("JOBS")) return Response.json({ ok: true, jobs: "paused" });
  return Response.json({ ok: true, jobs: await refreshJobs() });
}
