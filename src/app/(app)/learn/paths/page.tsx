import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { moduleOn } from "@/lib/content-server";
import { videoAllowed } from "@/lib/content";
import { canManageTeam } from "@/lib/permissions";
import { PATHS, defaultPath } from "@/lib/paths";

export const metadata = { title: "30-day paths" };

export default async function Paths({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const s = await requireSession();
  const { p } = await searchParams;
  const mine = defaultPath(s.audience, canManageTeam(s.role));
  const path = PATHS.find((x) => x.key === p) ?? mine;
  const academyOrg = await ensureAcademy();
  const mods = path.weeks.map((w) => w.module);
  const vids = path.weeks.flatMap((w) => w.videos);
  const [courses, videos, done, views, sims, assigned, nudges] = await Promise.all([
    academyOrg ? db.course.findMany({ where: { orgId: academyOrg, sort: { in: mods.map((m) => ACADEMY_SORT + m) } }, select: { sort: true, title: true, lessons: { orderBy: { sort: "asc" }, select: { id: true } } } }) : Promise.resolve([]),
    s.org.content.includes("guide:videos") ? db.videoTraining.findMany({ where: { academyNo: { in: vids }, published: true, org: { isPlatform: true } }, select: { id: true, academyNo: true, title: true, minutes: true, category: true } }) : Promise.resolve([]),
    db.lessonCompletion.findMany({ where: { userId: s.user.id }, select: { lessonId: true } }),
    db.videoView.findMany({ where: { userId: s.user.id }, select: { videoId: true } }),
    db.simSession.findMany({ where: { userId: s.user.id, score: { not: null } }, select: { score: true, seat: true } }),
    db.assignment.count({ where: { assignedById: s.user.id } }),
    db.nudge.count({ where: { fromUserId: s.user.id } }),
  ]);
  const doneIds = new Set(done.map((d) => d.lessonId));
  const seen = new Set(views.map((v) => v.videoId));
  const sim = s.org.features.includes("SIMULATOR");
  const practiceDone = (text: string, week: number) =>
    text.startsWith("Score 70") ? sims.some((x) => (x.score ?? 0) >= 70)
    : text.startsWith("Assign") ? assigned > 0
    : text.startsWith("Open Team progress") ? nudges > 0
    : text.startsWith("Switch seats") ? sims.some((x) => x.seat === "donor")
    : sims.filter((x) => x.seat !== "donor").length >= week;

  const weeks = path.weeks.map((w, i) => {
    const c = courses.find((x) => x.sort === ACADEMY_SORT + w.module && moduleOn(s.org.content, w.module));
    const lessonsDone = c ? c.lessons.filter((l) => doneIds.has(l.id)).length : 0;
    const next = c?.lessons.find((l) => !doneIds.has(l.id)) ?? c?.lessons[0];
    const vs = w.videos.map((n) => videos.find((v) => v.academyNo === n)).filter((v): v is NonNullable<typeof v> => Boolean(v && videoAllowed(v.category, s.org.content)));
    const items = [
      ...(c ? [{ done: lessonsDone === c.lessons.length }] : []),
      ...vs.map((v) => ({ done: seen.has(v.id) })),
      ...(sim ? [{ done: practiceDone(w.practice, i + 1) }] : []),
    ];
    return { w, i, c, lessonsDone, next, vs, finished: items.filter((x) => x.done).length, total: items.length };
  });
  const current = weeks.find((x) => x.finished < x.total)?.i ?? null;
  const all = weeks.reduce((a, x) => a + x.finished, 0);
  const tot = weeks.reduce((a, x) => a + x.total, 0);

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>30-day paths</h1>
            <p className="muted">Four weeks, about two hours each: one module, a few short videos and one practice step. {path.who}</p>
          </div>
          <form action="/learn/search" className="searchbox" role="search"><label htmlFor="q" className="sr-only">Search lessons and videos</label><input id="q" name="q" type="search" placeholder="Search lessons and videos" /><button className="btn sm" type="submit">Search</button></form>
        </div>
        <nav className="chips" aria-label="Choose a path" style={{ marginBottom: 16 }}>
          {PATHS.map((x) => (
            <Link key={x.key} href={`/learn/paths?p=${x.key}`} aria-current={x.key === path.key ? "page" : undefined}>{x.label}{x.key === mine.key ? " (yours)" : ""}</Link>
          ))}
        </nav>
        <p className="small" aria-live="polite"><b>{all} of {tot}</b> steps done{current === null ? ". Path complete." : `. You're on week ${current + 1}.`}</p>
        <div className="meter" aria-hidden="true" style={{ marginBottom: 20 }}><span style={{ width: `${tot ? (all / tot) * 100 : 0}%` }} /></div>
        <ol className="pathweeks">
          {weeks.map(({ w, i, c, lessonsDone, next, vs, finished, total }) => (
            <li key={i} className={`panel${i === current ? " pwcur" : ""}`}>
              <div className="pwhead"><span className="kicker">Week {i + 1}{i === current ? " · now" : finished === total ? " · done" : ""}</span><span className="small muted">{finished} of {total}</span></div>
              <h2 className="sech">{w.title}</h2>
              <ul className="pwitems">
                {c && next && <li className={lessonsDone === c.lessons.length ? "pwdone" : ""}><span aria-hidden="true">{lessonsDone === c.lessons.length ? "✓" : "○"}</span><span><Link href={`/learn/${next.id}`}>Module: {c.title}</Link> <span className="small muted">{lessonsDone} of {c.lessons.length} lessons{lessonsDone === c.lessons.length ? ", done" : ""}</span></span></li>}
                {vs.map((v) => (
                  <li key={v.id} className={seen.has(v.id) ? "pwdone" : ""}><span aria-hidden="true">{seen.has(v.id) ? "✓" : "○"}</span><span><Link href={`/learn/videos/${v.id}`}>Video: {v.title}</Link> <span className="small muted">{v.minutes ? `${v.minutes} min` : ""}{seen.has(v.id) ? ", watched" : ""}</span></span></li>
                ))}
                {sim && (() => { const ok = practiceDone(w.practice, i + 1); return <li className={ok ? "pwdone" : ""}><span aria-hidden="true">{ok ? "✓" : "○"}</span><span><Link href={w.practiceHref}>Practice: {w.practice}</Link>{ok && <span className="small muted"> done</span>}</span></li>; })()}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
