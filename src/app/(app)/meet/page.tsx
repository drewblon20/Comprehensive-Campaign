import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { initials } from "@/lib/format";
import { TIER_OPTS, tierName } from "@/lib/hierarchy";
import { TEAMS } from "@/lib/permissions";
import { SECTORS, sectorOf, stateOf } from "@/lib/job-tags";
import { LocalTime } from "@/components/LocalTime";
import { LiveTabs } from "../live/LiveTabs";

export const metadata = { title: "Conversations" };

const STATUS = { PENDING: "Waiting for an answer", ACCEPTED: "Scheduled", DECLINED: "Declined", CANCELED: "Canceled" } as const;

type Filters = { q?: string; sent?: string; st?: string; sector?: string; area?: string; tier?: string };

export default async function Meet({ searchParams }: { searchParams: Promise<Filters> }) {
  const s = await requireFeature("LIVE");
  const { q = "", sent, st = "", sector = "", area = "", tier = "" } = await searchParams;
  const term = q.trim().slice(0, 60);
  const soon = new Date(Date.now() - 3600_000);
  const userSel = { select: { id: true, name: true } } as const;
  const me = await db.membership.findUnique({ where: { userId_orgId: { userId: s.user.id, orgId: s.org.id } }, select: { tier: true } });
  const myTier = me?.tier ?? null;
  const [incoming, upcoming, outgoing, open, everyone] = await Promise.all([
    db.meeting.findMany({ where: { hostId: s.user.id, status: "PENDING" }, include: { requester: userSel }, orderBy: { createdAt: "asc" } }),
    db.meeting.findMany({ where: { status: "ACCEPTED", scheduledAt: { gte: soon }, OR: [{ hostId: s.user.id }, { requesterId: s.user.id }] }, include: { requester: userSel, host: userSel }, orderBy: { scheduledAt: "asc" } }),
    db.meeting.findMany({ where: { requesterId: s.user.id, status: { in: ["PENDING", "DECLINED"] }, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }, include: { host: userSel }, orderBy: { createdAt: "desc" } }),
    db.meeting.findMany({ where: { status: "ACCEPTED", openToAll: true, scheduledAt: { gte: soon }, NOT: { OR: [{ hostId: s.user.id }, { requesterId: s.user.id }] } }, include: { requester: userSel, host: userSel }, orderBy: { scheduledAt: "asc" }, take: 12 }),
    db.user.findMany({
      where: {
        openToTalk: true,
        id: { not: s.user.id },
        ...(myTier !== null ? { talkMinTier: { lte: myTier }, talkMaxTier: { gte: myTier } } : {}),
        memberships: { some: { org: { suspendedAt: null } } },
        ...(term ? { OR: [{ talkTopics: { contains: term, mode: "insensitive" as const } }, { name: { contains: term, mode: "insensitive" as const } }, { memberships: { some: { title: { contains: term, mode: "insensitive" as const } } } }] } : {}),
      },
      select: { id: true, name: true, credentials: true, yearsExperience: true, talkTopics: true, talkMinTier: true, talkMaxTier: true, location: true, memberships: { take: 1, select: { title: true, tier: true, team: true, org: { select: { name: true, tagline: true } } } } },
      orderBy: { name: "asc" },
      take: 300,
    }),
  ]);
  // Filters run here so the choices can come from the people who are actually open to talk.
  const tagged = everyone.map((p) => ({ ...p, st: stateOf(p.location), sector: p.memberships[0] ? sectorOf(`${p.memberships[0].org.name} ${p.memberships[0].org.tagline}`) : "other", area: p.memberships[0]?.team ?? "", lvl: p.memberships[0]?.tier ?? 0 }));
  const people = tagged.filter((p) => (!st || p.st === st) && (!sector || p.sector === sector) && (!area || p.area === area) && (!tier || String(p.lvl) === tier)).slice(0, 48);
  const states = [...new Set(tagged.map((p) => p.st).filter(Boolean))].sort();
  const sectors = SECTORS.filter((x) => tagged.some((p) => p.sector === x.key));
  const areas = TEAMS.filter((a) => tagged.some((p) => p.area === a));
  const levels = TIER_OPTS.filter(([v]) => tagged.some((p) => String(p.lvl) === String(v)));
  const filtered = !!(term || st || sector || area || tier);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Conversations</h1>
            <p className="muted">Ask an experienced professional at another organization for a short video conversation, or offer your own expertise. Mark a conversation open to everyone and anyone on The Comprehensive Campaign can join to learn.</p>
          </div>
          <Link href="/profile" className="btn ghost">Offer your expertise</Link>
        </div>
        <LiveTabs on="meet" hidden={s.org.features.includes("ESSENTIALS")} />
        {sent && <p className="banner ok" role="status">Request sent. You&rsquo;ll see it here when they answer.</p>}

        {incoming.length > 0 && (
          <section className="panel" aria-labelledby="in" style={{ marginBottom: 20 }}>
            <h2 id="in" className="sech">Waiting for your answer</h2>
            <ul className="mlist">{incoming.map((m) => <li key={m.id}><Link href={`/meet/${m.id}`}><b>{m.topic}</b></Link><span className="small muted">from {m.requester.name} · proposed: {m.proposed}</span></li>)}</ul>
          </section>
        )}

        <div className="grid2">
          <section className="panel" aria-labelledby="up">
            <h2 id="up" className="sech">Your upcoming conversations</h2>
            {upcoming.length ? (
              <ul className="mlist">{upcoming.map((m) => (
                <li key={m.id}>
                  <Link href={`/meet/${m.id}`}><b>{m.topic}</b></Link>
                  <span className="small muted">with {m.hostId === s.user.id ? m.requester.name : m.host.name} · <LocalTime iso={m.scheduledAt!.toISOString()} /> · {m.minutes} min{m.openToAll ? " · open to everyone" : ""}</span>
                  <a className="btn sm" href={m.roomUrl} target="_blank" rel="noopener noreferrer">Join video</a>
                </li>
              ))}</ul>
            ) : <p className="muted">Nothing scheduled yet.</p>}
            {outgoing.length > 0 && (
              <>
                <h3 style={{ margin: "18px 0 6px" }}>Your requests</h3>
                <ul className="mlist">{outgoing.map((m) => <li key={m.id}><Link href={`/meet/${m.id}`}>{m.topic}</Link><span className="small muted">to {m.host.name} · {STATUS[m.status]}</span></li>)}</ul>
              </>
            )}
          </section>
          <section className="panel side" aria-labelledby="open">
            <h2 id="open" className="sech">Open conversations</h2>
            <p className="small muted" style={{ marginBottom: 8 }}>Anyone can join these to listen and learn.</p>
            {open.length ? (
              <ul className="mlist">{open.map((m) => <li key={m.id}><Link href={`/meet/${m.id}`}><b>{m.topic}</b></Link><span className="small muted">{m.host.name} with {m.requester.name} · <LocalTime iso={m.scheduledAt!.toISOString()} /></span></li>)}</ul>
            ) : <p className="muted">None scheduled right now.</p>}
          </section>
        </div>

        <section aria-labelledby="ppl" style={{ marginTop: 28 }}>
          <div className="vh" style={{ marginBottom: 12 }}>
            <h2 id="ppl" className="teamh" style={{ margin: 0 }}>People open to conversations</h2>
          </div>
          <form className="tools meetfilters" role="search" aria-label="Find people to talk with">
            <input name="q" defaultValue={term} placeholder="Topic, title or name" aria-label="Search by topic, title or name" />
            <select name="st" defaultValue={st} aria-label="Location"><option value="">Anywhere</option>{states.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select name="sector" defaultValue={sector} aria-label="Type of nonprofit"><option value="">Any type of nonprofit</option>{sectors.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
            <select name="area" defaultValue={area} aria-label="Area of advancement"><option value="">Any area of advancement</option>{areas.map((x) => <option key={x} value={x}>{x}</option>)}</select>
            <select name="tier" defaultValue={tier} aria-label="Level"><option value="">Any level</option>{levels.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <button className="btn sm">Filter</button>
            {filtered && <Link href="/meet" className="small">Clear</Link>}
          </form>
          <p className="small muted" style={{ margin: "8px 0 12px" }}>{people.length} {people.length === 1 ? "person" : "people"}{filtered ? " match" : " open to conversations"}</p>
          {people.length ? (
            <div className="cards">
              {people.map((p) => {
                const m = p.memberships[0];
                return (
                  <article key={p.id} className="card person-card">
                    <div className="pc-top"><span className="avatar ink" aria-hidden="true">{initials(p.name)}</span><div><h3><Link href={`/people/${p.id}`}>{p.name}</Link>{p.credentials ? <span className="creds">, {p.credentials}</span> : null}</h3><p className="small muted">{m?.title}{m ? ` · ${m.org.name}` : ""}</p></div></div>
                    <p className="small">{tierName(m?.tier)}{p.yearsExperience !== null ? ` · ${p.yearsExperience} years` : ""}{m?.team ? ` · ${m.team}` : ""}{p.location ? ` · ${p.location}` : ""}</p>
                    {(p.talkMinTier > 1 || p.talkMaxTier < 8) && <p className="small muted">Takes requests from tiers {p.talkMinTier}–{p.talkMaxTier}</p>}
                    {p.talkTopics && <p className="pmeta small">{p.talkTopics.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 5).map((t) => <span key={t} className="tag">{t}</span>)}</p>}
                    <Link href={`/meet/request/${p.id}`} className="btn sm" style={{ marginTop: 10 }}>Request a conversation</Link>
                  </article>
                );
              })}
            </div>
          ) : <p className="empty panel">{filtered ? "No one matches those filters yet. Try fewer filters." : "No one has offered conversations yet. Be the first: turn it on in your profile."}</p>}
        </section>
      </div>
    </main>
  );
}
