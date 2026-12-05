import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { EVENT_STATUS_LABEL, moneyFull } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";
import { LocalTime } from "@/components/LocalTime";
import { Stage } from "./Stage";

export const metadata = { title: "Live" };

export default async function Live() {
  const s = await requireSession();
  const staff = canEditCampaignData(s.role);
  const rows = await db.liveEvent.findMany({ where: { orgId: s.org.id }, orderBy: { startsAt: "asc" } });
  const events = rows.map((e) => ({ ...e, goal: Number(e.goal), raised: Number(e.raised) }));
  const now = Date.now();
  const featured =
    events.find((e) => e.status === "LIVE") ??
    events.find((e) => e.status === "SCHEDULED" && e.startsAt.getTime() > now - 3 * 3600_000) ??
    [...events].reverse().find((e) => e.status === "REPLAY");
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Live events</h1>
            <p className="muted">Giving-day kickoffs, site tours and donor briefings, streamed on YouTube or Vimeo with a live giving bar beside the video.</p>
          </div>
          {staff && <Link href="/live/new" className="btn">Schedule an event</Link>}
        </div>
        {featured ? <Stage ev={featured} /> : <p className="empty panel">No events yet.{staff ? " Schedule your first one." : ""}</p>}
        {events.length > 0 && (
          <div className="panel scroll" style={{ marginTop: 20 }}>
            <table className="stack">
              <thead><tr><th>When</th><th>Event</th><th>Status</th><th>Audience</th><th className="n">Raised</th><th /></tr></thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td data-l="When"><LocalTime iso={e.startsAt.toISOString()} /></td>
                    <td data-l="Event"><b>{e.title}</b></td>
                    <td data-l="Status"><span className={"tag" + (e.status === "LIVE" ? " hot" : "")}>{EVENT_STATUS_LABEL[e.status]}</span></td>
                    <td data-l="Audience">{e.access === "TEAM" ? "Team only" : "Public"}</td>
                    <td data-l="Raised" className="n">{e.goal > 0 ? `${moneyFull(e.raised)} of ${moneyFull(e.goal)}` : ""}</td>
                    <td className="acts">{staff && <Link href={`/live/${e.id}`} className="btn ghost sm">Edit</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
