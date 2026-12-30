// Daily job (see vercel.json): keeps every live CRM connection in step. Vercel sends the CRON_SECRET as a bearer token.
import { timingSafeEqual } from "node:crypto";
import { syncAllDue } from "@/lib/crmsync";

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
  return Response.json({ ok: true, crm: await syncAllDue(50_000) });
}
