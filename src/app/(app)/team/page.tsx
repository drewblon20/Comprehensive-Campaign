import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { ROLE_LABEL } from "@/lib/format";
import { canManageTeam, isStaff, LEVEL_ACCESS, TEAMS } from "@/lib/permissions";
import { TIER_OPTS, TIERS, tierLevel, tierMismatch, tierName } from "@/lib/hierarchy";
import { PLANS } from "@/lib/plans";
import { changeRole, createInvite, removeMember, revokeInvite } from "../../actions";
import { setAccess, setAudience } from "../../profile-actions";
import { AUDIENCES, AUDIENCE_LABEL, isAudience, isLight } from "@/lib/content";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field } from "@/components/Field";
import { OrgChart, type ChartMember } from "./OrgChart";

export const metadata = { title: "Team" };

const ROLE_OPTS: [string, string][] = [
  ["STAFF", "Staff (uses a seat)"],
  ["ADMIN", "Admin (uses a seat)"],
  ["BOARD", "Board member (free)"],
  ["VOLUNTEER", "Volunteer (free)"],
];

export default async function Team() {
  const s = await requireSession();
  const admin = canManageTeam(s.role);
  const [members, invites, org] = await Promise.all([
    db.membership.findMany({ where: { orgId: s.org.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    admin ? db.invite.findMany({ where: { orgId: s.org.id, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
    db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { rosterPublic: true, emailDomain: true, slug: true } }),
  ]);
  const done = await db.lessonCompletion.groupBy({ by: ["userId"], where: { userId: { in: members.map((m) => m.userId) } }, _count: { _all: true } });
  const doneBy = new Map(done.map((d) => [d.userId, d._count._all]));
  const plan = PLANS[s.org.plan];
  const staffSeats = members.filter((m) => isStaff(m.role) && !isLight(m.audience)).length + invites.filter((i) => isStaff(i.role) && !isLight(i.audience)).length;
  const lightSeats = members.filter((m) => isStaff(m.role) && isLight(m.audience)).length + invites.filter((i) => isStaff(i.role) && isLight(i.audience)).length;
  const AUD_OPTS = AUDIENCES.map((a) => [a.key, a.label] as [string, string]);
  const chart: ChartMember[] = members.map((m) => ({
    id: m.id, userId: m.userId, name: m.user.name, title: m.title, team: m.team, tier: m.tier, staff: isStaff(m.role), reportsToId: m.reportsToId,
    email: m.user.email, role: m.role, roleLabel: ROLE_LABEL[m.role], tierLabel: tierName(m.tier), credentials: m.user.credentials, years: m.user.yearsExperience,
    bio: m.user.bio, topics: m.user.talkTopics, openToTalk: m.user.openToTalk, joined: formatDate(m.createdAt),
    location: m.user.location, specialties: m.user.specialties, mentor: m.user.mentorAvailable, lessons: doneBy.get(m.userId) ?? 0,
    tierWarn: isStaff(m.role) ? tierMismatch(m.title, m.tier) : null,
  }));
  const staffMembers = members.filter((m) => isStaff(m.role)).sort((a, b) => b.tier - a.tier || a.user.name.localeCompare(b.user.name));
  const requests = members.filter((m) => isStaff(m.role) && m.seniorityTier && m.seniorityTier !== m.tier);

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Org chart</h1>
            <p className="muted">
              Everyone at {s.org.name}, who they report to and their advancement tier. Click a name for details.{admin ? " Below the chart you invite people, approve tiers and set reporting lines." : ""} {org.rosterPublic ? <>Your roster is <b>public</b>: other organizations can see it in the <Link href="/directory">directory</Link>.</> : <>Your roster is private to your team.</>}
            </p>
          </div>
          <Link href="/roles" className="btn ghost">What the eight tiers mean</Link>
        </div>

        {admin && chart.some((m) => m.tierWarn) && (
          <p className="tierwarn" role="note"><b>Check {chart.filter((m) => m.tierWarn).length === 1 ? "one person’s tier" : `${chart.filter((m) => m.tierWarn).length} people’s tiers`}.</b> {chart.filter((m) => m.tierWarn).map((m) => m.name).join(", ")}: the job title and the tier don&rsquo;t match, so the chart may put them in the wrong place. Fix the tier below, or the title on their profile.</p>
        )}

        <OrgChart members={chart} />

        {admin && (
          <>
            <div className="vh" style={{ marginTop: 40 }}>
              <div>
                <h2>Manage access</h2>
                <p className="muted">Role decides what someone can manage. Their advancement tier decides how much campaign information they see. People choose their tier on their profile; you approve it here.</p>
              </div>
            </div>
            <div className="kpis">
              <div><b>{staffSeats}{plan.extraSeat === null ? ` of ${plan.included}` : ""}</b><span>staff seats in use{plan.extraSeat !== null ? ` (${plan.included} included)` : ""}</span></div>
              {lightSeats > 0 && <div><b>{lightSeats}</b><span>campus askers (faculty, deans, athletics) on lighter seats</span></div>}
              <div><b>{members.filter((m) => !isStaff(m.role)).length}</b><span>board and volunteers, free</span></div>
              <div><b>{requests.length}</b><span>{requests.length === 1 ? "access request" : "access requests"}</span></div>
            </div>
            <details className="panel levels">
              <summary>What each tier sees</summary>
              <ul>{TIERS.slice().reverse().map((t) => <li key={t.n}><b>{t.n}. {t.name}:</b> {LEVEL_ACCESS[tierLevel(t.n)]}.</li>)}<li><b>Board members and volunteers:</b> only the prospects assigned to them, and no gifts.</li></ul>
              <p className="small"><Link href="/roles">The full guide to tiers and areas</Link></p>
            </details>
            <div className="grid2">
              <div className="panel scroll">
                <h2 style={{ marginBottom: 12 }}>Members</h2>
                <table className="stack">
                  <thead><tr><th>Name</th><th>Role</th><th>Asks as</th><th>Access and team</th><th /></tr></thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td data-l="Name"><b>{m.user.name}</b><br /><span className="small muted">{m.user.email}</span></td>
                        <td data-l="Role">
                          {m.role === "OWNER" || m.userId === s.user.id ? (
                            ROLE_LABEL[m.role]
                          ) : (
                            <ActionForm action={changeRole} submitLabel="Change" className="tools">
                              <input type="hidden" name="id" value={m.id} />
                              <select name="role" defaultValue={m.role} aria-label={`Role for ${m.user.name}`} style={{ width: "auto" }}>
                                {ROLE_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                              </select>
                            </ActionForm>
                          )}
                        </td>
                        <td data-l="Asks as">
                          <ActionForm action={setAudience} submitLabel="Save" className="tools">
                            <input type="hidden" name="id" value={m.id} />
                            <select name="audience" defaultValue={isAudience(m.audience) ? m.audience : "OFFICER"} aria-label={`${m.user.name} asks as`} style={{ width: "auto", maxWidth: "13em" }}>
                              {AUD_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                            </select>
                          </ActionForm>
                        </td>
                        <td data-l="Access and team">
                          {isStaff(m.role) ? (
                            <ActionForm action={setAccess} submitLabel="Save" className="tools">
                              <input type="hidden" name="id" value={m.id} />
                              <select name="tier" defaultValue={String(m.tier)} aria-label={`Tier for ${m.user.name}`} style={{ width: "auto" }}>
                                {(m.role === "OWNER" ? TIER_OPTS.filter(([v]) => +v >= 7) : TIER_OPTS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                              </select>
                              <input name="team" defaultValue={m.team} list="teams" aria-label={`Team for ${m.user.name}`} placeholder="Team" style={{ width: "11em" }} />
                              <select name="reportsTo" defaultValue={m.reportsToId ?? ""} aria-label={`${m.user.name} reports to`} style={{ width: "auto", maxWidth: "14em" }}>
                                <option value="">Reports to: by team</option>
                                {staffMembers.filter((x) => x.id !== m.id).map((x) => <option key={x.id} value={x.id}>Reports to {x.user.name}</option>)}
                              </select>
                            </ActionForm>
                          ) : (
                            <span className="muted">{m.team || "No team"}</span>
                          )}
                          {isStaff(m.role) && tierMismatch(m.title, m.tier) && <p className="small tierwarn inline">{tierMismatch(m.title, m.tier)} The tier decides what they see and where they sit on the chart.</p>}
                          {isStaff(m.role) && m.seniorityTier && m.seniorityTier !== m.tier && (
                            <p className="small reqnote">Says they are <b>{tierName(m.seniorityTier).toLowerCase()}</b></p>
                          )}
                        </td>
                        <td className="acts">
                          {m.role !== "OWNER" && m.userId !== s.user.id && (
                            <form action={removeMember}>
                              <input type="hidden" name="id" value={m.id} />
                              <ConfirmButton label="Remove" confirmLabel="Click again to remove" />
                            </form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <datalist id="teams">{TEAMS.map((t) => <option key={t} value={t} />)}</datalist>
                {invites.length > 0 && (
                  <>
                    <h2 style={{ margin: "24px 0 12px" }}>Pending invites</h2>
                    <table className="stack">
                      <thead><tr><th>Email</th><th>Role</th><th>Expires</th><th /></tr></thead>
                      <tbody>
                        {invites.map((i) => (
                          <tr key={i.id}>
                            <td data-l="Email">{i.email}</td>
                            <td data-l="Role">{ROLE_LABEL[i.role]}{isStaff(i.role) ? ` · Tier ${i.tier}` : ""}{i.team ? ` · ${i.team}` : ""}{isAudience(i.audience) && i.audience !== "OFFICER" ? ` · ${AUDIENCE_LABEL[i.audience]}` : ""}</td>
                            <td data-l="Expires">{formatDate(i.expiresAt)}</td>
                            <td className="acts">
                              <form action={revokeInvite}>
                                <input type="hidden" name="id" value={i.id} />
                                <button type="submit" className="btn ghost sm">Revoke</button>
                              </form>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </div>
              <div className="panel">
                <h2 style={{ marginBottom: 12 }}>Invite someone</h2>
                <ActionForm action={createInvite} submitLabel="Create invite link" className="form one">
                  <Field name="email" label="Work email" type="email" required hint={org.emailDomain ? `Staff need an address ending in ${org.emailDomain.split(", ").map((d) => "@" + d).join(" or ")}.` : "Set your work email domain in Settings to require work addresses."} />
                  <Field name="role" label="Role" type="select" defaultValue="STAFF" options={ROLE_OPTS} />
                  <Field name="audience" label="Asks as" type="select" defaultValue="OFFICER" options={AUD_OPTS} hint="Deans, faculty and coaches get their own track first, a lighter seat and a smaller call allowance." />
                  <Field name="tier" label="Advancement tier (staff)" type="select" defaultValue="3" options={TIER_OPTS} />
                  <label className="field" htmlFor="f_team">
                    <span>Team</span>
                    <input id="f_team" name="team" list="teams" placeholder="For example: Major Gifts" />
                  </label>
                  <p className="muted small">You&rsquo;ll get a link to send them. They set a password, then fill in their profile.</p>
                </ActionForm>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
