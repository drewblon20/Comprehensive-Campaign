import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam, canSeeTeamActivity } from "@/lib/permissions";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { moduleOn } from "@/lib/content-server";
import { PURPOSES, PERSONALITIES } from "@/lib/simulator";
import { COMPETENCIES, coverage, insight, profile, MIN_MEETINGS, type CompKey, type CompSim, type Officer } from "@/lib/competency";
import { toDateInput, todayUTC } from "@/lib/dates";
import { assignLearning } from "../../../readiness-actions";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Fundraising competency" };

const PERIODS = [[30, "30 days"], [90, "90 days"], [365, "12 months"]] as const;
const heat = (x: number | null) => (x === null ? "" : x >= 4.3 ? "h5" : x >= 3.7 ? "h4" : x >= 3.1 ? "h3" : x >= 2.5 ? "h2" : "h1");
const fmt = (x: number | null) => (x === null ? "–" : x.toFixed(1));

export default async function Competency({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const s = await requireSession();
  if (!(canManageTeam(s.role) || canSeeTeamActivity(s))) redirect("/progress");
  const want = (await searchParams).days;
  const days = PERIODS.find((p) => String(p[0]) === want)?.[0] ?? 90;
  const now = new Date();
  const from = new Date(now.getTime() - days * 86_400_000);
  const prevFrom = new Date(from.getTime() - days * 86_400_000);

  const [members, rows, answers, academy] = await Promise.all([
    db.membership.findMany({ where: { orgId: s.org.id }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } }),
    db.simSession.findMany({ where: { orgId: s.org.id, mode: "meeting", score: { not: null }, createdAt: { gte: prevFrom } }, select: { userId: true, score: true, feedback: true, persona: true, createdAt: true } }),
    db.scenarioAnswer.findMany({ where: { user: { memberships: { some: { orgId: s.org.id } } }, createdAt: { gte: from } }, select: { userId: true, correct: true } }),
    ensureAcademy(),
  ]);
  const all: CompSim[] = rows.map((r) => ({ userId: r.userId, score: r.score, feedback: r.feedback, purpose: String((r.persona as { purpose?: string } | null)?.purpose ?? ""), createdAt: r.createdAt }));
  const sims = all.filter((x) => x.createdAt >= from);
  const prior = all.filter((x) => x.createdAt < from);
  const team = profile(sims);
  const priorAvg = profile(prior).avg;
  const officers: Officer[] = members
    .map((m) => ({ userId: m.userId, name: m.user.name, p: profile(sims.filter((x) => x.userId === m.userId)) }))
    .filter((o) => o.p.meetings > 0)
    .sort((a, b) => (b.p.avg ?? 0) - (a.p.avg ?? 0));
  const notPractising = members.length - officers.length;
  const ins = insight(team, officers);
  const improvers = officers.filter((o) => o.p.improvement !== null);
  const avgImprovement = improvers.length ? Math.round(improvers.reduce((n, o) => n + o.p.improvement!, 0) / improvers.length) : null;
  const perMonth = officers.length ? Math.round((sims.length / officers.length / (days / 30)) * 10) / 10 : 0;
  const stages = coverage(sims, PURPOSES);
  const covered = stages.filter((x) => x.n > 0).length;
  const maxStage = Math.max(1, ...stages.map((x) => x.n));
  const bankRight = answers.filter((a) => a.correct).length;
  const modules = academy ? await db.course.findMany({ where: { orgId: academy, sort: { gte: ACADEMY_SORT } }, select: { id: true, title: true, sort: true } }).then((ms) => ms.filter((m) => moduleOn(s.org.content, m.sort - ACADEMY_SORT))) : [];
  const moduleFor = (k: CompKey) => { const n = COMPETENCIES.find((c) => c.key === k)!.module; return modules.find((m) => m.sort - ACADEMY_SORT === n); };
  const due = toDateInput(new Date(todayUTC().getTime() + 14 * 86_400_000));
  const coachBy = new Map<string, CompKey[]>();
  for (const c of ins.coach) coachBy.set(c.userId, [...(coachBy.get(c.userId) ?? []), c.key]);
  const label = (k: CompKey) => COMPETENCIES.find((c) => c.key === k)!.label;

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Fundraising competency</h1>
            <p className="muted">What your team can do in a donor conversation, measured from scored practice meetings with the donor simulator. Competencies are on a 1 to 5 scale; conversation scores are out of 100.</p>
          </div>
          <nav className="periods" aria-label="Period">
            {PERIODS.map(([d, l]) => <Link key={d} href={`/team/competency?days=${d}`} className={d === days ? "on" : ""} aria-current={d === days ? "page" : undefined}>{l}</Link>)}
          </nav>
        </div>

        <section className="panel insight" aria-labelledby="li">
          <h2 id="li" className="sech">Leadership insight</h2>
          {ins.lines.map((l) => <p key={l}>{l}</p>)}
          {ins.teamWide.length > 0 && (
            <div className="insightacts">
              {ins.teamWide.slice(0, 2).map((k) => { const m = moduleFor(k); return m && (
                <ActionForm key={k} action={assignLearning} submitLabel={`Assign module ${COMPETENCIES.find((c) => c.key === k)!.module} to everyone`} className="form inline">
                  <input type="hidden" name="courseId" value={m.id} />
                  <input type="hidden" name="userId" value="" />
                  <input type="hidden" name="due" value={due} />
                  <input type="hidden" name="note" value={`Practice meetings show ${label(k).toLowerCase()} is a team-wide gap.`} />
                </ActionForm>
              ); })}
            </div>
          )}
        </section>

        <div className="kpis comp">
          <div><span>Average conversation score</span><b>{team.avg ?? "–"}</b><span>{team.avg !== null && priorAvg !== null ? `${team.avg - priorAvg >= 0 ? "up" : "down"} ${Math.abs(team.avg - priorAvg)} from the ${days} days before` : "overall fundraising competency"}</span></div>
          {COMPETENCIES.map((c) => (
            <div key={c.key} className={team[c.key] !== null && c.key === ins.weakest ? "gap" : ""}>
              <span>{c.key === "asking" ? "Solicitation readiness" : c.key === "objections" ? "Objection-handling score" : c.key === "stewardship" ? "Stewardship competency" : "Discovery score"}</span>
              <b>{fmt(team[c.key])}<small>/5</small></b>
              <span>{c.plain}</span>
            </div>
          ))}
          <div><span>Average improvement</span><b>{avgImprovement === null ? "–" : `${avgImprovement >= 0 ? "+" : ""}${avgImprovement}`}</b><span>{improvers.length ? `points, earliest to latest meetings, ${improvers.length} ${improvers.length === 1 ? "officer" : "officers"}` : "needs four meetings per officer"}</span></div>
          <div><span>Practice frequency</span><b>{perMonth}</b><span>meetings per officer a month · {officers.length} of {members.length} practising</span></div>
          <div><span>Scenario completion</span><b>{covered}<small>/{PURPOSES.length}</small></b><span>meeting types practised{answers.length ? ` · ${answers.length} scenario questions, ${Math.round((bankRight / answers.length) * 100)}% right` : ""}</span></div>
          <div className="gap"><span>Biggest skill gap</span><b className="txt">{ins.weakest ? label(ins.weakest) : "–"}</b><span>{ins.weakest ? (ins.teamWide.includes(ins.weakest) ? "team-wide: train everyone" : "coach individuals") : "not enough data"}</span></div>
        </div>

        <section className="panel" aria-labelledby="hm" style={{ marginBottom: 20 }}>
          <div className="hmhead"><h2 id="hm" className="sech">Competency by officer</h2><span className="heatkey small" aria-hidden="true"><i className="h1" />1<i className="h2" /><i className="h3" /><i className="h4" /><i className="h5" />5</span></div>
          {officers.length === 0 ? <p className="muted">No scored practice meetings in this period yet.</p> : (
            <div className="tablewrap">
              <table className="heatmap">
                <thead><tr><th>Officer</th>{COMPETENCIES.map((c) => <th key={c.key} className="num">{c.label}</th>)}<th className="num">Score</th><th className="num">Change</th><th className="num">Meetings</th><th>Coaching</th></tr></thead>
                <tbody>
                  {officers.map((o) => {
                    const keys = coachBy.get(o.userId) ?? [];
                    return (
                      <tr key={o.userId}>
                        <td data-l="Officer"><Link href={`/people/${o.userId}`}>{o.name}</Link></td>
                        {COMPETENCIES.map((c) => <td key={c.key} data-l={c.label} className={"num cell " + heat(o.p[c.key])}>{fmt(o.p[c.key])}</td>)}
                        <td data-l="Score" className="num">{o.p.avg ?? "–"}</td>
                        <td data-l="Change" className={"num " + (o.p.improvement === null ? "" : o.p.improvement >= 0 ? "up" : "down")}>{o.p.improvement === null ? "–" : `${o.p.improvement >= 0 ? "+" : ""}${o.p.improvement}`}</td>
                        <td data-l="Meetings" className="num">{o.p.meetings}</td>
                        <td data-l="Coaching" className="small">{(() => {
                          if (keys.length) return `Coach one to one: ${keys.map((k) => label(k).toLowerCase()).join(", ")}`;
                          const low = COMPETENCIES.filter((c) => o.p[c.key] !== null).sort((a, b) => o.p[a.key]! - o.p[b.key]!)[0];
                          if (!low) return "Needs more practice to rate";
                          if (o.p[low.key]! < 3.5) return `Focus: ${low.label.toLowerCase()} (team training)`;
                          return "Strong across the board";
                        })()}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {notPractising > 0 && <p className="small muted" style={{ marginTop: 8 }}>{notPractising} {notPractising === 1 ? "person has" : "people have"} no scored practice meetings in this period. <Link href="/team/readiness">See team progress</Link>.</p>}
        </section>

        <div className="grid2">
          <section className="panel" aria-labelledby="cv">
            <h2 id="cv" className="sech">Meeting types practised</h2>
            <ul className="skillbars stagebars">
              {stages.map((x) => (
                <li key={x.key} className={x.n === 0 ? "weak" : ""}>
                  <span>{x.label.replace(/ \(.*\)$/, "").replace(/:.*$/, "")}</span>
                  <span className="bar" aria-hidden="true"><span style={{ width: `${(x.n / maxStage) * 100}%` }} /></span>
                  <b>{x.n}</b>
                </li>
              ))}
            </ul>
            {stages.some((x) => x.n === 0) && <p className="small muted">Not yet practised: {stages.filter((x) => x.n === 0).map((x) => x.label.replace(/ \(.*\)$/, "").toLowerCase()).join("; ")}. Officers can choose these under Surprise me, or start from a ready-made donor.</p>}
          </section>
          <section className="panel" aria-labelledby="hw">
            <h2 id="hw" className="sech">How this is measured</h2>
            <p className="small">Every practice meeting is scored on seven skills from 0 to 10. They combine into four competencies, converted to a 1 to 5 scale:</p>
            <ul className="brief small">
              {COMPETENCIES.map((c) => <li key={c.key}><b>{c.label}</b>: {c.from}. Taught in Academy module {c.module}.</li>)}
            </ul>
            <p className="small muted">An officer needs {MIN_MEETINGS} scored meetings before a competency shows. A gap is team-wide when half or more of the officers score below 3.5; it is individual when one officer is 0.8 or more below the team. Practice donors cover {PERSONALITIES.length} personalities and {PURPOSES.length} meeting types.</p>
            <p className="small muted"><b>Privacy:</b> leaders see scores and competencies. What each person said stays private to them.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
