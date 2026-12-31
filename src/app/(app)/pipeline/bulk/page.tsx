import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam, isStaff } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { STAGE_LABEL } from "@/lib/format";
import { applyBulk } from "@/app/bulk-actions";

export const metadata = { title: "Check the change" };

export default async function Bulk({ searchParams }: { searchParams: Promise<{ ids?: string | string[]; act?: string; to?: string; on?: string }> }) {
  const s = await requireFeature("PIPELINE");
  if (!canManageTeam(s.role)) redirect("/pipeline");
  const sp = await searchParams;
  const ids = (Array.isArray(sp.ids) ? sp.ids : sp.ids ? [sp.ids] : []).slice(0, 500);
  const act = sp.act === "followup" ? "followup" : "reassign";
  const donors = ids.length ? await db.prospect.findMany({ where: { id: { in: ids }, campaign: { orgId: s.org.id } }, select: { id: true, name: true, stage: true, ownerId: true, followUpOn: true, owner: { select: { name: true } } }, orderBy: { name: "asc" } }) : [];
  const dest = act === "reassign" && sp.to ? await db.membership.findFirst({ where: { orgId: s.org.id, userId: sp.to }, select: { role: true, user: { select: { name: true } } } }) : null;
  const on = act === "followup" && sp.on && /^\d{4}-\d{2}-\d{2}$/.test(sp.on) ? new Date(sp.on + "T00:00:00Z") : null;
  const problem = !donors.length ? "No donors were selected. Go back, tick the donors to change, then choose Preview."
    : act === "reassign" && (!dest || !isStaff(dest.role)) ? "Choose the officer to move them to."
    : act === "followup" && (!on || on < todayUTC()) ? "Choose a follow-up date today or later." : "";
  const moving = act === "reassign" ? donors.filter((d) => d.ownerId !== sp.to) : donors;
  return (
    <main className="band">
      <div className="wrap" style={{ maxWidth: 820 }}>
        <p className="small"><Link href="/pipeline">Donors</Link> / Check the change</p>
        <h1>Check the change before it&rsquo;s made</h1>
        {problem ? <p className="msg err">{problem} <Link href="/pipeline">Back to the pipeline</Link></p> : (
          <section className="panel stackgap">
            <p>{act === "reassign" ? <>Move <b>{moving.length} {moving.length === 1 ? "donor" : "donors"}</b> to <b>{dest!.user.name}</b>. Each keeps its full history, gets a handoff note on its timeline, and its open stewardship steps go to {dest!.user.name.split(" ")[0]}.</> : <>Set a follow-up on <b>{formatDate(on!)}</b> for <b>{donors.length} {donors.length === 1 ? "donor" : "donors"}</b>, replacing any date they have now.</>}</p>
            <table className="stack">
              <thead><tr><th>Donor</th><th>Stage</th><th>{act === "reassign" ? "Officer now" : "Follow-up now"}</th></tr></thead>
              <tbody>{(act === "reassign" ? moving : donors).map((d) => <tr key={d.id}><td data-l="Donor">{d.name}</td><td data-l="Stage">{STAGE_LABEL[d.stage]}</td><td data-l={act === "reassign" ? "Officer now" : "Follow-up now"}>{act === "reassign" ? d.owner?.name ?? "Unassigned" : d.followUpOn ? formatDate(d.followUpOn) : "Not set"}</td></tr>)}</tbody>
            </table>
            {act === "reassign" && moving.length < donors.length && <p className="small muted">{donors.length - moving.length} already belong to {dest!.user.name} and stay as they are.</p>}
            <form action={applyBulk} className="tools">
              {(act === "reassign" ? moving : donors).map((d) => <input key={d.id} type="hidden" name="ids" value={d.id} />)}
              <input type="hidden" name="act" value={act} />
              {sp.to && <input type="hidden" name="to" value={sp.to} />}
              {sp.on && <input type="hidden" name="on" value={sp.on} />}
              <button className="btn" disabled={!moving.length}>Make the change</button>
              <Link href="/pipeline" className="btn ghost">Cancel</Link>
            </form>
            <p className="small muted">The change is recorded in the activity log with your name.</p>
          </section>
        )}
      </div>
    </main>
  );
}
