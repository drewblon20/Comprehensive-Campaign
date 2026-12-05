import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { pct } from "@/lib/campaign";
import { LearnTabs } from "./LearnTabs";

export const metadata = { title: "CC Academy" };

export default async function Learn() {
  const s = await requireFeature("ACADEMY");
  const orgId = await ensureAcademy();
  const modules = orgId
    ? await db.course.findMany({
        where: { orgId, sort: { gte: ACADEMY_SORT } },
        orderBy: { sort: "asc" },
        include: { lessons: { orderBy: { sort: "asc" }, select: { id: true, title: true, minutes: true, completions: { where: { userId: s.user.id }, select: { score: true, total: true } } } } },
      })
    : [];
  const all = modules.flatMap((m) => m.lessons);
  const done = all.filter((l) => l.completions.length);
  const right = done.reduce((n, l) => n + (l.completions[0].score ?? 0), 0);
  const asked = done.reduce((n, l) => n + (l.completions[0].total ?? 0), 0);
  const next = all.find((l) => !l.completions.length);
  return (
    <main className="band">
      <div className="wrap">
        <LearnTabs on="academy" />
        <div className="vh">
          <div>
            <h1>CC Academy</h1>
            <p className="muted">A complete fundraising program in {modules.length} modules and {all.length} lessons, from why people give to leading a campaign. Each lesson takes about eight minutes and ends with a three-question knowledge check built on real situations.</p>
          </div>
          {next && <Link href={`/learn/${next.id}`} className="btn">{done.length ? "Continue" : "Start lesson 1"}</Link>}
        </div>
        <div className="kpis" style={{ marginBottom: 20 }}>
          <div><span>Lessons complete</span><b>{done.length} of {all.length}</b><div className="bar"><span className="a" style={{ width: `${pct(done.length, all.length)}%` }} /></div></div>
          <div><span>Knowledge checks</span><b>{asked ? `${Math.round((right / asked) * 100)}%` : "–"}</b><span>{right} of {asked} correct (best attempts)</span></div>
          <div><span>Time to finish</span><b>{Math.round(all.filter((l) => !l.completions.length).reduce((n, l) => n + l.minutes, 0) / 60 * 10) / 10} hrs</b><span>remaining</span></div>
        </div>
        <ol className="modules">
          {modules.map((m, i) => {
            const d = m.lessons.filter((l) => l.completions.length).length;
            return (
              <li key={m.id} className="panel">
                <div className="lessonhead">
                  <span className="lessonno">{i + 1}</span>
                  <div><h2>{m.title}</h2><p className="small muted">{m.description}</p></div>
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
