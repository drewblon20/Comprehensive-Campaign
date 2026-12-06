import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff } from "@/lib/permissions";
import { resultsBy } from "@/lib/results";
import { add, CAPS, EMPTY, POINTS, rank, type Tally } from "@/lib/leaderboard";

export const metadata = { title: "Leaderboard" };

const WINDOWS = [["month", "This month"], ["quarter", "This quarter"], ["year", "12 months"]] as const;

function start(w: string) {
  const now = new Date();
  if (w === "year") return new Date(now.getTime() - 365 * 86_400_000);
  if (w === "quarter") return new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const s = await requireSession();
  const sp = await searchParams;
  const w = WINDOWS.find(([k]) => k === sp.w)?.[0] ?? "month";
  const since = start(w);
  const members = (await db.membership.findMany({ where: { orgId: s.org.id }, include: { user: { select: { name: true } } } })).filter((m) => isStaff(m.role));
  const ids = members.map((m) => m.userId);
  const [events, reports, sims, lessons] = await Promise.all([
    db.stageEvent.findMany({ where: { at: { gte: since }, prospect: { campaign: { orgId: s.org.id } } }, select: { userId: true, from: true, to: true, at: true, prospect: { select: { ask: true } } } }),
    db.contactReport.groupBy({ by: ["authorId"], where: { createdAt: { gte: since }, authorId: { in: ids }, prospect: { campaign: { orgId: s.org.id } } }, _count: { _all: true } }),
    db.simSession.groupBy({ by: ["userId"], where: { orgId: s.org.id, createdAt: { gte: since } }, _count: { _all: true } }),
    db.lessonCompletion.groupBy({ by: ["userId"], where: { userId: { in: ids }, createdAt: { gte: since } }, _count: { _all: true } }),
  ]);
  const res = resultsBy(events.map((e) => ({ userId: e.userId, from: e.from, to: e.to, at: e.at, ask: Number(e.prospect.ask) })), since);
  const count = (rows: { _count: { _all: number } }[], key: (r: never) => string | null) => new Map(rows.map((r) => [key(r as never), r._count._all]));
  const rep = count(reports, (r: { authorId: string | null }) => r.authorId);
  const sim = count(sims, (r: { userId: string }) => r.userId);
  const les = count(lessons, (r: { userId: string }) => r.userId);
  const people = rank(members.map((m) => {
    const r = res.get(m.userId);
    const tally: Tally = { forward: r?.forward ?? 0, asks: r?.asks ?? 0, closed: r?.closed ?? 0, reports: rep.get(m.userId) ?? 0, practice: sim.get(m.userId) ?? 0, lessons: les.get(m.userId) ?? 0 };
    return { id: m.userId, name: m.user.name, team: m.team || "No team set", tally };
  }));
  const teamMap = new Map<string, Tally>();
  const sizes = new Map<string, number>();
  for (const p of people) { teamMap.set(p.team, add(teamMap.get(p.team) ?? EMPTY, p.tally)); sizes.set(p.team, (sizes.get(p.team) ?? 0) + 1); }
  const teams = teamMap.size > 1 ? rank([...teamMap].map(([team, tally]) => ({ team, tally }))) : [];
  const top = Math.max(1, people[0]?.points ?? 1);
  const me = people.find((p) => p.id === s.user.id);
  const label = WINDOWS.find(([k]) => k === w)![1].toLowerCase();

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Leaderboard</h1>
            <p className="muted">Friendly credit for the work that moves a campaign. Donor work counts most. Practice and lessons count too, with a cap.</p>
          </div>
          <nav className="chips" aria-label="Time window">
            {WINDOWS.map(([k, l]) => <Link key={k} href={k === "month" ? "/team/leaderboard" : `/team/leaderboard?w=${k}`} aria-current={k === w ? "page" : undefined}>{l}</Link>)}
          </nav>
        </div>
        {me && <div className="callout" role="note">You are <b>#{me.rank}</b> of {people.length} {label}, with <b>{me.points}</b> points.{me.rank > 1 && people[0] ? <> One more ask is worth {POINTS.asks} points.</> : null}</div>}
        <section className="panel" style={{ marginTop: 16 }}>
          <h2 className="sech">People</h2>
          {people.length === 0 ? <p className="muted">No staff yet.</p> : (
            <ol className="lboard">
              {people.map((p) => (
                <li key={p.id} className={p.id === s.user.id ? "me" : undefined}>
                  <span className={"lrank" + (p.rank <= 3 && p.points ? ` r${p.rank}` : "")}>{p.rank}</span>
                  <span className="lname"><Link href={`/people/${p.id}`}>{p.name}</Link><span className="small muted">{p.team}</span></span>
                  <span className="lbar" aria-hidden="true"><i style={{ width: `${(p.points / top) * 100}%` }} /></span>
                  <span className="lstats small muted">{p.tally.forward} moved · {p.tally.asks} asks · {p.tally.closed} closed · {p.tally.reports} reports · {p.tally.practice} practice · {p.tally.lessons} lessons</span>
                  <b className="lpts">{p.points}</b>
                </li>
              ))}
            </ol>
          )}
        </section>
        {teams.length > 0 && (
          <section className="panel" style={{ marginTop: 16 }}>
            <h2 className="sech">Teams</h2>
            <ol className="lboard">
              {teams.map((t) => (
                <li key={t.team}>
                  <span className={"lrank" + (t.rank <= 3 && t.points ? ` r${t.rank}` : "")}>{t.rank}</span>
                  <span className="lname"><b>{t.team}</b><span className="small muted">{sizes.get(t.team)} {sizes.get(t.team) === 1 ? "person" : "people"} · {Math.round(t.points / (sizes.get(t.team) || 1))} per person</span></span>
                  <span className="lbar" aria-hidden="true"><i style={{ width: `${(t.points / Math.max(1, teams[0].points)) * 100}%` }} /></span>
                  <span className="lstats small muted">{t.tally.asks} asks · {t.tally.closed} closed · {t.tally.reports} reports</span>
                  <b className="lpts">{t.points}</b>
                </li>
              ))}
            </ol>
          </section>
        )}
        <p className="small muted" style={{ marginTop: 12 }}>
          Points: moved a prospect forward {POINTS.forward}, made an ask {POINTS.asks}, closed a gift {POINTS.closed}, logged a contact report {POINTS.reports}, practice meeting {POINTS.practice} (up to {CAPS.practice}), lesson {POINTS.lessons} (up to {CAPS.lessons}). Gift size never counts, so a $5,000 annual gift earns the same credit as a major gift.
        </p>
      </div>
    </main>
  );
}
