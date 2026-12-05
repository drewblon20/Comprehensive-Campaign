import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata = { title: "Nonprofit directory" };

export default async function Directory() {
  const s = await requireSession();
  const orgs = await db.organization.findMany({
    where: { rosterPublic: true, isPlatform: false, suspendedAt: null, slug: { not: null } },
    select: { id: true, name: true, slug: true, tagline: true, _count: { select: { memberships: true } }, cohorts: { select: { cohort: { select: { name: true } } } } },
    orderBy: { name: "asc" },
  });
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Nonprofit directory</h1>
            <p className="muted">Organizations that share their team roster. Find peers by title, team and experience. Turn yours on in Settings.</p>
          </div>
        </div>
        {orgs.length ? (
          <div className="cards">
            {orgs.map((o) => (
              <Link key={o.id} href={`/directory/${o.slug}`} className="card">
                <div className="cardtop">{o.id === s.org.id && <span className="tag hot">You</span>}{o.cohorts.map((c) => <span key={c.cohort.name} className="tag">{c.cohort.name}</span>)}</div>
                <h2>{o.name}</h2>
                {o.tagline && <p className="muted">{o.tagline}</p>}
                <p className="small muted cardfoot">{o._count.memberships} {o._count.memberships === 1 ? "person" : "people"}</p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="empty panel">No organization has made its roster public yet.</p>
        )}
      </div>
    </main>
  );
}
