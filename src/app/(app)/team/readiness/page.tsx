import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { daysBetween, formatDate, todayUTC, toDateInput } from "@/lib/dates";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { canManageTeam, canSeeTeamActivity } from "@/lib/permissions";
import { readiness, teamTrend } from "@/lib/readiness";
import { tierName } from "@/lib/hierarchy";
import { ROLE_LABEL } from "@/lib/format";
import { assignLearning, removeAssignment } from "../../../readiness-actions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";

export const metadata = { title: "Readiness" };

export default async function Readiness() {
  const s = await requireSession();
  if (!(canManageTeam(s.role) || canSeeTeamActivity(s))) redirect("/team");
  const academyOrg = await ensureAcademy();
  const now = new Date();
  const today = todayUTC();
  const [members, modules, ownCourses, assignments] = await Promise.all([
    db.membership.findMany({ where: { orgId: s.org.id }, include: { user: { select: { id: true, name: true, lastSeenAt: true } } }, orderBy: { createdAt: "asc" } }),
    academyOrg ? db.course.findMany({ where: { orgId: academyOrg, sort: { gte: ACADEMY_SORT } }, orderBy: { sort: "asc" }, select: { id: true, title: true, sort: true, lessons: { select: { id: true } } } }) : Promise.resolve([]),
    db.course.findMany({ where: { orgId: s.org.id }, orderBy: { sort: "asc" }, select: { id: true, title: true, sort: true, lessons: { select: { id: true } } } }),
    db.assignment.findMany({ where: { orgId: s.org.id }, orderBy: { dueDate: "asc" }, include: { course: { select: { title: true, lessons: { select: { id: true } } } }, user: { select: { name: true } } } }),
  ]);
  const ids = members.map((m) => m.userId);
  const academyLessons = new Set(modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const [completions, sims] = await Promise.all([
    db.lessonCompletion.findMany({ where: { userId: { in: ids } }, select: { userId: true, lessonId: true, score: true, total: true } }),
    db.simSession.findMany({ where: { orgId: s.org.id, userId: { in: ids }, score: { not: null } }, orderBy: { createdAt: "asc" }, select: { userId: true, score: true, createdAt: true } }),
  ]);
  const doneBy = new Map<string, Set<string>>();
  const quiz = new Map<string, { right: number; asked: number }>();
  for (const c of completions) {
    if (!doneBy.has(c.userId)) doneBy.set(c.userId, new Set());
    doneBy.get(c.userId)!.add(c.lessonId);
    if (academyLessons.has(c.lessonId) && c.total) {
      const q = quiz.get(c.userId) ?? { right: 0, asked: 0 };
      quiz.set(c.userId, { right: q.right + (c.score ?? 0), asked: q.asked + c.total });
    }
  }
  const simBy = new Map<string, number[]>();
  for (const x of sims) simBy.set(x.userId, [...(simBy.get(x.userId) ?? []), x.score!]);

  const progressOf = (userId: string, lessonIds: string[]) => lessonIds.filter((l) => doneBy.get(userId)?.has(l)).length;
  const rows = members.map((m) => {
    const mine = assignments.filter((a) => !a.userId || a.userId === m.userId);
    let assignedDone = 0, assignedTotal = 0, overdue = 0;
    for (const a of mine) {
      const ls = a.course.lessons.map((l) => l.id);
      const d = progressOf(m.userId, ls);
      assignedDone += d;
      assignedTotal += ls.length;
      if (d < ls.length && a.dueDate < today) overdue++;
    }
    const done = doneBy.get(m.userId) ?? new Set();
    const lessonsDone = [...done].filter((l) => academyLessons.has(l)).length;
    const q = quiz.get(m.userId) ?? { right: 0, asked: 0 };
    const r = readiness({ lessonsDone, lessonsTotal: academyLessons.size, right: q.right, asked: q.asked, simScores: simBy.get(m.userId) ?? [], assignedDone, assignedTotal, overdue });
    return { m, r, lessonsDone, assignedDone, assignedTotal, overdue, sessions: (simBy.get(m.userId) ?? []).length };
  });
  rows.sort((a, b) => b.r.score - a.r.score);
  const trend = teamTrend(sims.map((x) => ({ score: x.score!, at: x.createdAt })), now);
  const teamScore = rows.length ? Math.round(rows.reduce((n, r) => n + r.r.score, 0) / rows.length) : 0;
  const active = members.filter((m) => m.user.lastSeenAt && daysBetween(m.user.lastSeenAt, today) <= 14).length;
  const onTrack = rows.filter((r) => r.assignedTotal > 0);
  const onTrackPct = onTrack.length ? Math.round((onTrack.filter((r) => r.overdue === 0).length / onTrack.length) * 100) : null;
  const courseOpts: [string, string][] = [
    ...modules.map((m): [string, string] => [m.id, `Academy ${m.sort - ACADEMY_SORT}: ${m.title}`]),
    ...ownCourses.map((c): [string, string] => [c.id, `Team course: ${c.title}`]),
  ];
  const personOpts: [string, string][] = [["", "Everyone on the team"], ...members.map((m): [string, string] => [m.userId, m.user.name])];
  const in2weeks = new Date(today.getTime() + 14 * 86_400_000);

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Team readiness</h1>
            <p className="muted">How ready each person is to have donor conversations, from what they have learned, how they score on knowledge checks and how they perform in practice meetings with the donor simulator.</p>
          </div>
        </div>
        <div className="kpis">
          <div><span>Team readiness</span><b>{teamScore}</b><span>average of {rows.length} {rows.length === 1 ? "person" : "people"}, out of 100</span></div>
          <div><span>Practice meetings, 30 days</span><b>{trend.sessions30}</b><span>with the donor simulator</span></div>
          <div>
            <span>Average practice score</span>
            <b>{trend.avg30 ?? "–"}</b>
            <span>{trend.avg30 !== null && trend.avgPrior !== null ? `${trend.avg30 - trend.avgPrior >= 0 ? "up" : "down"} ${Math.abs(trend.avg30 - trend.avgPrior)} from the 30 days before` : "last 30 days"}</span>
          </div>
          <div><span>Active in 14 days</span><b>{active} of {members.length}</b><span>{onTrackPct !== null ? `${onTrackPct}% on track with assigned learning` : "No learning assigned yet"}</span></div>
        </div>

        <section className="panel" aria-labelledby="ppl" style={{ marginBottom: 20 }}>
          <h2 id="ppl" className="sech">People</h2>
          <div className="tablewrap">
            <table className="readiness">
              <thead><tr><th>Person</th><th>Readiness</th><th className="num">Academy lessons</th><th className="num">Knowledge checks</th><th className="num">Practice score</th><th className="num">Assigned</th><th>Last active</th></tr></thead>
              <tbody>
                {rows.map(({ m, r, lessonsDone, assignedDone, assignedTotal, overdue, sessions }) => (
                  <tr key={m.id}>
                    <td data-l="Person"><Link href={`/people/${m.userId}`}>{m.user.name}</Link><div className="small muted">{m.tier ? tierName(m.tier) : ROLE_LABEL[m.role]}{m.team ? ` · ${m.team}` : ""}</div></td>
                    <td data-l="Readiness"><span className="rscore"><b>{r.score}</b><span className={`tag soft rb-${r.band.split(" ")[0].toLowerCase()}`}>{r.band}</span></span><div className="meter" aria-hidden="true"><span style={{ width: `${r.score}%` }} /></div></td>
                    <td data-l="Academy lessons" className="num">{lessonsDone}</td>
                    <td data-l="Knowledge checks" className="num">{r.accuracy === null ? "–" : `${r.accuracy}%`}</td>
                    <td data-l="Practice score" className="num">{r.practice === null ? "–" : r.practice}{r.growth !== null && <span className={r.growth >= 0 ? "up" : "down"}> {r.growth >= 0 ? "▲" : "▼"}{Math.abs(r.growth)}</span>}<div className="small muted">{sessions} {sessions === 1 ? "meeting" : "meetings"}</div></td>
                    <td data-l="Assigned" className="num">{assignedTotal ? `${assignedDone} of ${assignedTotal}` : "–"}{overdue > 0 && <div className="small late">{overdue} overdue</div>}</td>
                    <td data-l="Last active" className="small muted">{m.user.lastSeenAt ? formatDate(m.user.lastSeenAt) : "Not yet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>Readiness weighs learning 40%, knowledge checks 25% and the last three practice scores 35%. Learning is progress through the 60 core lessons, averaged with assigned modules when there are any. Each overdue assignment takes off 5 points.</p>
        </section>

        <div className="grid2">
          <section className="panel" aria-labelledby="as">
            <h2 id="as" className="sech">Assigned learning</h2>
            {assignments.length ? (
              <ul className="assignlist">
                {assignments.map((a) => {
                  const people = a.userId ? members.filter((m) => m.userId === a.userId) : members;
                  const ls = a.course.lessons.map((l) => l.id);
                  const finished = people.filter((p) => progressOf(p.userId, ls) === ls.length).length;
                  const late = a.dueDate < today && finished < people.length;
                  return (
                    <li key={a.id}>
                      <div>
                        <b>{a.course.title}</b>
                        <div className="small muted">{a.user?.name ?? "Everyone"} · due {formatDate(a.dueDate)}{late && <span className="late"> · overdue</span>}</div>
                        {a.note && <div className="small">{a.note}</div>}
                      </div>
                      <div className="tools">
                        <span className="small">{finished} of {people.length} finished</span>
                        <form action={removeAssignment}><input type="hidden" name="id" value={a.id} /><button className="btn ghost sm" aria-label={`Remove ${a.course.title}`}>Remove</button></form>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="muted">Nothing assigned yet. Assign a module to one person or the whole team, with a due date.</p>}
          </section>
          <section className="panel" aria-labelledby="new">
            <h2 id="new" className="sech">Assign a module</h2>
            <ActionForm action={assignLearning} submitLabel="Assign">
              <Field name="courseId" label="Module" type="select" options={courseOpts} wide />
              <Field name="userId" label="Who" type="select" options={personOpts} />
              <Field name="due" label="Due date" type="date" defaultValue={toDateInput(in2weeks)} />
              <Field name="note" label="Note (optional)" wide hint="For example: before our planned giving push in January." />
            </ActionForm>
          </section>
        </div>
      </div>
    </main>
  );
}
