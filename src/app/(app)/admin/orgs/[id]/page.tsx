import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEATURES, PACKAGES, packageOf, orgFeatures, type PackageKey } from "@/lib/features";
import { CATALOG, orgContent } from "@/lib/content-server";
import { AUDIENCE_LABEL, isAudience } from "@/lib/content";
import { ROLE_LABEL } from "@/lib/format";
import { isStaff } from "@/lib/permissions";
import { TIER_OPTS, tierName } from "@/lib/hierarchy";
import { TEAMS } from "@/lib/permissions";
import { Field } from "@/components/Field";
import { duration } from "@/lib/usage";
import { secondsByDay, secondsBySection, secondsByUser } from "@/lib/usage-data";
import { adminAddPerson, adminRemovePerson, adminRevokeInvite, adminUpdatePerson, decidePodcast, deleteOrg, setCohortOrg, setContent, setFeatures, setPackage, setSso, setSuspended } from "../../../../admin-actions";
import { ssoEnabled } from "@/lib/sso";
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
  const [days, sections, week, month, cohorts, invites] = await Promise.all([
    secondsByDay({ orgId: id }, 30),
    secondsBySection({ orgId: id }, 30),
    secondsByUser({ orgId: id }, 7),
    secondsByUser({ orgId: id }, 30),
    db.cohort.findMany({ orderBy: { name: "asc" } }),
    db.invite.findMany({ where: { orgId: id, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
  ]);
  const on = new Set(orgFeatures(org));
  const content = orgContent(org);
  const groups = [...new Set(CATALOG.map((c) => c.group))];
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
            <>
            <div className="pkgs" role="group" aria-label="Package">
              {(Object.keys(PACKAGES) as PackageKey[]).map((k) => {
                const cur = packageOf(org.features) === k;
                return (
                  <form key={k} action={setPackage} className={`pkg${cur ? " on" : ""}`}>
                    <input type="hidden" name="id" value={org.id} />
                    <input type="hidden" name="pkg" value={k} />
                    <b>{PACKAGES[k].label}{cur ? " · current" : ""}</b>
                    <span className="small muted">{PACKAGES[k].hint}</span>
                    {!cur && <button className="btn sm">Switch to {PACKAGES[k].label}</button>}
                  </form>
                );
              })}
            </div>
            <p className="small muted" style={{ margin: "10px 0 6px" }}>Or turn individual features on and off:</p>
            <ActionForm action={setFeatures} submitLabel="Save features" className="form one">
              <input type="hidden" name="id" value={org.id} />
              <label className="field" htmlFor="f_plan" style={{ maxWidth: 260 }}>
                <span>Plan</span>
                <select id="f_plan" name="plan" defaultValue={org.plan}><option value="STARTER">Starter</option><option value="PRO">Pro</option><option value="CAMPAIGN">Campaign</option></select>
              </label>
              <div className="featgrid">
                {FEATURES.filter((f) => f.key !== "NEWS").map((f) => (
                  <label key={f.key} className="check">
                    <input type="checkbox" name={"f_" + f.key} defaultChecked={on.has(f.key)} />
                    <span><b>{f.label}</b><br /><span className="small muted">{f.hint}</span></span>
                  </label>
                ))}
              </div>
            </ActionForm>
            </>
          )}
        </section>

        {!org.isPlatform && (
          <section className="panel" aria-labelledby="cont" style={{ marginBottom: 20 }}>
            <h2 id="cont" className="sech">Content</h2>
            <p className="small muted">Choose the learning this organization sees: {content.size} of {CATALOG.length} items are on. Core modules, scenario areas and guides start on; audience tracks start off. A track covers its module and its scenario area.</p>
            <ActionForm action={setContent} submitLabel="Save content" className="form one">
              <input type="hidden" name="id" value={org.id} />
              {groups.map((g) => (
                <fieldset key={g} className="contentgroup">
                  <legend><b>{g}</b></legend>
                  <div className="featgrid">
                    {CATALOG.filter((c) => c.group === g).map((c) => (
                      <label key={c.key} className="check">
                        <input type="checkbox" name={"c_" + c.key} defaultChecked={content.has(c.key)} />
                        <span><b>{c.label}</b>{c.hint && <><br /><span className="small muted">{c.hint}</span></>}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </ActionForm>
          </section>
        )}

        {!org.isPlatform && (
          <section className="panel" aria-labelledby="sso" style={{ marginBottom: 20 }}>
            <h2 id="sso" className="sech">University sign-in</h2>
            <p className="small muted">{ssoEnabled() ? "Connect this account to its university's login through WorkOS. People already on the account (or with an open invite) can then sign in with their university credentials." : "Not available yet: add the WorkOS keys to the platform first."} It shows on the sign-in page only when the University sign-in (SSO) feature is on.</p>
            <ActionForm action={setSso} submitLabel="Save sign-in" className="form one">
              <input type="hidden" name="id" value={org.id} />
              <label>WorkOS organization id <input name="ssoOrgId" defaultValue={org.ssoOrgId ?? ""} placeholder="org_01H…" /></label>
              <label>Work email domains <input name="emailDomain" defaultValue={org.emailDomain} placeholder="ttu.edu" /></label>
            </ActionForm>
          </section>
        )}

        <div className="grid2">
          <section className="panel scroll" aria-labelledby="mem">
            <h2 id="mem" className="sech">People and time</h2>
            <table className="stack">
              <thead><tr><th>Person</th><th>Role and access</th><th>Team</th><th className="num">7 days</th><th className="num">30 days</th><th>Last active</th></tr></thead>
              <tbody>
                {org.memberships.map((m) => (
                  <tr key={m.id}>
                    <td data-l="Person"><b><Link href={`/admin/people/${m.userId}`}>{m.user.name}</Link></b><br /><span className="small muted">{m.title || m.user.email}</span></td>
                    <td data-l="Role and access">{ROLE_LABEL[m.role]}{isStaff(m.role) ? ` · ${tierName(m.tier)}` : ""}{isAudience(m.audience) && m.audience !== "OFFICER" ? <><br /><span className="small muted">{AUDIENCE_LABEL[m.audience]}</span></> : null}</td>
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

        <section className="panel scroll" aria-labelledby="manage" style={{ marginTop: 20 }}>
          <h2 id="manage" className="sech">Manage professionals</h2>
          <p className="muted small" style={{ marginBottom: 12 }}>Change anyone&rsquo;s role, tier or team, remove them, or add someone new. Tier decides what they can see.</p>
          <datalist id="teams">{TEAMS.map((t) => <option key={t} value={t} />)}</datalist>
          <table className="stack">
            <thead><tr><th>Person</th><th>Role, tier and team</th><th /></tr></thead>
            <tbody>
              {org.memberships.map((m) => (
                <tr key={m.id}>
                  <td data-l="Person"><b>{m.user.name}</b><br /><span className="small muted">{m.user.email}</span></td>
                  <td data-l="Role, tier and team">
                    <ActionForm action={adminUpdatePerson} submitLabel="Save" className="tools">
                      <input type="hidden" name="id" value={m.id} />
                      <select name="role" defaultValue={m.role} aria-label={`Role for ${m.user.name}`} style={{ width: "auto" }}>
                        {(["OWNER", "ADMIN", "STAFF", "BOARD", "VOLUNTEER"] as const).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                      </select>
                      <select name="tier" defaultValue={String(m.tier)} aria-label={`Tier for ${m.user.name}`} style={{ width: "auto" }}>
                        {TIER_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select>
                      <input name="team" defaultValue={m.team} list="teams" aria-label={`Team for ${m.user.name}`} placeholder="Team" style={{ width: "12em" }} />
                    </ActionForm>
                  </td>
                  <td className="acts">
                    <form action={adminRemovePerson}>
                      <input type="hidden" name="id" value={m.id} />
                      <ConfirmButton label="Remove" confirmLabel="Click again to remove" />
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {invites.length > 0 && (
            <>
              <h3 style={{ margin: "20px 0 8px" }}>Pending invites</h3>
              <table className="stack"><tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td data-l="Email">{i.email}</td>
                    <td data-l="Role">{ROLE_LABEL[i.role]}{isStaff(i.role) ? ` · Tier ${i.tier}` : ""}{i.team ? ` · ${i.team}` : ""}</td>
                    <td className="acts"><form action={adminRevokeInvite}><input type="hidden" name="id" value={i.id} /><button className="btn ghost sm">Revoke</button></form></td>
                  </tr>
                ))}
              </tbody></table>
            </>
          )}
          <h3 style={{ margin: "20px 0 8px" }}>Add a professional</h3>
          <ActionForm action={adminAddPerson} submitLabel="Add to this organization">
            <input type="hidden" name="orgId" value={org.id} />
            <Field name="email" label="Work email" type="email" required />
            <Field name="title" label="Job title" />
            <Field name="role" label="Role" type="select" defaultValue="STAFF" options={[["ADMIN", "Admin"], ["STAFF", "Staff"], ["BOARD", "Board member"], ["VOLUNTEER", "Volunteer"]]} />
            <Field name="tier" label="Tier" type="select" defaultValue="3" options={TIER_OPTS} />
            <label className="field" htmlFor="f_team"><span>Team</span><input id="f_team" name="team" list="teams" placeholder="For example: Major Gifts" /></label>
          </ActionForm>
        </section>

        {!org.isPlatform && (
          <details className="panel danger" style={{ marginTop: 20 }}>
            <summary>Delete this organization</summary>
            <p className="muted" style={{ margin: "8px 0 12px" }}>Deletes the organization, its campaign, prospects, gifts, posts and time records for good. People who belong only to this organization lose their accounts. This can&rsquo;t be undone.</p>
            <ActionForm action={deleteOrg} submitLabel="Delete permanently" className="form one">
              <input type="hidden" name="id" value={org.id} />
              <Field name="confirm" label={`Type ${org.name} to confirm`} required autoComplete="off" />
            </ActionForm>
          </details>
        )}
      </div>
    </main>
  );
}
