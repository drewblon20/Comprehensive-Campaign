import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { visibleModules } from "@/lib/content-server";
import { trackFor } from "@/lib/content";
import { narrationFor } from "@/lib/narration";
import { pct } from "@/lib/campaign";
import { formatDate, todayUTC } from "@/lib/dates";

export const metadata = { title: "CC Academy" };

export default async function Learn() {
  const s = await requireFeature("ACADEMY");
  const orgId = await ensureAcademy();
  const found = orgId
    ? await db.course.findMany({
        where: { orgId, sort: { gte: ACADEMY_SORT } },
        orderBy: { sort: "asc" },
        include: { lessons: { orderBy: { sort: "asc" }, select: { id: true, title: true, minutes: true, completions: { where: { userId: s.user.id }, select: { score: true, total: true } } } } },
      })
    : [];
  const modules = visibleModules(found, s, ACADEMY_SORT);
  const track = trackFor(s.audience);
  const all = modules.flatMap((m) => m.lessons);
  const done = all.filter((l) => l.completions.length);
  const right = done.reduce((n, l) => n + (l.completions[0].score ?? 0), 0);
  const asked = done.reduce((n, l) => n + (l.completions[0].total ?? 0), 0);
  const next = all.find((l) => !l.completions.length);
  const assigned = await db.assignment.findMany({
    where: { orgId: s.org.id, OR: [{ userId: s.user.id }, { userId: null }] },
    orderBy: { dueDate: "asc" },
    include: { course: { select: { title: true, lessons: { orderBy: { sort: "asc" }, select: { id: true, completions: { where: { userId: s.user.id }, select: { userId: true } } } } } } },
  });
  const open = assigned
    .map((a) => ({ a, total: a.course.lessons.length, done: a.course.lessons.filter((l) => l.completions.length).length, nextId: a.course.lessons.find((l) => !l.completions.length)?.id }))
    .filter((x) => x.done < x.total);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>CC Academy</h1>
            {track && modules.some((m) => m.sort - ACADEMY_SORT === track.module) && <p className="small" style={{ marginBottom: 6 }}><b>Start with your track:</b> {track.label}, made for people who ask for gifts alongside other work.</p>}
            <p className="muted">A complete fundraising program in {modules.length} modules and {all.length} lessons, from why people give to leading a campaign. Each lesson takes about eight minutes and ends with a three-question knowledge check built on real situations.</p>
          </div>
          {next && <Link href={`/learn/${next.id}`} className="btn">{done.length ? "Continue" : "Start lesson 1"}</Link>}
        </div>
        {open.length > 0 && (
          <section className="panel assigned" aria-labelledby="asg" style={{ marginBottom: 20 }}>
            <h2 id="asg" className="sech">Assigned to you</h2>
            <ul className="assignlist">
              {open.map(({ a, total, done, nextId }) => (
                <li key={a.id}>
                  <div><b>{a.course.title}</b><div className="small muted">{done} of {total} lessons · due {formatDate(a.dueDate)}{a.dueDate < todayUTC() && <span className="late"> · overdue</span>}</div>{a.note && <div className="small">{a.note}</div>}</div>
                  {nextId && <Link href={`/learn/${nextId}`} className="btn sm">{done ? "Continue" : "Start"}</Link>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="kpis" style={{ marginBottom: 20 }}>
          <div><span>Lessons complete</span><b>{done.length} of {all.length}</b><div className="bar"><span className="a" style={{ width: `${pct(done.length, all.length)}%` }} /></div></div>
          <div><span>Knowledge checks</span><b>{asked ? `${Math.round((right / asked) * 100)}%` : "–"}</b><span>{right} of {asked} correct (best attempts)</span></div>
          <div><span>Time to finish</span><b>{Math.round(all.filter((l) => !l.completions.length).reduce((n, l) => n + l.minutes, 0) / 60 * 10) / 10} hrs</b><span>remaining</span></div>
        </div>
        <ol className="modules">
          {modules.map((m) => {
            const d = m.lessons.filter((l) => l.completions.length).length;
            const n = m.sort - ACADEMY_SORT;
            const yours = track?.module === n;
            return (
              <li key={m.id} className="panel">
                <div className="lessonhead">
                  <span className="lessonno">{n}</span>
                  <div><h2>{m.title}{yours && <span className="tag" style={{ marginLeft: 8 }}>Your track</span>}</h2><p className="small muted">{m.description}</p>{narrationFor(n) && <Link href={`/learn/intro/${n}`} className="small">▶ Module intro video</Link>}</div>
                  <span className={"tag" + (d === m.lessons.length ? " ok" : "")}>{d}/{m.lessons.length}</span>
                </div>
                <ol className="lessonlist">
                  {m.lessons.map((l) => {
                    const c = l.completions[0];
                    return (
                      <li key={l.id} className={c ? "done" : ""}>
                        <Link href={`/learn/${l.id}`}>{l.title}</Link>
                        <span className="small muted">{l.minutes} min{c ? ` · ✓ ${c.score}/${c.total}` : ""}</span>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ol>
        {!modules.length && <p className="empty panel">The Academy is being set up. Check back shortly.</p>}
      </div>
    </main>
  );
}
