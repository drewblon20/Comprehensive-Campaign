import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEATURES, orgFeatures } from "@/lib/features";
import { ROLE_LABEL } from "@/lib/format";
import { isStaff, LEVEL_LABEL } from "@/lib/permissions";
import { duration } from "@/lib/usage";
import { secondsByDay, secondsBySection, secondsByUser } from "@/lib/usage-data";
import { decidePodcast, setCohortOrg, setFeatures, setSuspended } from "../../../../admin-actions";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DayBars, SectionBars } from "@/components/UsageCharts";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Organization · CC Admin" };

export default async function AdminOrg({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const org = await db.organization.findUnique({
    where: { id },
    include: { memberships: { include: { user: true }, orderBy: { createdAt: "asc" } }, cohorts: true, campaign: { select: { name: true, goal: true } } },
  });
  if (!org) notFound();
  const [days, sections, week, month, cohorts] = await Promise.all([
    secondsByDay({ orgId: id }, 30),
    secondsBySection({ orgId: id }, 30),
    secondsByUser({ orgId: id }, 7),
    secondsByUser({ orgId: id }, 30),
    db.cohort.findMany({ orderBy: { name: "asc" } }),
  ]);
  const on = new Set(orgFeatures(org));
  const inCohort = new Set(org.cohorts.map((c) => c.cohortId));
  // Time per team (department)
  const teams = new Map<string, { people: number; seconds: number }>();
  for (const m of org.memberships) {
    const k = m.team || "No team yet";
    const t = teams.get(k) ?? { people: 0, seconds: 0 };
    teams.set(k, { people: t.people + 1, seconds: t.seconds + (month.get(m.userId) ?? 0) });
  }
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/admin/orgs">Organizations</Link> /</p>
        <div className="vh">
          <div>
            <h1>{org.name}</h1>
            <p className="muted">
              {org.campaign ? `Campaign: ${org.campaign.name}` : "No campaign"} · joined <LocalTime iso={org.createdAt.toISOString()} withTime={false} />
              {org.slug && <> · <a href={`/c/${org.slug}`} target="_blank" rel="noopener">Public page ↗</a></>}
              {org.rosterPublic && org.slug && <> · <Link href={`/directory/${org.slug}`}>Roster</Link></>}
            </p>
          </div>
          {!org.isPlatform && (
            <form action={setSuspended}>
              <input type="hidden" name="id" value={org.id} />
              {org.suspendedAt ? <button className="btn ghost">Restore access</button> : <><input type="hidden" name="suspend" value="1" /><ConfirmButton label="Suspend access" confirmLabel="Click again to suspend" /></>}
            </form>
          )}
        </div>
        {org.suspendedAt && <p className="msg err">Suspended: members can&rsquo;t sign in.</p>}
        {org.podcastRequestedAt && (
          <div className="panel reqrow" style={{ marginBottom: 20 }}>
            <div><b>Podcast request</b>{org.podcastRequestNote && <p className="muted">&ldquo;{org.podcastRequestNote}&rdquo;</p>}</div>
            <div className="tools">
              <form action={decidePodcast}><input type="hidden" name="id" value={org.id} /><input type="hidden" name="approve" value="1" /><button className="btn sm">Approve</button></form>
              <form action={decidePodcast}><input type="hidden" name="id" value={org.id} /><button className="btn ghost sm">Decline</button></form>
            </div>
          </div>
        )}

        <section className="panel" aria-labelledby="feat" style={{ marginBottom: 20 }}>
          <h2 id="feat" className="sech">Plan and features</h2>
          {org.isPlatform ? (
            <p className="muted">The Comprehensive Campaign&rsquo;s own organization always has every feature.</p>
          ) : (
            <ActionForm action={setFeatures} submitLabel="Save features" className="form one">
              <input type="hidden" name="id" value={org.id} />
              <label className="field" htmlFor="f_plan" style={{ maxWidth: 260 }}>
                <span>Plan</span>
                <select id="f_plan" name="plan" defaultValue={org.plan}><option value="STARTER">Starter</option><option value="PRO">Pro</option><option value="CAMPAIGN">Campaign</option></select>
              </label>
              <div className="featgrid">
                {FEATURES.map((f) => (
                  <label key={f.key} className="check">
                    <input type="checkbox" name={"f_" + f.key} defaultChecked={on.has(f.key)} />
                    <span><b>{f.label}</b><br /><span className="small muted">{f.hint}</span></span>
                  </label>
                ))}
              </div>
            </ActionForm>
          )}
        </section>

        <div className="grid2">
          <section className="panel scroll" aria-labelledby="mem">
            <h2 id="mem" className="sech">People and time</h2>
            <table className="stack">
              <thead><tr><th>Person</th><th>Role and access</th><th>Team</th><th className="num">7 days</th><th className="num">30 days</th><th>Last active</th></tr></thead>
              <tbody>
                {org.memberships.map((m) => (
                  <tr key={m.id}>
                    <td data-l="Person"><b><Link href={`/admin/people/${m.userId}`}>{m.user.name}</Link></b><br /><span className="small muted">{m.title || m.user.email}</span></td>
                    <td data-l="Role and access">{ROLE_LABEL[m.role]}{isStaff(m.role) ? ` · ${LEVEL_LABEL[m.level]}` : ""}</td>
                    <td data-l="Team">{m.team || <span className="muted">None</span>}</td>
                    <td data-l="7 days" className="num">{duration(week.get(m.userId) ?? 0)}</td>
                    <td data-l="30 days" className="num">{duration(month.get(m.userId) ?? 0)}</td>
                    <td data-l="Last active">{m.user.lastSeenAt ? <LocalTime iso={m.user.lastSeenAt.toISOString()} /> : <span className="muted">Never</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 style={{ margin: "24px 0 8px" }}>By team, last 30 days</h3>
            <table><tbody>{[...teams.entries()].sort((a, b) => b[1].seconds - a[1].seconds).map(([t, v]) => <tr key={t}><td>{t}</td><td className="small muted">{v.people} {v.people === 1 ? "person" : "people"}</td><td className="num">{duration(v.seconds)}</td></tr>)}</tbody></table>
          </section>
          <div className="side">
            <section className="panel" aria-labelledby="act">
              <h2 id="act" className="sech">Activity</h2>
              <DayBars data={days} label="Last 30 days" />
              <h3 style={{ margin: "18px 0 4px" }}>By section</h3>
              <SectionBars data={sections} />
            </section>
            <section className="panel" aria-labelledby="grp">
              <h2 id="grp" className="sech">Groups</h2>
              {cohorts.length ? cohorts.map((c) => (
                <form key={c.id} action={setCohortOrg} className="reqrow">
                  <input type="hidden" name="cohortId" value={c.id} />
                  <input type="hidden" name="orgId" value={org.id} />
                  <span>{c.name}</span>
                  {inCohort.has(c.id) ? <button className="btn ghost sm">Remove</button> : <><input type="hidden" name="on" value="1" /><button className="btn sm">Add</button></>}
                </form>
              )) : <p className="muted">No groups yet. <Link href="/admin/groups">Create one</Link>.</p>}
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
