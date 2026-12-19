import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACADEMY_SORT } from "@/lib/academy";
import { minutesOf, narrationFor, RECORDED } from "@/lib/narration";
import { ModuleIntro } from "@/components/ModuleIntro";
import { moduleOn } from "@/lib/content-server";

export const metadata = { title: "Module introduction" };

export default async function IntroPage({ params }: { params: Promise<{ n: string }> }) {
  const s = await requireFeature("ACADEMY");
  const n = Number((await params).n);
  const nar = Number.isInteger(n) ? narrationFor(n) : undefined;
  if (!nar || !moduleOn(s.org.content, n)) notFound();
  const first = await db.lesson.findFirst({ where: { course: { sort: ACADEMY_SORT + n, org: { isPlatform: true } } }, orderBy: { sort: "asc" }, select: { id: true } });
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/learn">CC Academy</Link> / Module {n}</p>
        <h1>{nar.title}</h1>
        <p className="muted">A {minutesOf(nar)}-minute introduction to the module: what it covers and why it matters before your first lesson.</p>
        <ModuleIntro module={n} title={nar.title} slides={nar.slides} recorded={RECORDED.includes(n)} />
        <nav className="pager" aria-label="Module">
          {n > 1 ? <Link href={`/learn/intro/${n - 1}`} className="btn ghost sm">← Module {n - 1}</Link> : <span />}
          {first ? <Link href={`/learn/${first.id}`} className="btn sm">Start the first lesson →</Link> : <Link href="/learn" className="btn sm">Back to the Academy</Link>}
        </nav>
      </div>
    </main>
  );
}
