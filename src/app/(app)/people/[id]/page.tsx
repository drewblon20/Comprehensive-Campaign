import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { initials } from "@/lib/format";
import { seniorityText } from "@/components/PersonCard";
import { canManageTeam, canSeeTeamActivity } from "@/lib/permissions";
import { ProgressView } from "../../progress/ProgressView";

export const metadata = { title: "Profile" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const ms = await db.membership.findMany({ where: { userId: id }, include: { user: true, org: { select: { id: true, name: true, slug: true, rosterPublic: true } } } });
  // Visible to teammates, to everyone if the organization's roster is public, and to CC admins.
  const m = ms.find((x) => x.orgId === s.org.id) ?? ms.find((x) => x.org.rosterPublic) ?? (s.user.superAdmin || ms[0]?.user.openToTalk ? ms[0] : undefined);
  if (!m) notFound();
  const own = m.orgId === s.org.id;
  const [done, boss, reports] = await Promise.all([
    db.lessonCompletion.count({ where: { userId: m.userId } }),
    own && m.reportsToId ? db.membership.findUnique({ where: { id: m.reportsToId }, select: { userId: true, title: true, user: { select: { name: true } } } }) : null,
    own ? db.membership.findMany({ where: { reportsToId: m.id }, select: { userId: true, title: true, user: { select: { name: true } } } }) : [],
  ]);
  // Managers, directors and executives see a teammate's progress here, as on Team progress.
  const showProgress = own && m.role !== "BOARD" && (canManageTeam(s.role) || canSeeTeamActivity(s));
  const list = (t: string) => t.split(",").map((x) => x.trim()).filter(Boolean);
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small crumbs">{own ? <Link href="/team">Org chart</Link> : <Link href={`/directory/${m.org.slug}`}>{m.org.name}</Link>} /</p>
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
          {m.user.location && <div><dt>Based in</dt><dd>{m.user.location}</dd></div>}
          {m.user.education && <div><dt>Education</dt><dd>{m.user.education}</dd></div>}
          {m.user.languages && <div><dt>Languages</dt><dd>{m.user.languages}</dd></div>}
          <div><dt>Lessons completed</dt><dd>{done} {done === 1 ? "lesson" : "lessons"}, all courses</dd></div>
          {boss && <div><dt>Reports to</dt><dd><Link href={`/people/${boss.userId}`}>{boss.user.name}</Link></dd></div>}
          {reports.length > 0 && <div><dt>Leads</dt><dd>{reports.map((r, i) => <span key={r.userId}>{i ? ", " : ""}<Link href={`/people/${r.userId}`}>{r.user.name}</Link></span>)}</dd></div>}
          {own && <div><dt>Email</dt><dd><a href={`mailto:${m.user.email}`}>{m.user.email}</a></dd></div>}
          {m.user.linkedinUrl && <div><dt>LinkedIn</dt><dd><a href={m.user.linkedinUrl} target="_blank" rel="noopener noreferrer">Profile ↗</a></dd></div>}
        </dl>
        {(m.user.specialties || m.user.mentorAvailable) && <p className="pmeta small" style={{ marginBottom: 12 }}>{m.user.mentorAvailable && <span className="tag hot">Open to mentoring</span>}{list(m.user.specialties).map((t) => <span key={t} className="tag">{t}</span>)}</p>}
        {m.user.highlights && <section className="panel" style={{ margin: "12px 0" }}><h2 className="sech">Career highlights</h2><p style={{ whiteSpace: "pre-line" }}>{m.user.highlights}</p></section>}
        {m.user.talkTopics && <p className="pmeta small" style={{ marginBottom: 12 }}>{m.user.talkTopics.split(",").map((t) => t.trim()).filter(Boolean).map((t) => <span key={t} className="tag">{t}</span>)}</p>}
        {m.user.bio && <div className="prose">{m.user.bio.split(/\n\s*\n/).map((p, i) => <p key={i}>{p}</p>)}</div>}
        {m.userId === s.user.id && <Link href="/profile" className="btn ghost">Edit your profile</Link>}
        {m.userId !== s.user.id && m.user.openToTalk && s.org.features.includes("LIVE") && <Link href={`/meet/request/${m.userId}`} className="btn">Request a conversation</Link>}
      </div>
      {showProgress && (
        <div className="wrap" style={{ marginTop: 28 }}>
          <div className="vh">
            <div>
              <h2>{m.userId === s.user.id ? "Your progress" : `${m.user.name.split(" ")[0]}'s progress`}</h2>
              <p className="muted small">The same view {m.userId === s.user.id ? "you see" : "they see"} on My progress. Practice conversations stay private: scores and skill areas only, never what was said.</p>
            </div>
            <Link href="/team/readiness" className="btn ghost sm">Team progress</Link>
          </div>
          <ProgressView s={s} userId={m.userId} name={m.user.name} self={m.userId === s.user.id} />
        </div>
      )}
    </main>
  );
}
