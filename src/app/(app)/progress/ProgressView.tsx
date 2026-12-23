import Link from "next/link";
import type { SessionInfo } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { moduleOn } from "@/lib/content-server";
import { teamReadiness } from "@/lib/readiness-data";
import { nextPoints } from "@/lib/readiness";
import { personPractice, skillAverages, SKILL_LESSON, SKILL_MODULE, type SimRow } from "@/lib/practice-insights";
import { LocalTime } from "@/components/LocalTime";
import { visibleEvents } from "@/lib/live-access";
import { milestones, weeklyActivity } from "@/lib/progress";



// One page for every development officer: where they stand, what is assigned to them,
// which practice skill to work on next and what to do this week. Managers see the same
// page for themselves, plus the team tabs.
/** One person's progress. `self` is the signed-in person's own page; otherwise a manager's or leader's view of a teammate (scores and skills, never what was said in practice). */
export async function ProgressView({ s, userId, name, self }: { s: SessionInfo; userId: string; name: string; self: boolean }) {
  const on = (f: (typeof s.org.features)[number]) => s.org.features.includes(f);
  const me = userId;
  const first = name.split(" ")[0];
  const T = (mine: string, theirs: string) => (self ? mine : theirs);
  const now = new Date();
  const academyOrg = await ensureAcademy();
  const { today, assignments, rows, progressOf } = await teamReadiness(s.org.id, s.org.content);
  const row = rows.find((r) => r.m.userId === me);
  const rank = row ? rows.indexOf(row) + 1 : null;

  const [academyLessons, done, sims, ourCourses, regs, videosWatched] = await Promise.all([
    academyOrg
      ? db.lesson.findMany({
          where: { course: { orgId: academyOrg, sort: { gte: ACADEMY_SORT } } },
          orderBy: [{ course: { sort: "asc" } }, { sort: "asc" }],
          select: { id: true, title: true, minutes: true, course: { select: { sort: true, title: true } } },
        }).then((ls) => ls.filter((l) => moduleOn(s.org.content, l.course.sort - ACADEMY_SORT)))
      : Promise.resolve([]),
    db.lessonCompletion.findMany({ where: { userId: me }, select: { lessonId: true, score: true, total: true } }),
    db.simSession.findMany({
      where: { orgId: s.org.id, userId: me, mode: "meeting", score: { not: null } },
      orderBy: { createdAt: "asc" },
      select: { userId: true, score: true, feedback: true, createdAt: true, videoId: true },
    }),
    on("TRAINING")
      ? db.course.findMany({ where: { orgId: s.org.id }, orderBy: { sort: "asc" }, select: { id: true, title: true, lessons: { select: { id: true } } } })
      : Promise.resolve([]),
    self && on("LIVE")
      ? db.eventRegistration.findMany({
          where: { userId: me, event: { startsAt: { gte: now } } },
          include: { event: { select: { id: true, title: true, startsAt: true } } },
          orderBy: { event: { startsAt: "asc" } },
          take: 3,
        })
      : Promise.resolve([]),
    db.videoView.count({ where: { userId: me } }),
  ]);
  const [recordings, attended, lessonDates] = await Promise.all([
    self && on("LIVE")
      ? db.liveEvent.findMany({
          where: { ...visibleEvents(s), status: "REPLAY", videoUrl: { not: "" } },
          orderBy: { startsAt: "desc" },
          take: 6,
          select: { id: true, title: true, startsAt: true, presenters: true, durationMinutes: true, registrations: { where: { userId: me }, select: { userId: true } } },
        })
      : Promise.resolve([]),
    on("LIVE") ? db.eventRegistration.count({ where: { userId: me, event: { startsAt: { lt: now } } } }) : Promise.resolve(0),
    db.lessonCompletion.findMany({ where: { userId: me }, select: { createdAt: true } }),
  ]);

  const doneIds = new Set(done.map((d) => d.lessonId));
  const nextLesson = academyLessons.find((l) => !doneIds.has(l.id));
  const practice: SimRow[] = sims.map((x) => ({ userId: x.userId, score: x.score, feedback: x.feedback, createdAt: x.createdAt, video: Boolean(x.videoId) }));
  const pr = personPractice(practice, now);
  const skills = skillAverages(practice);
  const firstLessonOfModule = (n: number) => academyLessons.find((l) => l.course.sort - ACADEMY_SORT === n);
  /** The lesson that teaches a practice skill, or its module's first lesson. */
  const lessonForSkill = (skill: string) => {
    const [m, t] = SKILL_LESSON[skill] ?? [SKILL_MODULE[skill], ""];
    return academyLessons.find((l) => l.course.sort - ACADEMY_SORT === m && l.title === t) ?? firstLessonOfModule(m);
  };
  const mine = assignments.filter((a) => !a.userId || a.userId === me);
  const r = row?.r;

  // This week's next steps, most useful first.
  const steps: { text: string; href: string; why: string }[] = [];
  const overdue = mine.find((a) => progressOf(me, a.course.lessons.map((l) => l.id)) < a.course.lessons.length && a.dueDate < today);
  if (overdue) steps.push({ text: `Finish “${overdue.course.title}”`, href: `/learn`, why: `Assigned${T(" to you", "")} and due ${formatDate(overdue.dueDate)}.` });
  if (on("SIMULATOR") && pr.meetings30 === 0) steps.push({ text: "Have a practice donor meeting", href: "/simulator", why: T("Practice is 35% of your readiness, and you haven't practised in 30 days.", `Practice is 35% of readiness, and ${first} hasn't practised in 30 days.`) });
  const weak = skills.find((x) => x.avg < 6);
  const weakLesson = weak ? lessonForSkill(weak.name) : undefined;
  if (weak && weakLesson) steps.push({ text: `Work on ${weak.name.toLowerCase()}`, href: `/learn/${weakLesson.id}`, why: `${T("Your", "The")} weakest practice skill (${weak.avg} of 10). This lesson teaches it.` });
  if (nextLesson) steps.push({ text: `Next lesson: ${nextLesson.title}`, href: `/learn/${nextLesson.id}`, why: `${nextLesson.minutes ? `About ${nextLesson.minutes} minutes. ` : ""}Picks up where ${T("you", first)} left off.` });
  if (self && on("LIVE") && !regs.length) steps.push({ text: "Sign up for a live session", href: "/live", why: "Free live trainings and Q&A with experienced fundraisers." });

  const quiz = done.filter((d) => d.total).reduce((a, d) => ({ right: a.right + (d.score ?? 0), asked: a.asked + (d.total ?? 0) }), { right: 0, asked: 0 });

  const weeks = weeklyActivity(lessonDates.map((d) => d.createdAt), sims.map((x) => x.createdAt), now);
  const weekMax = Math.max(1, ...weeks.map((w) => w.lessons + w.practice));
  const activeWeeks = weeks.filter((w) => w.lessons + w.practice > 0).length;
  const scores = sims.map((x) => x.score!);
  const allAssignedDone = mine.length > 0 && mine.every((a) => progressOf(me, a.course.lessons.map((l) => l.id)) >= a.course.lessons.length);
  const badges = milestones({
    lessons: row?.lessonsDone ?? doneIds.size,
    accuracy: quiz.asked >= 10 ? Math.round((quiz.right / quiz.asked) * 100) : null,
    practices: scores.length,
    bestPractice: scores.length ? Math.max(...scores) : null,
    liveAttended: attended,
    assignmentsDone: allAssignedDone,
    activeWeeks,
  });
  const earned = badges.filter((b) => b.done);
  const nextBadge = badges.find((b) => !b.done);
  const strongest = skills.length ? skills[skills.length - 1] : null;
  const plan = row ? nextPoints(row.act, on("SIMULATOR")) : null;
  const planHref = { overdue: "/learn", assigned: "/learn", lessons: nextLesson ? `/learn/${nextLesson.id}` : "/learn", practice: "/simulator", checks: "/learn" } as const;

  return (
    <>
        <div className="kpis">
          <div>
            <span>{T("My readiness", "Readiness")}</span>
            <b>{r?.score ?? 0}</b>
            <span>{r?.band ?? "Getting started"}, out of 100{rank && rows.length > 1 ? ` · ${rank} of ${rows.length} on ${T("your", "the")} team` : ""}</span>
          </div>
          <div><span>Academy lessons</span><b>{row?.lessonsDone ?? 0}</b><span>of {academyLessons.length} finished</span></div>
          <div><span>Knowledge checks</span><b>{quiz.asked ? `${Math.round((quiz.right / quiz.asked) * 100)}%` : "–"}</b><span>{quiz.asked ? `${quiz.right} of ${quiz.asked} right` : "none taken yet"}</span></div>
          {on("SIMULATOR") ? (
            <div><span>Practice meetings, 30 days</span><b>{pr.meetings30}</b><span>{pr.avg !== null ? `average score ${pr.avg}` : "none scored yet"}</span></div>
          ) : (
            <div><span>Videos watched</span><b>{videosWatched}</b><span>in Learn</span></div>
          )}
        </div>

        <div className="split2">
          <section className="panel" aria-labelledby="next">
            <h2 id="next" className="sech">{T("Do this next", `What would help ${first} next`)}</h2>
            {steps.length ? (
              <ol className="nextsteps">
                {steps.slice(0, 4).map((x) => (
                  <li key={x.text}><Link href={x.href}><b>{x.text}</b></Link><span className="small muted">{x.why}</span></li>
                ))}
              </ol>
            ) : <p className="muted">{T("You're caught up. Try a harder practice donor, or pick a course in Learn.", `${first} is caught up.`)}</p>}
          </section>

          <section className="panel" aria-labelledby="how">
            <h2 id="how" className="sech">{T("How your readiness is built", "How readiness is built")}</h2>
            <ul className="parts">
              <li><span>Learning</span><div className="meter" aria-hidden="true"><span style={{ width: `${r?.learning ?? 0}%` }} /></div><b>{r?.learning ?? 0}</b><span className="small muted">40% · lessons finished, plus anything assigned</span></li>
              <li><span>Knowledge</span><div className="meter" aria-hidden="true"><span style={{ width: `${r?.accuracy ?? 0}%` }} /></div><b>{r?.accuracy ?? "–"}</b><span className="small muted">25% · knowledge-check accuracy</span></li>
              <li><span>Practice</span><div className="meter" aria-hidden="true"><span style={{ width: `${r?.practice ?? 0}%` }} /></div><b>{r?.practice ?? "–"}</b><span className="small muted">35% · the last three practice meeting scores{r?.growth !== null && r?.growth !== undefined ? ` (${r.growth >= 0 ? "up" : "down"} ${Math.abs(r.growth)} since starting)` : ""}</span></li>
            </ul>
            {row && row.overdue > 0 && <p className="small">Overdue assignments take 5 points each off the score until they're finished.</p>}
            <details className="small" style={{ marginTop: 10 }}>
              <summary>How the score goes up and down</summary>
              <p>It goes <b>up</b> with every core lesson finished, every knowledge-check question answered right (the best try counts) and better practice meetings. It goes <b>down</b> when an assignment passes its due date (5 points each until finished), when a weaker practice meeting replaces a stronger one among the last three, or when new lessons are assigned. Anything not started counts as zero.</p>
              <p>Getting started is under 35, Building is 35 to 69 and Ready is 70 and up. A suggested guide: discovery visits with a manager's backup from about 50; asking for major gifts alone at 70 or more, with the last three practice meetings averaging 70 or more.</p>
            </details>
          </section>
        </div>

        {plan && plan.steps.length > 0 && (
          <section className="panel" aria-labelledby="pts" style={{ marginTop: 20 }}>
            <h2 id="pts" className="sech">{plan.nextBand ? T(`Your path to ${plan.nextBand}`, `${first}'s path to ${plan.nextBand}`) : T("Your next 5 points", `${first}'s next 5 points`)}</h2>
            <p className="small muted">
              {plan.nextBand ? `${plan.toNext} ${plan.toNext === 1 ? "point" : "points"} to ${plan.nextBand} (${plan.nextBand === "Ready" ? 70 : 35}). ` : `${T("You're", `${first} is`)} Ready. `}
              Each step shows the points it adds on its own{plan.steps.length >= 2 ? `; doing the top two adds about ${plan.topTwo}` : ""}.
            </p>
            <ul className="ptsteps">
              {plan.steps.map((x) => (
                <li key={x.kind}><b className="ptgain">+{x.gain}</b>{self ? <Link href={planHref[x.kind]}>{x.text}</Link> : <span>{x.text}</span>}</li>
              ))}
            </ul>
          </section>
        )}

        <div className="split2" style={{ marginTop: 20 }}>
          <section className="panel" aria-labelledby="act">
            <h2 id="act" className="sech">{T("My last 8 weeks", "Last 8 weeks")}</h2>
            <div className="weekbars" role="img" aria-label={`Activity by week: ${weeks.map((w) => `${w.label}, ${w.lessons} lessons and ${w.practice} practice meetings`).join("; ")}`}>
              {weeks.map((w) => (
                <div key={w.label} className="wb">
                  <div className="wbcol">
                    {w.practice > 0 && <span className="wbp" style={{ height: `${(w.practice / weekMax) * 100}%` }} />}
                    {w.lessons > 0 && <span className="wbl" style={{ height: `${(w.lessons / weekMax) * 100}%` }} />}
                  </div>
                  <span className="wblab">{w.label}</span>
                </div>
              ))}
            </div>
            <p className="small muted legendrow"><span className="key kl" /> Lessons <span className="key kp" /> Practice meetings · active {activeWeeks} of 8 weeks</p>
            {scores.length >= 2 && (
              <>
                <h3 className="sech" style={{ marginTop: 16, fontSize: 16 }}>Practice scores over time</h3>
                <Spark values={scores} />
                <p className="small muted">First {scores[0]}, latest {scores[scores.length - 1]}, best {Math.max(...scores)}{strongest ? ` · strongest skill: ${strongest.name.toLowerCase()}` : ""}.</p>
              </>
            )}
          </section>

          <section className="panel" aria-labelledby="ms">
            <h2 id="ms" className="sech">Milestones</h2>
            <p className="small muted">{earned.length} of {badges.length} earned{nextBadge ? `. Next: ${nextBadge.label.toLowerCase()}, ${nextBadge.hint}.` : ". Every milestone earned."}</p>
            <ul className="badges">
              {badges.map((b) => (
                <li key={b.label} className={b.done ? "on" : ""}>
                  <span className="bdot" aria-hidden="true">{b.done ? "✓" : ""}</span>
                  <span><b>{b.label}</b><span className="small muted">{b.done ? "Earned" : b.hint}</span></span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {on("SIMULATOR") && (
          <section className="panel" aria-labelledby="skills" style={{ marginTop: 20 }}>
            <h2 id="skills" className="sech">{T("My practice skills", "Practice skills")}</h2>
            {skills.length ? (
              <ul className="skillrows">
                {skills.map((k) => {
                  const l = lessonForSkill(k.name);
                  return (
                    <li key={k.name}>
                      <span>{k.name}</span>
                      <div className="meter" aria-hidden="true"><span style={{ width: `${k.avg * 10}%` }} /></div>
                      <b>{k.avg}</b>
                      <span className="small">{k.avg < 6 && l ? <Link href={`/learn/${l.id}`}>Lesson that helps</Link> : <span className="muted">{k.n} {k.n === 1 ? "meeting" : "meetings"}</span>}</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="muted">{self ? <>Your skill scores show up after your first scored practice meeting. <Link href="/simulator">Start one</Link>.</> : "Skill scores show up after the first scored practice meeting."}</p>}
          </section>
        )}

        <div className="split2" style={{ marginTop: 20 }}>
          <section className="panel" aria-labelledby="assigned">
            <h2 id="assigned" className="sech">{T("Assigned to me", "Assigned")}</h2>
            {mine.length ? (
              <ul className="plain">
                {mine.map((a) => {
                  const ls = a.course.lessons.map((l) => l.id);
                  const d = progressOf(me, ls);
                  const late = d < ls.length && a.dueDate < today;
                  return (
                    <li key={a.id}>
                      <b>{a.course.title}</b> <span className={late ? "tag hot" : "tag soft"}>{d >= ls.length ? "Done" : late ? "Overdue" : `Due ${formatDate(a.dueDate)}`}</span>
                      <div className="meter" aria-hidden="true"><span style={{ width: `${ls.length ? (d / ls.length) * 100 : 0}%` }} /></div>
                      <span className="small muted">{d} of {ls.length} lessons{a.note ? ` · ${a.note}` : ""}</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="muted">Nothing assigned right now.</p>}
          </section>

          {self && <section className="panel" aria-labelledby="ours">
            <h2 id="ours" className="sech">{on("TRAINING") ? "Our courses" : "Coming up"}</h2>
            {on("TRAINING") && (ourCourses.length ? (
              <ul className="plain">
                {ourCourses.map((c) => {
                  const d = progressOf(me, c.lessons.map((l) => l.id));
                  return (
                    <li key={c.id}>
                      <Link href={`/training/${c.id}`}>{c.title}</Link>
                      <div className="meter" aria-hidden="true"><span style={{ width: `${c.lessons.length ? (d / c.lessons.length) * 100 : 0}%` }} /></div>
                      <span className="small muted">{d} of {c.lessons.length} lessons</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="muted">Your organization hasn't added its own courses yet.</p>)}
            {on("LIVE") && (
              <>
                {on("TRAINING") && <h3 className="sech" style={{ marginTop: 18, fontSize: 16 }}>Live sessions I'm signed up for</h3>}
                {regs.length ? (
                  <ul className="plain">
                    {regs.map((x) => <li key={x.eventId}><Link href={`/live/e/${x.event.id}`}>{x.event.title}</Link> <span className="small muted">· <LocalTime iso={x.event.startsAt.toISOString()} /></span></li>)}
                  </ul>
                ) : <p className="small muted">None yet. <Link href="/live">See the Live calendar</Link>.</p>}
              </>
            )}
          </section>}
        </div>

        {self && on("LIVE") && (
          <section className="panel" aria-labelledby="rec" style={{ marginTop: 20 }}>
            <h2 id="rec" className="sech">Live stream recordings</h2>
            <p className="small muted">Missed a live stream? Every recording lands here and on the Live calendar after the session.</p>
            {recordings.length ? (
              <ul className="recs">
                {recordings.map((e) => (
                  <li key={e.id}>
                    <Link href={`/live/e/${e.id}`} className="recplay" aria-hidden="true" tabIndex={-1}>▶</Link>
                    <span>
                      <Link href={`/live/e/${e.id}`}><b>{e.title}</b></Link>
                      <span className="small muted">
                        <LocalTime iso={e.startsAt.toISOString()} withTime={false} /> · {e.durationMinutes} min
                        {e.presenters ? ` · ${e.presenters.split("\n")[0].split(",")[0]}` : ""}
                        {e.registrations.length ? " · you signed up" : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">No recordings yet. The first ones appear after our live streams start.</p>}
          </section>
        )}
    </>
  );
}

/** A small line chart of practice scores, oldest to newest, 0–100. */
function Spark({ values }: { values: number[] }) {
  const w = 320, h = 70, pad = 6;
  const x = (i: number) => pad + (i * (w - pad * 2)) / Math.max(1, values.length - 1);
  const y = (v: number) => h - pad - (v / 100) * (h - pad * 2);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Practice scores, oldest to newest: ${values.join(", ")}`}>
      <line x1={pad} x2={w - pad} y1={y(70)} y2={y(70)} className="sref" />
      <polyline points={pts} className="sline" />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={3} className="sdot" />)}
    </svg>
  );
}
