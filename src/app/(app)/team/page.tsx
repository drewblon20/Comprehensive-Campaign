import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { moneyFull, ROLE_LABEL } from "@/lib/format";
import { canManageTeam, isStaff } from "@/lib/permissions";
import { PLANS, monthlyPrice } from "@/lib/plans";
import { changeRole, createInvite, removeMember, revokeInvite } from "../../actions";
import { ActionForm } from "@/components/ActionForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Field } from "@/components/Field";

export const metadata = { title: "Team" };

const ROLE_OPTS: [string, string][] = [
  ["STAFF", "Staff (uses a seat)"],
  ["ADMIN", "Admin (uses a seat)"],
  ["BOARD", "Board member (free)"],
  ["VOLUNTEER", "Volunteer (free)"],
];

export default async function Team() {
  const s = await requireSession(canManageTeam);
  const [members, invites] = await Promise.all([
    db.membership.findMany({ where: { orgId: s.org.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    db.invite.findMany({ where: { orgId: s.org.id, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
  ]);
  const plan = PLANS[s.org.plan];
  const staffSeats = members.filter((m) => isStaff(m.role)).length + invites.filter((i) => isStaff(i.role)).length;

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Team</h1>
            <p className="muted">Staff see and edit everything. Board members and volunteers are free and see only the prospects assigned to them.</p>
          </div>
        </div>
        <div className="kpis">
          <div><b>{staffSeats}{plan.extraSeat === null ? ` of ${plan.included}` : ""}</b><span>staff seats in use{plan.extraSeat !== null ? ` (${plan.included} included)` : ""}</span></div>
          <div><b>{members.filter((m) => !isStaff(m.role)).length}</b><span>board and volunteers, free</span></div>
          <div><b>{moneyFull(monthlyPrice(s.org.plan, staffSeats))}</b><span>per month on {plan.name}</span></div>
        </div>
        <div className="grid2">
          <div className="panel scroll">
            <h2 style={{ marginBottom: 12 }}>Members</h2>
            <table className="stack">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th /></tr></thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td data-l="Name"><b>{m.user.name}</b></td>
                    <td data-l="Email">{m.user.email}</td>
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
            {invites.length > 0 && (
              <>
                <h2 style={{ margin: "24px 0 12px" }}>Pending invites</h2>
                <table className="stack">
                  <thead><tr><th>Email</th><th>Role</th><th>Expires</th><th /></tr></thead>
                  <tbody>
                    {invites.map((i) => (
                      <tr key={i.id}>
                        <td data-l="Email">{i.email}</td>
                        <td data-l="Role">{ROLE_LABEL[i.role]}</td>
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
              <Field name="email" label="Email" type="email" required />
              <Field name="role" label="Role" type="select" defaultValue="BOARD" options={ROLE_OPTS} />
              <p className="muted small">You'll get a link to send them. Email delivery comes in a later update.</p>
            </ActionForm>
          </div>
        </div>
      </div>
    </main>
  );
}
