import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { visibleEvents } from "@/lib/live-access";
import { Stage } from "./Stage";
import { EventCard } from "./EventCard";
import { Calendar, type CalItem } from "./Calendar";
import { LiveTabs } from "./LiveTabs";
import { upcomingApproved } from "@/lib/trainings";
import { TrainingCard } from "./TrainingCard";

export const metadata = { title: "Live" };

export default async function Live() {
  const s = await requireFeature("LIVE");
  const since = new Date(Date.now() - 120 * 86_400_000);
  const [rows, talks, trainings] = await Promise.all([
    db.liveEvent.findMany({
      where: visibleEvents(s),
      orderBy: { startsAt: "asc" },
      include: { org: { select: { name: true, isPlatform: true } }, _count: { select: { registrations: true } }, registrations: { where: { userId: s.user.id }, select: { userId: true } } },
    }),
    db.meeting.findMany({
      where: { status: "ACCEPTED", scheduledAt: { gte: since }, OR: [{ openToAll: true }, { hostId: s.user.id }, { requesterId: s.user.id }] },
      select: { id: true, topic: true, scheduledAt: true, hostId: true, requesterId: true },
    }),
    upcomingApproved(),
  ]);
  const events = rows.map((e) => ({ ...e, goal: Number(e.goal), raised: Number(e.raised), registered: e.registrations.length > 0 }));
  const now = Date.now();
  const featured =
    events.find((e) => e.status === "LIVE") ??
    events.find((e) => e.status === "SCHEDULED" && e.startsAt.getTime() > now - 3 * 3600_000) ??
    [...events].reverse().find((e) => e.status === "REPLAY");
  const upcoming = events.filter((e) => e.status !== "REPLAY");
  const replays = events.filter((e) => e.status === "REPLAY").reverse();
  const items: CalItem[] = [
    ...events.map((e): CalItem => ({ id: "e" + e.id, title: e.title, iso: e.startsAt.toISOString(), href: `/live/e/${e.id}`, kind: e.forLeadership ? "leadership" : "event" })),
    ...talks.map((m): CalItem => ({ id: "m" + m.id, title: m.topic, iso: m.scheduledAt!.toISOString(), href: `/meet/${m.id}`, kind: m.hostId === s.user.id || m.requesterId === s.user.id ? "mine" : "talk" })),
    ...trainings.map((t): CalItem => ({ id: "t" + t.id, title: t.title, iso: t.startsAt.toISOString(), href: `/live/t/${t.id}`, kind: "training" })),
  ];
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Live calendar</h1>
            <p className="muted">Every live session from The Comprehensive Campaign, open to all members: register, watch, ask the presenters questions and share takeaways. Your video conversations are on the calendar too, along with free live trainings from across the field that we have picked for you.</p>
          </div>
          {s.user.superAdmin && <div className="tools"><Link href="/admin/trainings" className="btn ghost">Review free trainings</Link><Link href="/live/new" className="btn">Schedule an event</Link></div>}
        </div>
        <LiveTabs on="live" hidden={s.org.features.includes("ESSENTIALS")} />
        <Calendar items={items} />
        {featured && (
          <div style={{ marginBottom: 24 }}>
            <Stage ev={featured} publicView={!s.user.superAdmin} />
            <p className="small" style={{ marginTop: 8 }}><Link href={`/live/e/${featured.id}`}>Details, registration and notes →</Link></p>
          </div>
        )}
        <section aria-labelledby="up" style={{ marginBottom: 28 }}>
          <h2 id="up" className="teamh">Coming up</h2>
          {upcoming.length ? <div className="cards">{upcoming.map((e) => <EventCard key={e.id} e={e} />)}</div> : <p className="empty panel">No upcoming events yet.</p>}
        </section>
        {trainings.length > 0 && (
          <section aria-labelledby="ft" style={{ marginBottom: 28 }}>
            <h2 id="ft" className="teamh">Free live trainings from across the field</h2>
            <p className="small muted" style={{ marginTop: -6 }}>Free webinars and live streams run by other organizations, chosen by The Comprehensive Campaign. You register on the host&rsquo;s own site.</p>
            <div className="tcards">{trainings.slice(0, 12).map((t) => <TrainingCard key={t.id} t={t} />)}</div>
          </section>
        )}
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
