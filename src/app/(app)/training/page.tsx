import Link from "next/link";
import { LearnTabs } from "../learn/LearnTabs";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { pct } from "@/lib/campaign";
import { canEditCampaignData } from "@/lib/permissions";

export const metadata = { title: "Training" };

export default async function Training() {
  const s = await requireFeature("TRAINING");
  const staff = canEditCampaignData(s.role);
  const courses = await db.course.findMany({
    where: { orgId: s.org.id, sort: { lt: 1000 } },
    orderBy: { sort: "asc" },
    include: { lessons: { select: { id: true, completions: { where: { userId: s.user.id }, select: { userId: true } } } } },
  });
  return (
    <main className="band">
      <div className="wrap">
        <LearnTabs on="training" />
        <div className="vh">
          <div>
            <h1>Team courses</h1>
            <p className="muted">Short courses that get board members, volunteers and staff ready to talk about the campaign and make an ask.</p>
          </div>
          {staff && <Link href="/training/new" className="btn">New course</Link>}
        </div>
        <div className="cards">
          {courses.map((c) => {
            const done = c.lessons.filter((l) => l.completions.length).length;
            const n = c.lessons.length;
            return (
              <Link key={c.id} href={`/training/${c.id}`} className="card">
                <h2>{c.title}</h2>
                {c.description && <p className="muted">{c.description}</p>}
                <div className="row cardfoot" style={{ margin: 0 }}>
                  <span className="muted small">{n ? `${done} of ${n} lessons done` : "No lessons yet"}</span>
                  <b>{n ? `${Math.round(pct(done, n))}%` : ""}</b>
                  <div className="bar"><span className="a" style={{ width: `${pct(done, n)}%` }} /></div>
                </div>
              </Link>
            );
          })}
        </div>
        {!courses.length && <p className="empty panel">{staff ? "No courses yet. Create the first one." : "No courses yet."}</p>}
      </div>
    </main>
  );
}
