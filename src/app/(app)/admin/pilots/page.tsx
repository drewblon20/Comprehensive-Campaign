import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { todayUTC } from "@/lib/dates";
import { setPilotStatus } from "../../../readiness-actions";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Pilots and traction" };

const STATUS: [string, string][] = [["NEW", "New"], ["CONTACTED", "Contacted"], ["PILOT", "In pilot"], ["CUSTOMER", "Paying customer"], ["CLOSED", "Closed"]];

export default async function Pilots() {
  await requireSuperAdmin();
  const today = todayUTC();
  const d30 = new Date(today.getTime() - 29 * 86_400_000);
  const d7 = new Date(today.getTime() - 6 * 86_400_000);
  const [requests, orgs, lessons, sims, active] = await Promise.all([
    db.pilotRequest.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
    db.organization.findMany({ where: { isPlatform: false }, select: { id: true, name: true, plan: true, _count: { select: { memberships: true } } } }),
    db.lessonCompletion.findMany({ where: { createdAt: { gte: d30 } }, select: { user: { select: { memberships: { select: { orgId: true } } } } } }),
    db.simSession.groupBy({ by: ["orgId"], where: { createdAt: { gte: d30 } }, _count: { _all: true }, _avg: { score: true } }),
    db.membership.groupBy({ by: ["orgId"], where: { user: { lastSeenAt: { gte: d7 } } }, _count: { _all: true } }),
  ]);
  const lessonsBy = new Map<string, number>();
  for (const l of lessons) for (const m of l.user.memberships) lessonsBy.set(m.orgId, (lessonsBy.get(m.orgId) ?? 0) + 1);
  const simBy = new Map(sims.map((x) => [x.orgId, x]));
  const activeBy = new Map(active.map((x) => [x.orgId, x._count._all]));
  const rows = orgs
    .map((o) => ({ o, people: o._count.memberships, wau: activeBy.get(o.id) ?? 0, lessons: lessonsBy.get(o.id) ?? 0, sims: simBy.get(o.id)?._count._all ?? 0, avg: simBy.get(o.id)?._avg.score ?? null }))
    .sort((a, b) => b.wau - a.wau || b.lessons - a.lessons);
  const totalPeople = rows.reduce((n, r) => n + r.people, 0);
  const totalWau = rows.reduce((n, r) => n + r.wau, 0);
  const count = (st: string) => requests.filter((r) => r.status === st).length;
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh"><div><h1>Pilots and traction</h1><p className="muted">Pilot requests from the home page, and the usage numbers investors and buyers ask for.</p></div></div>
        <div className="kpis">
          <div><span>New pilot requests</span><b>{count("NEW")}</b><span>{requests.length} in all</span></div>
          <div><span>In pilot</span><b>{count("PILOT")}</b><span>{count("CUSTOMER")} paying customers</span></div>
          <div><span>Weekly active people</span><b>{totalWau}</b><span>{totalPeople ? Math.round((totalWau / totalPeople) * 100) : 0}% of {totalPeople} people</span></div>
          <div><span>Lessons finished, 30 days</span><b>{rows.reduce((n, r) => n + r.lessons, 0)}</b><span>{rows.reduce((n, r) => n + r.sims, 0)} practice meetings</span></div>
        </div>
        <section className="panel" aria-labelledby="req" style={{ marginBottom: 20 }}>
          <h2 id="req" className="sech">Pilot requests</h2>
          {requests.length ? (
            <div className="tablewrap"><table>
              <thead><tr><th>Received</th><th>Person</th><th>Organization</th><th>Team</th><th>Note</th><th>Status</th></tr></thead>
              <tbody>{requests.map((r) => (
                <tr key={r.id}>
                  <td data-l="Received" className="small"><LocalTime iso={r.createdAt.toISOString()} /></td>
                  <td data-l="Person"><b>{r.name}</b><div className="small muted">{r.title}{r.title && " · "}<a href={`mailto:${r.email}`}>{r.email}</a></div></td>
                  <td data-l="Organization">{r.organization}<div className="small muted">{r.sector}</div></td>
                  <td data-l="Team" className="small">{r.teamSize || "–"}</td>
                  <td data-l="Note" className="small">{r.message || "–"}</td>
                  <td data-l="Status">
                    <form action={setPilotStatus} className="inline">
                      <input type="hidden" name="id" value={r.id} />
                      <select name="status" defaultValue={r.status} aria-label={`Status for ${r.organization}`}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                      <button className="btn ghost sm">Save</button>
                    </form>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="muted">No requests yet. They arrive from the &ldquo;Become a founding partner&rdquo; form on the home page.</p>}
        </section>
        <section className="panel" aria-labelledby="use">
          <h2 id="use" className="sech">Usage by organization</h2>
          <div className="tablewrap"><table>
            <thead><tr><th>Organization</th><th>Plan</th><th className="num">People</th><th className="num">Active, 7 days</th><th className="num">Lessons, 30 days</th><th className="num">Practice meetings, 30 days</th><th className="num">Avg practice score</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.o.id}>
                <td data-l="Organization"><Link href={`/admin/orgs/${r.o.id}`}>{r.o.name}</Link></td>
                <td data-l="Plan">{r.o.plan}</td>
                <td data-l="People" className="num">{r.people}</td>
                <td data-l="Active, 7 days" className="num">{r.wau}</td>
                <td data-l="Lessons, 30 days" className="num">{r.lessons}</td>
                <td data-l="Practice meetings" className="num">{r.sims}</td>
                <td data-l="Avg practice score" className="num">{r.avg === null ? "–" : Math.round(r.avg)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      </div>
    </main>
  );
}
