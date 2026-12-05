import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadCampaign } from "@/lib/data";
import { daysBetween, todayUTC } from "@/lib/dates";
import { totals, sum } from "@/lib/campaign";
import { money, ROLE_LABEL } from "@/lib/format";
import { canSeeLeadership, isStaff } from "@/lib/permissions";
import { tierName } from "@/lib/hierarchy";
import { duration } from "@/lib/usage";
import { secondsByDay, secondsBySection, secondsByUser } from "@/lib/usage-data";
import { durationText, FORMAT_LABEL } from "@/lib/events";
import { DayBars, SectionBars } from "@/components/UsageCharts";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Leadership" };

export default async function Leadership() {
  const s = await requireFeature("LEADERSHIP");
  if (!canSeeLeadership(s)) redirect("/dashboard");
  const today = todayUTC();
  const monthAgo = new Date(today.getTime() - 29 * 86_400_000);
  const [c, members, week, month, days, sections, lessons, done, posts, briefings] = await Promise.all([
    loadCampaign(s.org.id),
    db.membership.findMany({ where: { orgId: s.org.id }, include: { user: { select: { name: true, lastSeenAt: true } } }, orderBy: { createdAt: "asc" } }),
    secondsByUser({ orgId: s.org.id }, 7),
    secondsByUser({ orgId: s.org.id }, 30),
    secondsByDay({ orgId: s.org.id }, 30),
    secondsBySection({ orgId: s.org.id }, 30),
    db.lesson.count({ where: { course: { orgId: s.org.id } } }),
    db.lessonCompletion.groupBy({ by: ["userId"], where: { lesson: { course: { orgId: s.org.id } } }, _count: { _all: true } }),
    Promise.all([
      db.reply.groupBy({ by: ["authorId"], where: { orgId: s.org.id, createdAt: { gte: monthAgo } }, _count: { _all: true } }),
      db.comment.groupBy({ by: ["authorId"], where: { orgId: s.org.id, createdAt: { gte: monthAgo } }, _count: { _all: true } }),
      db.share.groupBy({ by: ["authorId"], where: { orgId: s.org.id, createdAt: { gte: monthAgo } }, _count: { _all: true } }),
    ]),
    db.liveEvent.findMany({ where: { org: { isPlatform: true }, forLeadership: true, status: { not: "REPLAY" } }, orderBy: { startsAt: "asc" }, take: 4 }),
  ]);
  const t = totals(c.goal, c.startDate, c.endDate, today, c.gifts);
  const doneBy = new Map(done.map((d) => [d.userId, d._count._all]));
  const talk = new Map<string, number>();
  for (const g of posts) for (const r of g) talk.set(r.authorId, (talk.get(r.authorId) ?? 0) + r._count._all);
  const open = c.prospects.filter((p) => p.stage !== "CLOSED");
  const stale = (d: Date | null) => !d || daysBetween(d, today) > 90;
  const portfolios = members
    .filter((m) => open.some((p) => p.ownerId === m.userId))
    .map((m) => {
      const ps = open.filter((p) => p.ownerId === m.userId);
      return { m, count: ps.length, asks: sum(ps.map((p) => p.ask)), stale: ps.filter((p) => stale(p.lastContact)).length, ready: ps.filter((p) => p.stage === "ASK_READY" || p.stage === "ASKED").length };
    })
    .sort((a, b) => b.asks - a.asks);
  const unassigned = open.filter((p) => !p.ownerId);
  const teams = new Map<string, { people: number; seconds: number }>();
  for (const m of members) {
    const k = m.team || "No team yet";
    const v = teams.get(k) ?? { people: 0, seconds: 0 };
    teams.set(k, { people: v.people + 1, seconds: v.seconds + (month.get(m.userId) ?? 0) });
  }
  const inactive = members.filter((m) => !m.user.lastSeenAt || daysBetween(m.user.lastSeenAt, today) > 14);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <p className="kicker">Senior leadership</p>
            <h1>{s.org.name} at a glance</h1>
            <p className="muted">The campaign, the portfolios and how the team is spending its time. Only executives see this page.</p>
          </div>
        </div>
        <div className="kpis">
          <div><b>{money(t.committed)}</b><span>of {money(t.goal)} committed ({Math.round(t.pctOfGoal)}%)</span></div>
          <div><b>{money(sum(open.map((p) => p.ask)))}</b><span>in open asks across {open.length} prospects</span></div>
          <div><b>{duration(sum([...month.values()]))}</b><span>team time in the last 30 days</span></div>
          <div><b>{members.length - inactive.length} of {members.length}</b><span>active in the last 14 days</span></div>
        </div>

        {briefings.length > 0 && (
          <section aria-labelledby="brief" style={{ marginBottom: 24 }}>
            <h2 id="brief" className="teamh">Leadership briefings from The Comprehensive Campaign</h2>
            <div className="cards">
              {briefings.map((e) => (
                <Link key={e.id} href={`/live/e/${e.id}`} className="card evcard">
                  <div className="cardtop"><span className="tag hot">Leadership</span><span className="tag dark">{FORMAT_LABEL[e.format]}</span></div>
                  <h3>{e.title}</h3>
                  <p className="small muted"><LocalTime iso={e.startsAt.toISOString()} /> · {durationText(e.durationMinutes)}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="panel scroll" aria-labelledby="ppl" style={{ marginBottom: 20 }}>
          <h2 id="ppl" className="sech">The team</h2>
          <table className="stack">
            <thead><tr><th>Person</th><th>Team</th><th>Access</th><th className="num">7 days</th><th className="num">30 days</th><th className="num">Training</th><th className="num">Community posts</th><th>Last active</th></tr></thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td data-l="Person"><b><Link href={`/people/${m.userId}`}>{m.user.name}</Link></b><br /><span className="small muted">{m.title || ROLE_LABEL[m.role]}</span>{!m.profileDoneAt && <> <span className="pill">No profile</span></>}</td>
                  <td data-l="Team">{m.team || <span className="muted">None</span>}</td>
                  <td data-l="Access">{isStaff(m.role) ? tierName(m.tier) : ROLE_LABEL[m.role]}</td>
                  <td data-l="7 days" className="num">{duration(week.get(m.userId) ?? 0)}</td>
                  <td data-l="30 days" className="num">{duration(month.get(m.userId) ?? 0)}</td>
                  <td data-l="Training" className="num">{lessons ? `${doneBy.get(m.userId) ?? 0} of ${lessons}` : "—"}</td>
                  <td data-l="Community posts" className="num">{talk.get(m.userId) ?? 0}</td>
                  <td data-l="Last active">{m.user.lastSeenAt ? <LocalTime iso={m.user.lastSeenAt.toISOString()} /> : <span className="muted">Never</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="grid2">
          <section className="panel scroll" aria-labelledby="pf">
            <h2 id="pf" className="sech">Portfolios</h2>
            {portfolios.length ? (
              <table className="stack">
                <thead><tr><th>Owner</th><th className="num">Prospects</th><th className="num">Open asks</th><th className="num">Ready or asked</th><th className="num">No contact in 90 days</th></tr></thead>
                <tbody>
                  {portfolios.map((p) => (
                    <tr key={p.m.id}>
                      <td data-l="Owner"><b>{p.m.user.name}</b></td>
                      <td data-l="Prospects" className="num">{p.count}</td>
                      <td data-l="Open asks" className="num">{money(p.asks)}</td>
                      <td data-l="Ready or asked" className="num">{p.ready}</td>
                      <td data-l="No contact in 90 days" className={"num" + (p.stale ? " low" : "")}>{p.stale}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="muted">No prospects are assigned yet.</p>}
            {unassigned.length > 0 && <p className="small" style={{ marginTop: 12 }}><b className="low">{unassigned.length} open {unassigned.length === 1 ? "prospect has" : "prospects have"} no owner</b> ({money(sum(unassigned.map((p) => p.ask)))} in asks). <Link href="/pipeline">Assign them</Link>.</p>}
          </section>
          <div className="side">
            <section className="panel" aria-labelledby="time">
              <h2 id="time" className="sech">Where the time goes</h2>
              <DayBars data={days} label="Team, last 30 days" />
              <h3 style={{ margin: "18px 0 4px" }}>By section</h3>
              <SectionBars data={sections} />
            </section>
            <section className="panel" aria-labelledby="teams">
              <h2 id="teams" className="sech">By team, last 30 days</h2>
              <table><tbody>{[...teams.entries()].sort((a, b) => b[1].seconds - a[1].seconds).map(([k, v]) => <tr key={k}><td>{k}</td><td className="small muted">{v.people} {v.people === 1 ? "person" : "people"}</td><td className="num">{duration(v.seconds)}</td></tr>)}</tbody></table>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
