import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { initials, ROLE_LABEL } from "@/lib/format";
import { isStaff, LEVEL_LABEL } from "@/lib/permissions";
import { tierName } from "@/lib/hierarchy";
import { duration } from "@/lib/usage";
import { secondsByDay, secondsBySection, secondsByUser } from "@/lib/usage-data";
import { setSuperAdmin } from "../../../../admin-actions";
import { adminDeleteUser, adminResetLink } from "../../../../account-actions";
import { adminResetMfa } from "../../../../mfa-actions";
import { Field } from "@/components/Field";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DayBars, SectionBars } from "@/components/UsageCharts";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Person · CC Admin" };

export default async function AdminPerson({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSuperAdmin();
  const { id } = await params;
  const u = await db.user.findUnique({ where: { id }, include: { memberships: { include: { org: true } } } });
  if (!u) notFound();
  const [days, sections, totals, counts] = await Promise.all([
    secondsByDay({ userId: id }, 30),
    secondsBySection({ userId: id }, 30),
    secondsByUser({ userId: id }, 365),
    Promise.all([
      db.thread.count({ where: { authorId: id } }),
      db.reply.count({ where: { authorId: id } }),
      db.comment.count({ where: { authorId: id } }),
      db.share.count({ where: { authorId: id } }),
      db.lessonCompletion.count({ where: { userId: id } }),
      db.eventRegistration.count({ where: { userId: id } }),
    ]),
  ]);
  const [threads, replies, comments, shares, lessons, regs] = counts;
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/admin/people">People</Link> /</p>
        <div className="profilehead">
          <span className="avatar ink big" aria-hidden="true">{initials(u.name)}</span>
          <div>
            <h1>{u.name}{u.credentials ? <span className="creds">, {u.credentials}</span> : null}</h1>
            <p className="muted">{u.email} · joined <LocalTime iso={u.createdAt.toISOString()} withTime={false} />{u.lastSeenAt && <> · last active <LocalTime iso={u.lastSeenAt.toISOString()} /></>}</p>
          </div>
        </div>
        <div className="kpis">
          <div><b>{duration(days.slice(-7).reduce((a, d) => a + d.seconds, 0))}</b><span>last 7 days</span></div>
          <div><b>{duration(days.reduce((a, d) => a + d.seconds, 0))}</b><span>last 30 days</span></div>
          <div><b>{duration(totals.get(id) ?? 0)}</b><span>last 12 months</span></div>
          <div><b>{threads + replies + comments + shares}</b><span>posts, replies and comments</span></div>
        </div>
        <div className="grid2">
          <section className="panel" aria-labelledby="act">
            <h2 id="act" className="sech">Activity</h2>
            <DayBars data={days} label="Last 30 days" />
            <h3 style={{ margin: "18px 0 4px" }}>By section</h3>
            <SectionBars data={sections} />
          </section>
          <div className="side">
            <section className="panel" aria-labelledby="org">
              <h2 id="org" className="sech">Organization</h2>
              {u.memberships.map((m) => (
                <dl key={m.id} className="facts2">
                  <div><dt>Organization</dt><dd><Link href={`/admin/orgs/${m.orgId}`}>{m.org.name}</Link></dd></div>
                  <div><dt>Role</dt><dd>{ROLE_LABEL[m.role]}</dd></div>
                  {isStaff(m.role) && <div><dt>Tier</dt><dd>{tierName(m.tier)} ({LEVEL_LABEL[m.level].toLowerCase()} access)</dd></div>}
                  {isStaff(m.role) && m.seniorityTier && m.seniorityTier !== m.tier && <div><dt>Says they are</dt><dd>{tierName(m.seniorityTier)}</dd></div>}
                  <div><dt>Title</dt><dd>{m.title || "Not set"}</dd></div>
                  <div><dt>Team</dt><dd>{m.team || "Not set"}</dd></div>
                  {u.yearsExperience !== null && <div><dt>Experience</dt><dd>{u.yearsExperience} years</dd></div>}
                </dl>
              ))}
              <p className="small muted">{threads} discussions · {replies} replies · {comments} comments · {shares} shared posts · {lessons} lessons done · {regs} event registrations</p>
            </section>
            <section className="panel" aria-labelledby="pw">
              <h2 id="pw" className="sech">Password</h2>
              <p className="small muted">Make a one-time link for {u.name} to choose a new password (works for 24 hours). Useful when email isn&rsquo;t reaching them.</p>
              <ActionForm action={adminResetLink} submitLabel="Make a reset link"><input type="hidden" name="userId" value={u.id} /></ActionForm>
            </section>
            {u.id !== s.user.id && !u.isSuperAdmin && (
              <section className="panel" aria-labelledby="del">
                <h2 id="del" className="sech">Delete account</h2>
                <p className="small muted">For a privacy or records request. Deletes {u.name}&apos;s account, profile, training progress, practice sessions, posts and sign-ins. Prospects they owned become unassigned, and contact reports and log entries stay without their name. This can&apos;t be undone.</p>
                <ActionForm action={adminDeleteUser} submitLabel="Delete account">
                  <input type="hidden" name="userId" value={u.id} />
                  <Field name="confirm" label={`Type ${u.email} to confirm`} autoComplete="off" wide required />
                </ActionForm>
              </section>
            )}
            <section className="panel" aria-labelledby="mfa">
              <h2 id="mfa" className="sech">Two-step sign-in</h2>
              <p className="small muted">{u.totpEnabledAt ? `On. If ${u.name} has lost their phone and recovery codes, confirm who they are first (for example, a call to their work number), then clear it. They'll be signed out everywhere.` : "Off."}</p>
              {u.totpEnabledAt && <ActionForm action={adminResetMfa} submitLabel="Clear two-step sign-in"><input type="hidden" name="userId" value={u.id} /></ActionForm>}
            </section>
            <section className="panel" aria-labelledby="sa">
              <h2 id="sa" className="sech">CC admin access</h2>
              {u.id === s.user.id ? (
                <p className="muted">This is you.</p>
              ) : (
                <form action={setSuperAdmin}>
                  <input type="hidden" name="id" value={u.id} />
                  {u.isSuperAdmin ? <ConfirmButton label="Remove CC admin access" confirmLabel="Click again to remove" /> : <><input type="hidden" name="on" value="1" /><ConfirmButton label="Make CC admin" confirmLabel="Click again: they will see every organization" /></>}
                </form>
              )}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
