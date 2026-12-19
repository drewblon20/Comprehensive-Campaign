import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMY_SORT, type Question } from "@/lib/academy";
import { embedUrl } from "@/lib/video";
import { Quiz } from "./Quiz";
import { Listen } from "@/components/Listen";
import { LessonBody, plainLesson } from "@/components/LessonBody";
import { narrationFor } from "@/lib/narration";
import { moduleOn, visibleModules } from "@/lib/content-server";

export const metadata = { title: "Lesson" };

export default async function LessonPage({ params }: { params: Promise<{ lessonId: string }> }) {
  const s = await requireFeature("ACADEMY");
  const { lessonId } = await params;
  const l = await db.lesson.findFirst({
    where: { id: lessonId, course: { sort: { gte: ACADEMY_SORT }, org: { isPlatform: true } } },
    include: { course: { select: { id: true, title: true, sort: true, orgId: true } }, completions: { where: { userId: s.user.id } } },
  });
  if (!l || !moduleOn(s.org.content, l.course.sort - ACADEMY_SORT)) notFound();
  const courses = await db.course.findMany({
    where: { orgId: l.course.orgId, sort: { gte: ACADEMY_SORT } },
    select: { sort: true, lessons: { orderBy: { sort: "asc" }, select: { id: true, title: true } } },
  });
  const order = visibleModules(courses, s, ACADEMY_SORT).flatMap((c) => c.lessons);
  const idx = order.findIndex((x) => x.id === l.id);
  const prev = order[idx - 1];
  const next = order[idx + 1];
  const qs = ((l.questions ?? []) as Question[]).map((q) => ({ q: q.q, choices: q.choices }));
  const best = l.completions[0];
  const src = embedUrl(l.videoUrl);
  const moduleNo = l.course.sort - ACADEMY_SORT;
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small"><Link href="/learn">← CC Academy</Link> · Module {moduleNo}: {l.course.title} · Lesson {l.sort + 1}</p>
        <h1>{l.title}</h1>
        <p className="small muted">Lesson {idx + 1} of {order.length} · {l.minutes} minutes{best ? ` · Your best: ${best.score}/${best.total}` : ""}</p>
        <div className="lessontools">
          <Listen text={[l.title, plainLesson(l.body), l.takeaways.length ? "Key takeaways. " + l.takeaways.join(". ") : ""].join("\n\n")} label="Listen to this lesson" />
          {l.sort === 0 && narrationFor(moduleNo) && <Link href={`/learn/intro/${moduleNo}`} className="btn ghost sm">▶ Watch the module intro</Link>}
        </div>
        {src ? (
          <div className="video" style={{ margin: "16px 0" }}><iframe src={src} title={l.title} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" /></div>
        ) : null}
        <article className="prose panel" style={{ marginTop: 16 }}>
          <LessonBody text={l.body} />
        </article>
        {l.takeaways.length > 0 && (
          <section className="panel takeaways" aria-labelledby="tk">
            <h2 id="tk">Key takeaways</h2>
            <ul className="brief">{l.takeaways.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        )}
        {!src && l.script && (
          <details className="panel small" style={{ marginTop: 16 }}>
            <summary>Video script (for the lesson video)</summary>
            <p style={{ marginTop: 8 }}>{l.script}</p>
          </details>
        )}
        {qs.length > 0 && <Quiz lessonId={l.id} questions={qs} />}
        <nav className="pager" aria-label="Lessons">
          {prev ? <Link href={`/learn/${prev.id}`} className="btn ghost sm">← {prev.title}</Link> : <span />}
          {next ? <Link href={`/learn/${next.id}`} className="btn sm">{next.title} →</Link> : <Link href="/learn" className="btn sm">Finish</Link>}
        </nav>
      </div>
    </main>
  );
}
