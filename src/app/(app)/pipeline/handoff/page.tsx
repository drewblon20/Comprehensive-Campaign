import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam, isStaff } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { reassignPortfolio } from "@/app/handoff-actions";

export const metadata = { title: "Hand off donors" };

export default async function Handoff() {
  const s = await requireFeature("PIPELINE");
  if (!canManageTeam(s.role)) redirect("/pipeline");
  const [members, owned] = await Promise.all([
    db.membership.findMany({ where: { orgId: s.org.id }, select: { userId: true, role: true, user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }),
    db.prospect.groupBy({ by: ["ownerId"], where: { campaign: { orgId: s.org.id } }, _count: { _all: true } }),
  ]);
  const count = new Map(owned.map((o) => [o.ownerId ?? "none", o._count._all]));
  const current = new Set(members.map((m) => m.userId));
  // People who still own donors here but are no longer on the team.
  const formerIds = owned.map((o) => o.ownerId).filter((x): x is string => !!x && !current.has(x));
  const former = formerIds.length ? await db.user.findMany({ where: { id: { in: formerIds } }, select: { id: true, name: true } }) : [];
  const staff = members.filter((m) => isStaff(m.role));
  const fromOpts = [
    ...members.filter((m) => count.get(m.userId)).map((m) => ({ id: m.userId, label: `${m.user.name} (${count.get(m.userId)})` })),
    ...former.map((u) => ({ id: u.id, label: `${u.name}, no longer on the team (${count.get(u.id)})` })),
    ...(count.get("none") ? [{ id: "none", label: `Unassigned donors (${count.get("none")})` }] : []),
  ];

  return (
    <main className="band">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <p className="small"><Link href="/pipeline">Donors</Link> / Hand off donors</p>
        <h1>Hand off donors</h1>
        <p className="muted">When an officer leaves or changes roles, move their donors to the person taking over. Nothing is lost: every contact report, strategy note and gift stays on each donor, with the name of the officer who wrote it, going back through every officer who has worked with them.</p>
        <section className="panel" aria-labelledby="mv" style={{ marginTop: 16 }}>
          <h2 id="mv">Move a portfolio</h2>
          {fromOpts.length === 0 ? <p className="muted">No one has donors assigned yet.</p> : (
            <ActionForm action={reassignPortfolio} submitLabel="Move the donors" className="form">
              <div className="field"><label htmlFor="from">From</label><select id="from" name="from" required defaultValue="">{[<option key="" value="" disabled>Choose…</option>, ...fromOpts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)]}</select></div>
              <div className="field"><label htmlFor="to">To</label><select id="to" name="to" required defaultValue="">{[<option key="" value="" disabled>Choose…</option>, ...staff.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)]}</select></div>
            </ActionForm>
          )}
        </section>
        <section className="panel" aria-labelledby="nx" style={{ marginTop: 16 }}>
          <h2 id="nx">Then, for the new officer</h2>
          <ol className="small">
            <li>Open each donor and choose <b>Write the brief</b>: a summary from every earlier officer&apos;s history, open promises, where things stand and what to say on the first call.</li>
            <li>Book a strategist session and choose <b>Get up to speed on my donors</b>. The strategist walks through the portfolio, starting with the donors who matter most.</li>
            <li>For any one donor, choose <b>Talk them through with the strategist</b> on the donor&apos;s page.</li>
          </ol>
          <p className="small muted">Strategist sessions stay private to each person. Only the donor strategy an officer chooses to save goes on the donor&apos;s record.</p>
        </section>
      </div>
    </main>
  );
}
