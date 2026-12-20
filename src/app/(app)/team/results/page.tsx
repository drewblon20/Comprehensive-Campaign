import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam, canSeeTeamActivity } from "@/lib/permissions";
import { teamReadiness } from "@/lib/readiness-data";
import { byBand, resultsBy } from "@/lib/results";
import { money } from "@/lib/format";
import { beforeAfter, change, MAX_DAYS, MEASURES, MIN_DAYS, sum, trainingStartFor, type Compare } from "@/lib/before-after";
import { setTrainingStart } from "@/app/practice-actions";

export const metadata = { title: "Results" };

const WINDOWS = [[90, "90 days"], [180, "6 months"], [365, "12 months"]] as const;
const BANDS = ["Ready", "Building", "Getting started"];
const one = (n: number) => (n >= 10 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, ""));

export default async function Results({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const s = await requireFeature("PIPELINE");
  if (!(canManageTeam(s.role) || canSeeTeamActivity(s))) redirect("/progress");
  const sp = await searchParams;
  const days = WINDOWS.find(([d]) => String(d) === sp.days)?.[0] ?? 90;
  const since = new Date(Date.now() - days * 86_400_000);
  const [{ rows }, events, sims] = await Promise.all([
    teamReadiness(s.org.id, s.org.content),
    db.stageEvent.findMany({ where: { at: { gte: since }, prospect: { campaign: { orgId: s.org.id } } }, select: { userId: true, from: true, to: true, at: true, prospect: { select: { ask: true } } } }),
    db.simSession.groupBy({ by: ["userId"], where: { orgId: s.org.id, createdAt: { gte: since } }, _count: { _all: true } }),
  ]);
  const res = resultsBy(events.map((e) => ({ userId: e.userId, from: e.from, to: e.to, at: e.at, ask: Number(e.prospect.ask) })), since);
  const zero = { forward: 0, asks: 0, closed: 0, closedAmount: 0 };
  const practice = new Map(sims.map((x) => [x.userId, x._count._all]));
  const people = rows.map((x) => ({ id: x.m.userId, name: x.m.user.name, band: x.r.band as string, score: x.r.score, res: res.get(x.m.userId) ?? zero, practice: practice.get(x.m.userId) ?? 0 }));
  const bands = byBand(people, BANDS);
  const total = people.reduce((t, p) => ({ forward: t.forward + p.res.forward, asks: t.asks + p.res.asks, closed: t.closed + p.res.closed, closedAmount: t.closedAmount + p.res.closedAmount }), zero);
  const practiced = people.reduce((n, p) => n + p.practice, 0);
  const ready = bands[0], rest = bands.slice(1).filter((b) => b.people);
  const restAsks = rest.length ? rest.reduce((n, b) => n + b.asks * b.people, 0) / rest.reduce((n, b) => n + b.people, 0) : 0;
  const enough = ready.people >= 2 && rest.length > 0 && events.length >= 10;

  // Before and after training, per person, from CC's own records.
  const ids = people.map((p) => p.id);
  const now = new Date();
  const [org, firstLesson, firstSim, firstVideo] = await Promise.all([
    db.organization.findUnique({ where: { id: s.org.id }, select: { trainingStart: true } }),
    db.lessonCompletion.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _min: { createdAt: true } }),
    db.simSession.groupBy({ by: ["userId"], where: { orgId: s.org.id, userId: { in: ids } }, _min: { createdAt: true } }),
    db.videoView.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _min: { createdAt: true } }),
  ]);
  const firstOf = (xs: { userId: string; _min: { createdAt: Date | null } }[]) => new Map(xs.map((x) => [x.userId, x._min.createdAt]));
  const [fl, fs, fv] = [firstOf(firstLesson), firstOf(firstSim), firstOf(firstVideo)];
  const starts = new Map(ids.map((id) => [id, trainingStartFor(org?.trainingStart ?? null, [fl.get(id), fs.get(id), fv.get(id)])]));
  const earliest = Math.min(now.getTime(), ...[...starts.values()].filter((d): d is Date => !!d).map((d) => d.getTime()));
  const from = new Date(earliest - MAX_DAYS * 86_400_000);
  const [reports, moves] = await Promise.all([
    db.contactReport.findMany({ where: { date: { gte: from }, prospect: { campaign: { orgId: s.org.id } } }, select: { date: true, kind: true, authorId: true, prospect: { select: { ownerId: true } } } }),
    db.stageEvent.findMany({ where: { at: { gte: from }, prospect: { campaign: { orgId: s.org.id } } }, select: { userId: true, from: true, to: true, at: true, prospect: { select: { ask: true } } } }),
  ]);
  const compares = new Map<string, Compare>();
  for (const id of ids) {
    const st = starts.get(id);
    if (!st) continue;
    compares.set(id, beforeAfter({
      reports: reports.filter((r) => (r.authorId ?? r.prospect.ownerId) === id).map((r) => ({ date: r.date, kind: r.kind })),
      moves: moves.filter((m) => m.userId === id).map((m) => ({ at: m.at, from: m.from, to: m.to, ask: Number(m.prospect.ask) })),
    }, st, now));
  }
  const counted = [...compares.values()].filter((c) => c.enough);
  const teamBefore = sum(counted.map((c) => c.before)), teamAfter = sum(counted.map((c) => c.after));
  const noBaseline = counted.length > 0 && counted.every((c) => c.beforeRecords === 0);
  const fmt = (k: string, v: number) => (k === "closedAmount" ? money(v) : one(v));
  const startValue = org?.trainingStart ? org.trainingStart.toISOString().slice(0, 10) : "";

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Readiness and results</h1>
            <p className="muted">Does learning and practice show up in donor work? Moves, asks and closed gifts come from each change of stage on the pipeline, credited to the person who made it, compared with their readiness today.</p>
          </div>
          <nav className="chips" aria-label="Time window">
            {WINDOWS.map(([d, label]) => <Link key={d} href={d === 90 ? "/team/results" : `/team/results?days=${d}`} aria-current={d === days ? "page" : undefined}>{label}</Link>)}
          </nav>
        </div>
        <div className="kpis">
          <div><span>Prospects moved forward</span><b>{total.forward}</b><span>last {days} days</span></div>
          <div><span>Asks made</span><b>{total.asks}</b><span>last {days} days</span></div>
          <div><span>Gifts closed</span><b>{total.closed}</b><span>{total.closedAmount ? `${money(total.closedAmount)} in asks closed` : "last " + days + " days"}</span></div>
          <div><span>Practice meetings</span><b>{practiced}</b><span>with the donor simulator</span></div>
        </div>

        {enough && (
          <div className="callout" role="note">
            {ready.asks > restAsks
              ? <>People rated <b>Ready</b> made <b>{one(ready.asks)}</b> asks each in this period, compared with <b>{one(restAsks)}</b> for everyone else.</>
              : <>So far, people rated <b>Ready</b> made <b>{one(ready.asks)}</b> asks each, compared with <b>{one(restAsks)}</b> for everyone else. Look at portfolios: readiness only turns into asks when ready people have prospects to ask.</>}
          </div>
        )}

        <section className="panel" aria-labelledby="ba" style={{ marginBottom: 20 }}>
          <h2 id="ba" className="sech">Before and after training</h2>
          <p className="small muted">Each person compared with themselves: the same number of days before and after their training began (up to six months each), counted per 30 days. Visits and contacts come from contact reports, including CRM history you&rsquo;ve imported; asks and closes from pipeline moves.</p>
          {counted.length ? (
            <>
              <div className="tablewrap">
                <table>
                  <thead><tr><th>Per 30 days, whole team</th><th className="num">Before</th><th className="num">After</th><th className="num">Change</th></tr></thead>
                  <tbody>
                    {MEASURES.map(([k, label]) => {
                      const c = change(teamBefore[k], teamAfter[k]);
                      const d = teamAfter[k] - teamBefore[k];
                      const dir = c !== null ? c : d;
                      const shown = c !== null ? `${c > 0 ? "+" : ""}${c}%` : d === 0 ? "–" : `${d > 0 ? "+" : "−"}${fmt(k, Math.abs(d))}`;
                      return <tr key={k}><td data-l="Measure"><b>{label}</b></td><td data-l="Before" className="num">{fmt(k, teamBefore[k])}</td><td data-l="After" className="num">{fmt(k, teamAfter[k])}</td><td data-l="Change" className={"num" + (dir > 0 ? " up" : dir < 0 ? " down" : "")}>{shown}</td></tr>;
                    })}
                  </tbody>
                </table>
              </div>
              <p className="small muted" style={{ marginTop: 8 }}>{counted.length} {counted.length === 1 ? "person has" : "people have"} at least {MIN_DAYS} days since training began{compares.size > counted.length ? `; ${compares.size - counted.length} more will be counted once they reach ${MIN_DAYS} days` : ""}.</p>
              {noBaseline && <p className="msg" role="note">There are no records from before training yet, so every &ldquo;before&rdquo; figure is zero. Import contact history from your CRM to set a fair baseline, or set the start date to when your team began logging here.</p>}
            </>
          ) : <p className="empty">Results appear once people have been training for {MIN_DAYS} days.</p>}
          {canManageTeam(s.role) && (
            <form action={setTrainingStart} className="tools" style={{ marginTop: 12 }}>
              <label>Training began <input type="date" name="start" defaultValue={startValue} max={new Date().toISOString().slice(0, 10)} /></label>
              <button className="btn ghost sm">Save</button>
              <span className="small muted">Leave blank to use each person&rsquo;s first lesson, video or practice meeting.</span>
            </form>
          )}
        </section>

        <section className="panel" aria-labelledby="bb" style={{ marginBottom: 20 }}>
          <h2 id="bb" className="sech">By readiness, per person</h2>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Readiness</th><th className="num">People</th><th className="num">Average score</th><th className="num">Moved forward</th><th className="num">Asks</th><th className="num">Closed</th><th className="num">Closed, in asks</th></tr></thead>
              <tbody>
                {bands.map((b) => (
                  <tr key={b.band}>
                    <td data-l="Readiness"><b>{b.band}</b></td>
                    <td data-l="People" className="num">{b.people}</td>
                    <td data-l="Average score" className="num">{b.people ? b.avgReadiness : "–"}</td>
                    <td data-l="Moved forward" className="num">{b.people ? one(b.forward) : "–"}</td>
                    <td data-l="Asks" className="num">{b.people ? one(b.asks) : "–"}</td>
                    <td data-l="Closed" className="num">{b.people ? one(b.closed) : "–"}</td>
                    <td data-l="Closed, in asks" className="num">{b.people ? money(b.closedAmount) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>Averages per person in each group. Stage changes are recorded from when your team started updating the pipeline here, so the first weeks are thin. For a pilot, compare the first 90 days with the next 90.</p>
        </section>

        <section className="panel" aria-labelledby="pp">
          <h2 id="pp" className="sech">People</h2>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Person</th><th className="num">Readiness</th><th className="num">Practice</th><th className="num">Moved forward</th><th className="num">Asks</th><th className="num">Closed</th><th className="num">Visits per 30 days, before → after</th></tr></thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id}>
                    <td data-l="Person"><Link href={`/people/${p.id}`}>{p.name}</Link></td>
                    <td data-l="Readiness" className="num">{p.score} <span className="small muted">{p.band}</span></td>
                    <td data-l="Practice" className="num">{p.practice}</td>
                    <td data-l="Moved forward" className="num">{p.res.forward}</td>
                    <td data-l="Asks" className="num">{p.res.asks}</td>
                    <td data-l="Closed" className="num">{p.res.closed}{p.res.closedAmount ? <span className="small muted"> · {money(p.res.closedAmount)}</span> : null}</td>
                    <td data-l="Visits, before → after" className="num">{(() => { const c = compares.get(p.id); return c?.enough ? `${one(c.before.visits)} → ${one(c.after.visits)}` : <span className="small muted">{c ? `${c.days} of ${MIN_DAYS} days` : "not started"}</span>; })()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
