import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { daysBetween, formatDate, toDateInput } from "@/lib/dates";
import { ACADEMY_SORT } from "@/lib/academy";
import { teamReadiness } from "@/lib/readiness-data";
import { canManageTeam, canSeeTeamActivity } from "@/lib/permissions";
import { teamTrend } from "@/lib/readiness";
import { tierName } from "@/lib/hierarchy";
import { ROLE_LABEL } from "@/lib/format";
import { assignLearning, removeAssignment, sendNudge } from "../../../readiness-actions";
import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import { personPractice, skillAverages, SKILL_MODULE, type SimRow } from "@/lib/practice-insights";
import { videoMinutesAllowed, videoMinutesUsed } from "@/app/sim-actions";
import { VIDEO_ORG_MINUTES, videoEnabled } from "@/lib/tavus";
import { Field } from "@/components/Field";
import { AUDIENCES, AUDIENCE_LABEL, isAudience } from "@/lib/content";

export const metadata = { title: "Team progress" };

export default async function Readiness({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const s = await requireSession();
  if (!(canManageTeam(s.role) || canSeeTeamActivity(s))) redirect("/progress");
  const now = new Date();
  const { who } = await searchParams;
  const all = await teamReadiness(s.org.id, s.org.content);
  const nudged = new Map((await db.nudge.findMany({ where: { orgId: s.org.id, seenAt: null, createdAt: { gte: new Date(Date.now() - 3 * 86_400_000) } }, select: { toUserId: true, createdAt: true } })).map((n) => [n.toUserId, n.createdAt]));
  const present = AUDIENCES.filter((a) => all.members.some((m) => m.audience === a.key));
  const filterBy = isAudience(who) && present.some((a) => a.key === who) ? who : null;
  const keep = <T extends { audience: string }>(m: T) => !filterBy || m.audience === filterBy;
  const { today, modules, assignments, progressOf } = all;
  const members = all.members.filter(keep);
  const rows = all.rows.filter((r) => keep(r.m));
  const memberIds = new Set(members.map((m) => m.userId));
  const sims = all.sims.filter((x) => memberIds.has(x.userId));
  const trend = teamTrend(sims.map((x) => ({ score: x.score!, at: x.createdAt })), now);
  const teamScore = rows.length ? Math.round(rows.reduce((n, r) => n + r.r.score, 0) / rows.length) : 0;
  const active = members.filter((m) => m.user.lastSeenAt && daysBetween(m.user.lastSeenAt, today) <= 14).length;
  const onTrack = rows.filter((r) => r.assignedTotal > 0);
  const onTrackPct = onTrack.length ? Math.round((onTrack.filter((r) => r.overdue === 0).length / onTrack.length) * 100) : null;
  const courseOpts: [string, string][] = [
    ...modules.map((m): [string, string] => [m.id, `Academy ${m.sort - ACADEMY_SORT}: ${m.title}`]),
  ];
  const personOpts: [string, string][] = [["", "Everyone on the team"], ...members.map((m): [string, string] => [m.userId, m.user.name])];
  const in2weeks = new Date(today.getTime() + 14 * 86_400_000);
  // Practice coaching: scores and skill areas only. The conversations themselves stay private to each person.
  const since = new Date(now.getTime() - 90 * 86_400_000);
  const practice: SimRow[] = (await db.simSession.findMany({ where: { orgId: s.org.id, endedAt: { gte: since }, score: { not: null } }, select: { userId: true, score: true, feedback: true, createdAt: true, videoId: true } }))
    .map((x) => ({ userId: x.userId, score: x.score, feedback: x.feedback, createdAt: x.createdAt, video: Boolean(x.videoId) }));
  const skills = skillAverages(practice);
  const moduleNo = (n: number) => modules.find((m) => m.sort - ACADEMY_SORT === n);
  const gap = skills.find((x) => x.avg < 6);
  const gapModule = gap ? moduleNo(SKILL_MODULE[gap.name]) : undefined;
  const people = members.map((m) => ({ m, pr: personPractice(practice.filter((x) => x.userId === m.userId), now) }))
    .sort((a, b) => b.pr.meetings30 - a.pr.meetings30 || (b.pr.avg ?? -1) - (a.pr.avg ?? -1));
  const notPractising = people.filter((x) => x.pr.meetings30 === 0).length;
  const hasVideo = videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO");
  const videoUsed = hasVideo ? await videoMinutesUsed(s.org.id) : 0;
  const videoAllow = hasVideo ? await videoMinutesAllowed(s.org.id) : { allowed: VIDEO_ORG_MINUTES, carried: 0 };

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Team progress</h1>
            <p className="muted">How ready each person is to have donor conversations, from what they have learned, how they score on knowledge checks and how they perform in practice meetings with the donor simulator.</p>
          </div>
        </div>
        {present.length > 1 && (
          <nav className="chips" aria-label="Show people who ask as" style={{ marginBottom: 16 }}>
            <Link href="/team/readiness" aria-current={!filterBy ? "page" : undefined}>Everyone <span className="muted">· {all.members.length}</span></Link>
            {present.map((a) => <Link key={a.key} href={`/team/readiness?who=${a.key}`} aria-current={filterBy === a.key ? "page" : undefined}>{a.label} <span className="muted">· {all.members.filter((m) => m.audience === a.key).length}</span></Link>)}
          </nav>
        )}
        <div className="kpis">
          <div><span>{filterBy ? AUDIENCE_LABEL[filterBy] : "Team"} readiness</span><b>{teamScore}</b><span>average of {rows.length} {rows.length === 1 ? "person" : "people"}, out of 100</span></div>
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
            <table className="readiness stack">
              <thead><tr><th>Person</th><th>Readiness</th><th className="num">Academy lessons</th><th className="num">Knowledge checks</th><th className="num">Practice score</th><th className="num">Assigned</th><th>Last active</th><th><span className="sr-only">Remind</span></th></tr></thead>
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
                    <td data-l="Remind">{m.userId === s.user.id ? null : nudged.has(m.userId) ? <span className="small muted">Reminded {formatDate(nudged.get(m.userId)!)}</span> : (
                      <form action={sendNudge}><input type="hidden" name="userId" value={m.userId} /><button type="submit" className="btn sm ghost" title={overdue ? "Remind them to finish their overdue work" : "Send a reminder to their Your week"}>{overdue ? "Remind: overdue" : "Nudge"}</button></form>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>Readiness weighs learning 40%, knowledge checks 25% and the last three practice scores 35%. Learning is progress through the 60 core lessons, averaged with assigned modules when there are any. Each overdue assignment takes off 5 points.</p>
        </section>

        <section className="panel" aria-labelledby="pc" style={{ marginBottom: 20 }}>
          <h2 id="pc" className="sech">Practice coaching</h2>
          <p className="small muted">From practice meetings with the donor simulator in the last 90 days. You see scores and skill areas; each person&apos;s conversations stay private to them.</p>
          {practice.length === 0 ? (
            <p className="muted">No scored practice meetings yet. Ask the team to try a ready-made donor in Learn → Donor simulator.</p>
          ) : (
            <div className="pcgrid">
              <div>
                <h3 className="teamh">Team skills, out of 10</h3>
                <ul className="skillbars">
                  {skills.map((k) => (
                    <li key={k.name} className={k.avg < 5 ? "weak" : k.avg >= 7 ? "strong" : ""}>
                      <span>{k.name}</span>
                      <span className="bar" aria-hidden="true"><span style={{ width: `${k.avg * 10}%` }} /></span>
                      <b>{k.avg.toFixed(1)}</b>
                    </li>
                  ))}
                </ul>
                {gap && (
                  <div className="pcgap">
                    <p className="small"><b>Biggest gap: {gap.name.toLowerCase()}.</b> {gapModule ? <>Academy module {SKILL_MODULE[gap.name]}, {gapModule.title}, teaches it.</> : null}</p>
                    {gapModule && (
                      <ActionForm action={assignLearning} submitLabel={`Assign module ${SKILL_MODULE[gap.name]} to everyone`} className="form inline">
                        <input type="hidden" name="courseId" value={gapModule.id} />
                        <input type="hidden" name="userId" value="" />
                        <input type="hidden" name="due" value={toDateInput(in2weeks)} />
                        <input type="hidden" name="note" value={`Our practice meetings show ${gap.name.toLowerCase()} is our biggest gap.`} />
                      </ActionForm>
                    )}
                  </div>
                )}
              </div>
              <div>
                <h3 className="teamh">Who is practising</h3>
                <div className="kpis mini">
                  <div><span>Not practised in 30 days</span><b>{notPractising}</b><span>of {members.length}</span></div>
                  {hasVideo && <div><span>Video minutes this month</span><b>{videoUsed}</b><span>of {videoAllow.allowed}{videoAllow.carried ? ` (${videoAllow.carried} carried over)` : ""}</span></div>}
                </div>
                <div className="tablewrap">
                  <table className="stack">
                    <thead><tr><th>Person</th><th className="num">Meetings, 30 days</th><th className="num">Average</th><th>Work on</th><th>Last</th></tr></thead>
                    <tbody>
                      {people.map(({ m, pr }) => (
                        <tr key={m.id}>
                          <td data-l="Person">{m.user.name}</td>
                          <td data-l="Meetings, 30 days" className="num">{pr.meetings30}{pr.video30 > 0 && <div className="small muted">{pr.video30} on video</div>}</td>
                          <td data-l="Average" className="num">{pr.avg ?? "–"}</td>
                          <td data-l="Work on" className="small">{pr.weakest ?? (pr.rated ? "No clear gap" : "–")}</td>
                          <td data-l="Last" className="small muted">{pr.last ? formatDate(pr.last) : "Not yet"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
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
