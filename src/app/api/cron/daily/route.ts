// Daily job (see vercel.json): posts the day's discussion prompt and refreshes
// Sector news. Vercel sends the CRON_SECRET as a bearer token.
import { timingSafeEqual } from "node:crypto";
import { ensurePrompts, refreshWire } from "@/lib/wire";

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
  const wire = await refreshWire();
  return Response.json({ ok: true, ...wire });
}
