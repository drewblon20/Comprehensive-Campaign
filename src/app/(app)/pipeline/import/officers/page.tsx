import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { SF_PROVIDER, sfUsers } from "@/lib/sfsync";
import { suggest } from "@/lib/officer-match";
import { ActionForm } from "@/components/ActionForm";
import { saveOfficerLinks } from "@/app/crm-actions";

export const metadata = { title: "Match Salesforce users" };
const WHY = { email: "same email", name: "same name", close: "similar name" } as const;

export default async function Officers() {
  const s = await requireFeature("PIPELINE", canManageTeam);
  const conn = await db.crmConnection.findUnique({ where: { orgId: s.org.id }, select: { provider: true, assignOwners: true } });
  if (!conn || conn.provider !== SF_PROVIDER) redirect("/pipeline/import");
  const users = await sfUsers(s.org.id).catch(() => null);
  const members = await db.membership.findMany({ where: { orgId: s.org.id, role: { in: ["OWNER", "ADMIN", "STAFF"] } }, select: { userId: true, title: true, user: { select: { name: true, email: true } } }, orderBy: { user: { name: "asc" } } });
  const links = new Map((await db.crmUserLink.findMany({ where: { orgId: s.org.id, provider: SF_PROVIDER } })).map((l) => [l.crmUserId, l]));
  const owned = new Map((await db.prospect.groupBy({ by: ["crmOwnerId"], where: { campaign: { orgId: s.org.id }, crmOwnerId: { not: null } }, _count: true })).map((g) => [g.crmOwnerId!, g._count]));
  const people = members.map((m) => ({ userId: m.userId, name: m.user.name, email: m.user.email }));
  const guess = users ? suggest(users, people) : new Map();
  const list = (users ?? []).sort((a, b) => (owned.get(b.id) ?? 0) - (owned.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const unsaved = list.filter((u) => !links.has(u.id) && guess.has(u.id)).length;

  return (
    <main className="band">
      <div className="wrap stackgap">
        <p className="small"><Link href="/pipeline/import">← Import and CRM connection</Link></p>
        <div>
          <h1>Match Salesforce users to people here</h1>
          <p className="muted">Say who each Salesforce user is in CC. Their contact reports and asks then count for that person, even when the names are spelled differently, and their donors can come in already assigned. Leave anyone who isn&rsquo;t on the team here, such as gift processors or the integration user, as <i>Not in CC</i>.</p>
        </div>
        {!users ? <p className="msg warn">Salesforce didn&rsquo;t answer. Try again in a minute.</p> : (
          <section className="panel">
            {unsaved > 0 && <p className="msg">{unsaved} {unsaved === 1 ? "match is" : "matches are"} suggested below from the same email or name. Check them, then save: nothing changes until you do.</p>}
            <ActionForm action={saveOfficerLinks} submitLabel="Save the matches" className="form">
              <div className="stackgap">
              <table className="stack">
                <thead><tr><th>Salesforce user</th><th className="n">Donors here they own</th><th>Who they are in CC</th></tr></thead>
                <tbody>{list.map((u) => {
                  const l = links.get(u.id); const g = guess.get(u.id);
                  const value = l ? l.userId ?? "" : g?.userId ?? "";
                  return (
                    <tr key={u.id}>
                      <td data-l="Salesforce user"><b>{u.name}</b>{!u.active && <span className="tag">No longer active</span>}{u.title && <><br /><span className="small muted">{u.title}</span></>}</td>
                      <td data-l="Donors here they own" className="n">{owned.get(u.id) ?? 0}</td>
                      <td data-l="Who they are in CC">
                        <select name={`u_${u.id}`} defaultValue={value} aria-label={`Who ${u.name} is in CC`}>
                          <option value="">Not in CC</option>
                          {members.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}{m.title ? `, ${m.title}` : ""}</option>)}
                        </select>
                        {!l && g && <span className="small muted"> Suggested: {WHY[g.why as keyof typeof WHY]}</span>}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
              <label className="check"><input type="checkbox" name="assignOwners" defaultChecked={conn.assignOwners} /> Give donors who have no owner here the person matched to their Salesforce owner, now and at each sync</label>
              <p className="small muted">Owners set in CC are never changed. Someone missing from the list? Invite them on the Team page first.</p>
              </div>
            </ActionForm>
          </section>
        )}
      </div>
    </main>
  );
}
