import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { initials } from "@/lib/format";
import { seniorityText } from "@/components/PersonCard";

export const metadata = { title: "Profile" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const ms = await db.membership.findMany({ where: { userId: id }, include: { user: true, org: { select: { id: true, name: true, slug: true, rosterPublic: true } } } });
  // Visible to teammates, to everyone if the organization's roster is public, and to CC admins.
  const m = ms.find((x) => x.orgId === s.org.id) ?? ms.find((x) => x.org.rosterPublic) ?? (s.user.superAdmin || ms[0]?.user.openToTalk ? ms[0] : undefined);
  if (!m) notFound();
  const own = m.orgId === s.org.id;
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs">{own ? <Link href="/team">Team</Link> : <Link href={`/directory/${m.org.slug}`}>{m.org.name}</Link>} /</p>
        <div className="profilehead">
          <span className="avatar ink big" aria-hidden="true">{initials(m.user.name)}</span>
          <div>
            <h1>{m.user.name}{m.user.credentials ? <span className="creds">, {m.user.credentials}</span> : null}</h1>
            <p className="muted">{m.title || "Profile not finished"}{m.team ? ` · ${m.team}` : ""} · {m.org.name}</p>
          </div>
        </div>
        <dl className="facts2">
          {seniorityText(m) && <div><dt>Seniority</dt><dd>{seniorityText(m)}</dd></div>}
          {m.user.yearsExperience !== null && <div><dt>Experience</dt><dd>{m.user.yearsExperience} {m.user.yearsExperience === 1 ? "year" : "years"}</dd></div>}
          {m.team && <div><dt>Team</dt><dd>{m.team}</dd></div>}
          {own && <div><dt>Email</dt><dd><a href={`mailto:${m.user.email}`}>{m.user.email}</a></dd></div>}
        </dl>
        {m.user.talkTopics && <p className="pmeta small" style={{ marginBottom: 12 }}>{m.user.talkTopics.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="tag">{t}</span>)}</p>}
        {m.user.bio && <div className="prose">{m.user.bio.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>}
        {m.userId === s.user.id && <Link href="/profile" className="btn ghost">Edit your profile</Link>}
        {m.userId !== s.user.id && m.user.openToTalk && s.org.features.includes("LIVE") && <Link href={`/meet/request/${m.userId}`} className="btn">Request a conversation</Link>}
      </div>
    </main>
  );
}
