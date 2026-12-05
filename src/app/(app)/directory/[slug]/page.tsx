import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { byTeam, personSelect, PersonCard, toPerson } from "@/components/PersonCard";

export const metadata = { title: "Roster" };

export default async function Roster({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await requireSession();
  const org = await db.organization.findUnique({ where: { slug }, select: { id: true, name: true, tagline: true, rosterPublic: true, memberships: { select: personSelect } } });
  if (!org || !(org.rosterPublic || org.id === s.org.id || s.user.superAdmin)) notFound();
  const groups = byTeam(org.memberships.map(toPerson));
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/directory">Directory</Link> /</p>
        <div className="vh">
          <div>
            <h1>{org.name}</h1>
            {org.tagline && <p className="muted">{org.tagline}</p>}
          </div>
        </div>
        {groups.map(([team, people]) => (
          <section key={team} aria-label={team}>
            <h2 className="teamh">{team} <span className="muted">· {people.length}</span></h2>
            <div className="people">{people.map((p) => <PersonCard key={p.userId} p={p} />)}</div>
          </section>
        ))}
      </div>
    </main>
  );
}
