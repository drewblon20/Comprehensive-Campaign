import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEATURE_LABEL } from "@/lib/features";
import { loadCampaign } from "@/lib/data";
import { totals } from "@/lib/campaign";
import { todayUTC } from "@/lib/dates";
import { money } from "@/lib/format";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { canManageTeam, canSeeTeamActivity, seesAllProspects, isStaff } from "@/lib/permissions";
import { readiness } from "@/lib/readiness";
import { weekMoves, type Move } from "@/lib/moves";
import { dismissNudge } from "@/app/readiness-actions";
import { currentQuestionDay, dayKey, questionShownOn } from "@/lib/community";
import { ensurePrompts } from "@/lib/wire";
import { pausedFeatures } from "@/lib/settings";
import { LocalTime } from "@/components/LocalTime";
import { startSteps } from "@/lib/start-here";
import { finishStart } from "@/app/practice-actions";

export const metadata = { title: "Your week" };

const DAY = 86_400_000;
const KIND_LABEL: Record<Move["kind"], string> = { learn: "Learn", donor: "Donor", practice: "Practice", live: "Live", community: "Community", team: "Team" };

function Ring({ value }: { value: number }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" className="ring" role="img" aria-label={`Readiness ${value} out of 100`}>
      <circle cx="60" cy="60" r={r} className="ring-bg" />
      <circle cx="60" cy="60" r={r} className="ring-fg" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 60 60)" />
      <text x="60" y="58" textAnchor="middle" className="ring-n">{value}</text>
      <text x="60" y="78" textAnchor="middle" className="ring-l">readiness</text>
    </svg>
  );
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ off?: string }> }) {
  const s = await requireSession();
  const { off } = await searchParams;
  const offLabel = off && off in FEATURE_LABEL ? FEATURE_LABEL[off as keyof typeof FEATURE_LABEL] : null;
  const on = (f: (typeof s.org.features)[number]) => s.org.features.includes(f);
  const today = todayUTC();
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  await ensurePrompts();
  const academyOrg = on("ACADEMY") ? await ensureAcademy() : null;

  const [c, modules, completions, sims, assignments, events, question, teamAssignments] = await Promise.all([
    loadCampaign(s.org.id),
    academyOrg ? db.course.findMany({ where: { orgId: academyOrg, sort: { gte: ACADEMY_SORT } }, orderBy: { sort: "asc" }, select: { title: true, sort: true, lessons: { orderBy: { sort: "asc" }, select: { id: true, title: true } } } }) : Promise.resolve([]),
    db.lessonCompletion.findMany({ where: { userId: s.user.id }, select: { lessonId: true, score: true, total: true, createdAt: true } }),
    db.simSession.findMany({ where: { userId: s.user.id, mode: "meeting" }, orderBy: { createdAt: "asc" }, select: { score: true, createdAt: true, persona: true } }),
    db.assignment.findMany({ where: { orgId: s.org.id, OR: [{ userId: s.user.id }, { userId: null }] }, orderBy: { dueDate: "asc" }, include: { course: { select: { title: true, lessons: { orderBy: { sort: "asc" }, select: { id: true } } } } } }),
    on("LIVE") ? db.liveEvent.findMany({ where: { startsAt: { gte: now }, status: "SCHEDULED", OR: [{ orgId: s.org.id }, { org: { isPlatform: true }, access: "PUBLIC" }] }, orderBy: { startsAt: "asc" }, take: 1, include: { registrations: { where: { userId: s.user.id }, select: { userId: true } } } }) : Promise.resolve([]),
    on("COMMUNITY") && questionShownOn(now) ? db.thread.findUnique({ where: { promptDate: currentQuestionDay(now) }, select: { id: true, title: true, replyCount: true } }) : Promise.resolve(null),
    canManageTeam(s.role) || canSeeTeamActivity(s) ? db.assignment.findMany({ where: { orgId: s.org.id, dueDate: { lt: today } }, include: { course: { select: { lessons: { select: { id: true } } } } } }) : Promise.resolve([]),
  ]);

  // Personal readiness, same measure managers see.
  const done = new Set(completions.map((x) => x.lessonId));
  const academyIds = new Set(modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const lessonsDone = [...done].filter((id) => academyIds.has(id)).length;
  const quiz = completions.filter((x) => academyIds.has(x.lessonId) && x.total);
  const scores = sims.filter((x) => x.score !== null).map((x) => x.score!);
  let assignedDone = 0, assignedTotal = 0;
  const overdue: { title: string; href: string }[] = [];
  const openAssigned: { title: string; href: string; due: Date }[] = [];
  for (const a of assignments) {
    const ls = a.course.lessons.map((l) => l.id);
    const d = ls.filter((id) => done.has(id)).length;
    assignedDone += d;
    assignedTotal += ls.length;
    const next = ls.find((id) => !done.has(id));
    if (!next) continue;
    if (a.dueDate < today) overdue.push({ title: a.course.title, href: `/learn/${next}` });
    else openAssigned.push({ title: a.course.title, href: `/learn/${next}`, due: a.dueDate });
  }
  const r = readiness({ lessonsDone, lessonsTotal: academyIds.size, right: quiz.reduce((n, x) => n + (x.score ?? 0), 0), asked: quiz.reduce((n, x) => n + (x.total ?? 0), 0), simScores: scores, assignedDone, assignedTotal, overdue: overdue.length });

  // Next Academy lesson.
  let nextLesson: { title: string; module: string; href: string } | null = null;
  for (const m of modules) {
    const l = m.lessons.find((x) => !done.has(x.id));
    if (l) { nextLesson = { title: l.title, module: `Module ${m.sort - ACADEMY_SORT}: ${m.title}`, href: `/learn/${l.id}` }; break; }
  }

  // My prospects (or everyone's for leaders with no portfolio of their own).
  const rehearsed = new Set(sims.map((x) => (x.persona as { prospectId?: string })?.prospectId).filter(Boolean));
  const mine = c.prospects.filter((p) => p.ownerId === s.user.id);
  const pool = on("PIPELINE") ? (mine.length || !seesAllProspects(s) ? mine : c.prospects) : [];
  const prio = new Map(c.priorities.map((p) => [p.id, p.name]));
  const prospects = pool.map((p) => ({ ...p, ask: Number(p.ask), capacity: p.capacity === null ? null : Number(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift), priority: p.priorityId ? prio.get(p.priorityId) ?? null : null, rehearsed: rehearsed.has(p.id) }));

  const ev = events[0];
  // Past-due assignments someone on the team hasn't finished.
  let teamOverdue = 0;
  if (teamAssignments.length) {
    const memberIds = (await db.membership.findMany({ where: { orgId: s.org.id }, select: { userId: true } })).map((m) => m.userId);
    for (const a of teamAssignments) {
      const people = a.userId ? [a.userId] : memberIds;
      const ls = a.course.lessons.map((l) => l.id);
      const n = await db.lessonCompletion.count({ where: { userId: { in: people }, lessonId: { in: ls } } });
      if (n < people.length * ls.length) teamOverdue++;
    }
  }
  const nudges = await db.nudge.findMany({ where: { toUserId: s.user.id, orgId: s.org.id, seenAt: null }, orderBy: { createdAt: "desc" }, take: 2, include: { from: { select: { name: true } } } });
  const moves = weekMoves({
    today,
    overdue,
    assigned: openAssigned,
    nextLesson: on("ACADEMY") ? nextLesson : null,
    prospects,
    lastPractice: sims.length ? sims[sims.length - 1].createdAt : null,
    simulator: on("SIMULATOR"),
    nextLive: ev ? { title: ev.title, when: ev.startsAt.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET", href: `/live/e/${ev.id}`, registered: ev.registrations.length > 0 } : null,
    question: question ? { title: question.title, href: `/community/t/${question.id}`, answers: question.replyCount } : null,
    teamOverdue,
    toResearch: on("PIPELINE") && isStaff(s.role)
      ? await db.prospect.findFirst({ where: { id: { in: pool.map((p) => p.id) }, stage: "IDENTIFIED", capacity: null, research: null }, orderBy: { ask: "desc" }, select: { id: true, name: true } })
      : null,
  });

  // Momentum this week.
  const lessonsWeek = completions.filter((x) => x.createdAt >= weekAgo).length;
  const practiceWeek = sims.filter((x) => x.createdAt >= weekAgo).length;
  const contactsWeek = mine.filter((p) => p.lastContact && p.lastContact >= new Date(today.getTime() - 7 * DAY)).length;
  const t = totals(c.goal, c.startDate, c.endDate, today, c.gifts);
  const first = s.user.name.replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.)\s+/, "").split(" ")[0];
  // "Welcome" on the first day, "Welcome back" after. No time-of-day greeting: we don't know their clock.
  const joined = (await db.user.findUnique({ where: { id: s.user.id }, select: { createdAt: true } }))?.createdAt ?? now;
  const greet = now.getTime() - joined.getTime() < DAY ? "Welcome" : "Welcome back";

  // Start here: the first steps for someone new, until they're done or put away.
  const me = await db.user.findUnique({ where: { id: s.user.id }, select: { startDone: true } });
  const steps = me?.startDone ? [] : startSteps({
    ...(await Promise.all([
      db.videoView.count({ where: { userId: s.user.id } }),
      db.scenarioAnswer.count({ where: { userId: s.user.id } }),
      db.contactReport.count({ where: { authorId: s.user.id } }),
      db.videoCheck.count({ where: { userId: s.user.id } }),
      db.videoTraining.findFirst({ where: { academyNo: 1, published: true }, select: { id: true } }),
    ]).then(([videos, scenarios, reports, videoChecks, v1]) => ({ videos, scenarios, reports, videoChecks, firstVideo: v1?.id ?? null }))),
    lessons: done.size, meetings: sims.length, prospects: mine.length,
    academy: on("ACADEMY"), simulator: on("SIMULATOR"), pipeline: on("PIPELINE"), officer: s.audience === "OFFICER" && isStaff(s.role),
  });
  const stepsLeft = steps.filter((x) => !x.done).length;

  return (
    <>
      {offLabel && (
        <div className="banner" role="status"><div className="wrap"><span>{(await pausedFeatures()).includes(off as never) ? `${offLabel} is paused for now and will be back soon.` : <>{offLabel} isn&rsquo;t turned on for {s.org.name}. Contact The Comprehensive Campaign to add it.</>}</span></div></div>
      )}
      <section className="band top weektop" aria-label="Your week">
        <div className="wrap weekhead">
          <div>
            <p className="kicker">Your week · <LocalTime iso={now.toISOString()} withTime={false} /></p>
            <h1>{greet}, {first}.</h1>
            {greet === "Welcome" && <p className="lede"><Link href="/learn/guide" className="btn sm hot">▶ New here? Watch the platform guide</Link></p>}
            <p className="lede">{moves.length ? `Here ${moves.length === 1 ? "is the one thing" : `are the ${moves.length} things`} most worth your time this week, from your learning${on("PIPELINE") ? ", your donors" : ""} and your team.` : "You're all caught up. Pick something to learn or practice below."}</p>
            <div className="momentum" aria-label="This week">
              <div><b>{lessonsWeek}</b><span>lessons this week</span></div>
              <div><b>{practiceWeek}</b><span>practice meetings</span></div>
              {on("PIPELINE") && <div><b>{contactsWeek}</b><span>donors contacted</span></div>}
              {r.growth !== null && <div><b className={r.growth >= 0 ? "up" : "down"}>{r.growth >= 0 ? "+" : ""}{r.growth}</b><span>practice score since you started</span></div>}
            </div>
          </div>
          <Link href={on("ACADEMY") ? "/learn" : "/simulator"} className="ringlink" title="See how to raise your readiness">
            <Ring value={r.score} />
            <span className="small">{r.band}. Learning {r.learning}% · checks {r.accuracy ?? "–"}{r.accuracy !== null ? "%" : ""} · practice {r.practice ?? "–"}</span>
          </Link>
        </div>
      </section>
      <main className="band">
        {nudges.length > 0 && (
          <div className="wrap">
            {nudges.map((n) => (
              <section key={n.id} className="panel nudge" aria-label={`Reminder from ${n.from.name}`}>
                <p><b>{n.from.name.split(" ")[0]} sent you a reminder:</b> {n.text}</p>
                <div className="nudgeact">
                  <Link href={n.href} className="btn sm">Do it now</Link>
                  <form action={dismissNudge}><input type="hidden" name="id" value={n.id} /><button type="submit" className="btn sm ghost">Got it</button></form>
                </div>
              </section>
            ))}
          </div>
        )}
        {stepsLeft > 0 && (
          <div className="wrap">
            <section className="panel starthere" aria-labelledby="sh">
              <div className="vh">
                <h2 id="sh" className="sech">Start here</h2>
                <span className="small muted">{steps.length - stepsLeft} of {steps.length} done</span>
              </div>
              <ol className="steps">
                {steps.map((x) => (
                  <li key={x.key} className={x.done ? "done" : ""}>
                    <span className="shtick" aria-hidden="true">{x.done ? "✓" : ""}</span>
                    <div><b>{x.done ? x.title : <Link href={x.href}>{x.title}</Link>}</b><span className="small muted">{x.detail}</span></div>
                    {x.done && <span className="sr-only">Done</span>}
                  </li>
                ))}
              </ol>
              <form action={finishStart}><button className="btn ghost sm">I know my way around: hide this</button></form>
            </section>
          </div>
        )}
        <div className="wrap grid2">
          <section aria-labelledby="moves">
            <h2 id="moves" className="sech">Your next moves</h2>
            {moves.length ? (
              <ol className="moves">
                {moves.map((m) => (
                  <li key={m.key} className={`move k-${m.kind}${m.urgent ? " urgent" : ""}`}>
                    <span className="mkind">{KIND_LABEL[m.kind]}</span>
                    <div className="mbody"><b>{m.title}</b><span className="muted small">{m.detail}</span></div>
                    <div className="mact">
                      {m.secondary && <Link href={m.secondary.href} className="btn sm">{m.secondary.cta}</Link>}
                      <Link href={m.href} className={m.secondary ? "btn ghost sm" : "btn sm"}>{m.cta}</Link>
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="empty">Nothing urgent. A practice meeting or the next lesson is always a good use of ten minutes.</p>}
          </section>
          <aside className="side">
            {on("PIPELINE") && isStaff(s.role) && (
              <Link href="/campaign" className="panel pulse">
                <span className="kicker">Campaign pulse</span>
                <b>{money(t.committed)} <span className="muted">of {money(t.goal)}</span></b>
                <div className="bar"><span className="a" style={{ width: `${Math.min(100, t.pctOfGoal)}%` }} /></div>
                <span className="small muted">{Math.round(t.pctOfGoal)}% raised · {Math.round(t.timePct)}% of time gone · {t.daysLeft.toLocaleString("en-US")} days left →</span>
              </Link>
            )}
            <section className="panel" aria-labelledby="quick">
              <h2 id="quick" className="sech">Ten minutes free?</h2>
              <ul className="quick">
                {on("SIMULATOR") && <li><Link href="/simulator">Practice a donor meeting</Link><span className="muted small">Scored debrief at the end</span></li>}
                {on("ACADEMY") && <li><Link href="/learn/scenarios">Try a scenario</Link><span className="muted small">What would you do?</span></li>}
                {on("ACADEMY") && nextLesson && <li><Link href={nextLesson.href}>{nextLesson.title}</Link><span className="muted small">Your next lesson</span></li>}
                <li><Link href="/learn/videos">Watch a video training</Link><span className="muted small">From The Comprehensive Campaign</span></li>
                {on("COMMUNITY") && <li><Link href="/community">Ask the community</Link><span className="muted small">Fundraisers everywhere</span></li>}
              </ul>
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}
