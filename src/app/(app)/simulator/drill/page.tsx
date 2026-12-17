import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { DRILLS, skillScores, SKILLS, type Fb } from "@/lib/coach";
import { DrillForm } from "./DrillForm";

export const metadata = { title: "Two-minute drill" };

export default async function DrillPage({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const mine = await db.simSession.findMany({ where: { userId: s.user.id, mode: "meeting", score: { not: null } }, orderBy: { createdAt: "desc" }, take: 20, select: { feedback: true } });
  const skills = skillScores(mine.map((x) => x.feedback as Fb | null));
  const asked = (await searchParams).skill ?? "";
  const skill = DRILLS[asked] ? asked : skills[0]?.skill ?? "Purpose achieved";
  const d = DRILLS[skill];
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs"><Link href="/simulator">Donor simulator</Link> /</p>
        <h1>Two-minute drill: {skill}</h1>
        <p className="muted">One moment from a real meeting, practised on its own. Answer the way you would out loud. Each drill counts toward your skill scores.</p>
        <nav className="chips" aria-label="Skill" style={{ margin: "12px 0 16px" }}>
          {SKILLS.map((k) => <Link key={k} href={`/simulator/drill?skill=${encodeURIComponent(k)}`} aria-current={k === skill ? "page" : undefined}>{k}</Link>)}
        </nav>
        <section className="panel"><DrillForm key={skill} skill={skill} donor={d.donor} task={d.task} /></section>
        <p className="small muted" style={{ marginTop: 12 }}>Want the full lesson? Search the Academy for “{d.lesson}”, or <Link href="/simulator">practise a whole meeting</Link>.</p>
      </div>
    </main>
  );
}
