import { getApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { todayUTC } from "@/lib/dates";
import { sectionOf } from "@/lib/usage";

export const dynamic = "force-dynamic";

/** Heartbeat from the browser: counts one active minute, at most once every 50 seconds per person. */
export async function POST(req: Request) {
  const s = await getApiSession();
  if (!s) return new Response(null, { status: 401 });
  let path = "";
  try {
    path = String((await req.json()).path ?? "");
  } catch {}
  const section = sectionOf(path);
  const now = new Date();
  // Claim this minute atomically so several open tabs don't count twice.
  const claimed = await db.user.updateMany({
    where: { id: s.user.id, OR: [{ lastPingAt: null }, { lastPingAt: { lt: new Date(now.getTime() - 50_000) } }] },
    data: { lastPingAt: now, lastSeenAt: now },
  });
  if (claimed.count && section) {
    const day = todayUTC(now);
    await db.usage.upsert({
      where: { userId_day_section: { userId: s.user.id, day, section } },
      create: { userId: s.user.id, orgId: s.org.id, day, section, seconds: 60 },
      update: { seconds: { increment: 60 } },
    });
  }
  return new Response(null, { status: 204 });
}
