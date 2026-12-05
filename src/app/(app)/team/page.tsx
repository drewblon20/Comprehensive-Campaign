import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { ROLE_LABEL } from "@/lib/format";
import { canManageTeam, isStaff, LEVEL_ACCESS, LEVEL_LABEL, LEVELS, TEAMS } from "@/lib/permissions";
import { PLANS } from "@/lib/plans";
import { changeRole, createInvite, removeMember, revokeInvite } from "../../actions";
import { setAccess } from "../../profile-actions";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field } from "@/components/Field";
import { byTeam, PersonCard, toPerson } from "@/components/PersonCard";

export const metadata = { title: "Team" };

const ROLE_OPTS: [string, string][] = [
  ["STAFF", "Staff (uses a seat)"],
  ["ADMIN", "Admin (uses a seat)"],
  ["BOARD", "Board member (free)"],
  ["VOLUNTEER", "Volunteer (free)"],
];
const LEVEL_OPTS = LEVELS.map((l): [string, string] => [l, LEVEL_LABEL[l]]);

export default async function Team() {
  const s = await requireSession();
  const admin = canManageTeam(s.role);
  const [members, invites, org] = await Promise.all([
    db.membership.findMany({ where: { orgId: s.org.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    admin ? db.invite.findMany({ where: { orgId: s.org.id, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
    db.organization.findUniqueOrThrow({ where: { id: s.org.id }, select: { rosterPublic: true, emailDomain: true, slug: true } }),
  ]);
  const plan = PLANS[s.org.plan];
  const staffSeats = members.filter((m) => isStaff(m.role)).length + invites.filter((i) => isStaff(i.role)).length;
  const groups = byTeam(members.map(toPerson));
  const requests = members.filter((m) => isStaff(m.role) && m.seniority && m.seniority !== m.level);

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Team</h1>
            <p className="muted">
              Everyone on {s.org.name}, by team. {org.rosterPublic ? <>Your roster is <b>public</b>: other organizations can see it in the <Link href="/directory">directory</Link>.</> : <>Your roster is private to your team.</>}
            </p>
          </div>
          <Link href="/directory" className="btn ghost">Nonprofit directory</Link>
        </div>

        {groups.map(([team, people]) => (
          <section key={team} aria-label={team}>
            <h2 className="teamh">{team} <span className="muted">· {people.length}</span></h2>
            <div className="people">{people.map((p) => <PersonCard key={p.userId} p={p} />)}</div>
          </section>
        ))}

        {admin && (
          <>
            <div className="vh" style={{ marginTop: 40 }}>
              <div>
                <h2>Manage access</h2>
                <p className="muted">Role decides what someone can manage. Access level decides how much campaign information they see. People choose their seniority on their profile; you approve their access.</p>
              </div>
            </div>
            <div className="kpis">
              <div><b>{staffSeats}{plan.extraSeat === null ? ` of ${plan.included}` : ""}</b><span>staff seats in use{plan.extraSeat !== null ? ` (${plan.included} included)` : ""}</span></div>
              <div><b>{members.filter((m) => !isStaff(m.role)).length}</b><span>board and volunteers, free</span></div>
              <div><b>{requests.length}</b><span>{requests.length === 1 ? "access request" : "access requests"}</span></div>
            </div>
            <details className="panel levels">
              <summary>What each access level sees</summary>
              <ul>{LEVELS.map((l) => <li key={l}><b>{LEVEL_LABEL[l]}:</b> {LEVEL_ACCESS[l]}.</li>)}<li><b>Board members and volunteers:</b> only the prospects assigned to them, and no gifts.</li></ul>
            </details>
            <div className="grid2">
              <div className="panel scroll">
                <h2 style={{ marginBottom: 12 }}>Members</h2>
                <table className="stack">
                  <thead><tr><th>Name</th><th>Role</th><th>Access and team</th><th /></tr></thead>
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
                        <td data-l="Access and team">
                          {isStaff(m.role) ? (
                            <ActionForm action={setAccess} submitLabel="Save" className="tools">
                              <input type="hidden" name="id" value={m.id} />
                              <select name="level" defaultValue={m.level} aria-label={`Access for ${m.user.name}`} style={{ width: "auto" }} disabled={m.role === "OWNER"}>
                                {LEVEL_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                              </select>
                              {m.role === "OWNER" && <input type="hidden" name="level" value="EXECUTIVE" />}
                              <input name="team" defaultValue={m.team} list="teams" aria-label={`Team for ${m.user.name}`} placeholder="Team" style={{ width: "11em" }} />
                            </ActionForm>
                          ) : (
                            <span className="muted">{m.team || "No team"}</span>
                          )}
                          {isStaff(m.role) && m.seniority && m.seniority !== m.level && (
                            <p className="small reqnote">Says they are <b>{LEVEL_LABEL[m.seniority].toLowerCase()}</b></p>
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
                            <td data-l="Role">{ROLE_LABEL[i.role]}{isStaff(i.role) ? ` · ${LEVEL_LABEL[i.level]}` : ""}{i.team ? ` · ${i.team}` : ""}</td>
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
                  <Field name="level" label="Access level (staff)" type="select" defaultValue="OFFICER" options={LEVEL_OPTS} />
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
