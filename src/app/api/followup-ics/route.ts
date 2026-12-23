// A calendar file for one donor follow-up, so the reminder also lands in Outlook or Google Calendar.
import { getApiSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { seesAllProspects } from "@/lib/permissions";
import { followUpIcs } from "@/lib/followup";
import { appUrl } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const s = await getApiSession();
  if (!s || !s.org.features.includes("PIPELINE")) return new Response("Not allowed", { status: 403 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    select: { id: true, name: true, followUpOn: true, followUpNote: true },
  });
  if (!p?.followUpOn) return new Response("No follow-up set", { status: 404 });
  const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "donor";
  return new Response(followUpIcs(p, `${appUrl()}/pipeline/${p.id}`), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="follow-up-${slug}.ics"`, "Cache-Control": "no-store" },
  });
}
