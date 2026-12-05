import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canEditCampaignData } from "@/lib/permissions";
import { visibleEvents } from "@/lib/live-access";
import { Stage } from "./Stage";
import { EventCard } from "./EventCard";

export const metadata = { title: "Live" };

export default async function Live() {
  const s = await requireSession();
  const host = s.org.features.includes("LIVE") && canEditCampaignData(s.role);
  const rows = await db.liveEvent.findMany({
    where: visibleEvents(s),
    orderBy: { startsAt: "asc" },
    include: { org: { select: { name: true, isPlatform: true } }, _count: { select: { registrations: true } }, registrations: { where: { userId: s.user.id }, select: { userId: true } } },
  });
  const events = rows.map((e) => ({ ...e, goal: Number(e.goal), raised: Number(e.raised), registered: e.registrations.length > 0 }));
  const now = Date.now();
  const featured =
    events.find((e) => e.status === "LIVE") ??
    events.find((e) => e.status === "SCHEDULED" && e.startsAt.getTime() > now - 3 * 3600_000) ??
    [...events].reverse().find((e) => e.status === "REPLAY");
  const upcoming = (list: typeof events) => list.filter((e) => e.status !== "REPLAY");
  const cc = events.filter((e) => e.org.isPlatform && !s.org.isPlatform);
  const mine = events.filter((e) => !e.org.isPlatform || s.org.isPlatform);
  const replays = events.filter((e) => e.status === "REPLAY").reverse();
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Live</h1>
            <p className="muted">Live sessions from The Comprehensive Campaign and your own streams: register, watch, and leave plus/delta notes for the presenters.</p>
          </div>
          {host && <Link href="/live/new" className="btn">Schedule an event</Link>}
        </div>
        {featured && (
          <div style={{ marginBottom: 24 }}>
            <Stage ev={featured} />
            <p className="small" style={{ marginTop: 8 }}><Link href={`/live/e/${featured.id}`}>Details, registration and notes →</Link></p>
          </div>
        )}
        {cc.length > 0 && (
          <section aria-labelledby="cc" style={{ marginBottom: 28 }}>
            <h2 id="cc" className="teamh">From The Comprehensive Campaign</h2>
            <div className="cards">{upcoming(cc).map((e) => <EventCard key={e.id} e={e} />)}</div>
            {!upcoming(cc).length && <p className="muted">No upcoming sessions. Replays are below.</p>}
          </section>
        )}
        <section aria-labelledby="own" style={{ marginBottom: 28 }}>
          <h2 id="own" className="teamh">{s.org.isPlatform ? "CC events" : `${s.org.name} events`}</h2>
          {upcoming(mine).length ? <div className="cards">{upcoming(mine).map((e) => <EventCard key={e.id} e={e} />)}</div> : <p className="empty panel">No upcoming events.{host ? " Schedule your first one." : ""}</p>}
        </section>
        {replays.length > 0 && (
          <section aria-labelledby="rp">
            <h2 id="rp" className="teamh">Replays</h2>
            <div className="cards">{replays.map((e) => <EventCard key={e.id} e={e} />)}</div>
          </section>
        )}
      </div>
    </main>
  );
}
