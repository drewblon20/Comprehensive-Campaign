// "Add to my calendar" for a live session the person can see: a one-event .ics file.
import { getApiSession } from "@/lib/auth";
import { findVisibleEvent } from "@/lib/live-access";
import { appUrl } from "@/lib/email";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\;");

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getApiSession();
  if (!s) return new Response("Sign in first.", { status: 401 });
  const { id } = await params;
  const e = await findVisibleEvent(s, id);
  if (!e || e.status !== "SCHEDULED") return new Response("Not found", { status: 404 });
  const url = `${appUrl()}/live/e/${e.id}`;
  const end = new Date(e.startsAt.getTime() + e.durationMinutes * 60_000);
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Comprehensive Campaign//Live sessions//EN", "BEGIN:VEVENT",
    `UID:live-${e.id}@comprehensive-campaign`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(e.startsAt)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(`Live session on The Comprehensive Campaign. Join here: ${url}`)}`, `URL:${url}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Starts in 15 minutes", "TRIGGER:-PT15M", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="live-session.ics"` } });
}
