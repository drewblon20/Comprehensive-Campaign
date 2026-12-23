// "Add to my calendar" for an approved free training: a one-event .ics file.
import { db } from "@/lib/db";
import { getApiSession } from "@/lib/auth";

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\;");

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getApiSession())) return new Response("Sign in first.", { status: 401 });
  const { id } = await params;
  const t = await db.externalTraining.findUnique({ where: { id } });
  if (!t || t.status !== "APPROVED") return new Response("Not found", { status: 404 });
  const end = new Date(t.startsAt.getTime() + (t.durationMinutes ?? 60) * 60_000);
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Comprehensive Campaign//Free trainings//EN", "BEGIN:VEVENT",
    `UID:training-${t.id}@comprehensive-campaign`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(t.startsAt)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(t.title)} (${esc(t.host)})`, `DESCRIPTION:${esc(`Free live training hosted by ${t.host}. Register: ${t.url}`)}`, `URL:${t.url}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="training.ics"` } });
}
