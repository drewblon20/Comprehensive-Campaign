import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { orgFeatures } from "@/lib/features";
import { isStaff } from "@/lib/permissions";
import { duration } from "@/lib/usage";
import { secondsByOrg } from "@/lib/usage-data";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Organizations · CC Admin" };

export default async function AdminOrgs({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireSuperAdmin();
  const { q = "" } = await searchParams;
  const [orgs, week, month] = await Promise.all([
    db.organization.findMany({
      where: q ? { name: { contains: q, mode: "insensitive" } } : {},
      orderBy: { createdAt: "desc" },
      include: { memberships: { select: { role: true, user: { select: { lastSeenAt: true } } } }, cohorts: { select: { cohort: { select: { name: true } } } } },
    }),
    secondsByOrg(7),
    secondsByOrg(30),
  ]);
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div><h1>Organizations</h1><p className="muted">{orgs.length} {orgs.length === 1 ? "organization" : "organizations"}. Open one to switch features on or off, change its plan, add it to groups and see each person&rsquo;s time.</p></div>
          <form className="tools" role="search"><input name="q" defaultValue={q} placeholder="Search organizations" aria-label="Search organizations" /><button className="btn ghost">Search</button></form>
        </div>
        <div className="panel scroll">
          <table className="stack">
            <thead><tr><th>Organization</th><th>Plan</th><th className="num">People</th><th className="num">Staff</th><th className="num">Features</th><th className="num">Time, 7 days</th><th className="num">Time, 30 days</th><th>Last active</th></tr></thead>
            <tbody>
              {orgs.map((o) => {
                const last = o.memberships.map((m) => m.user.lastSeenAt?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
                return (
                  <tr key={o.id}>
                    <td data-l="Organization">
                      <b><Link href={`/admin/orgs/${o.id}`}>{o.name}</Link></b>
                      {o.isPlatform && <> <span className="pill ok">CC</span></>}
                      {o.suspendedAt && <> <span className="pill warn">Suspended</span></>}
                      {o.podcastRequestedAt && <> <span className="pill">Podcast request</span></>}
                      {o.cohorts.length > 0 && <div className="small muted">{o.cohorts.map((c) => c.cohort.name).join(", ")}</div>}
                    </td>
                    <td data-l="Plan">{o.plan[0] + o.plan.slice(1).toLowerCase()}</td>
                    <td data-l="People" className="num">{o.memberships.length}</td>
                    <td data-l="Staff" className="num">{o.memberships.filter((m) => isStaff(m.role)).length}</td>
                    <td data-l="Features" className="num">{orgFeatures(o).length}</td>
                    <td data-l="Time, 7 days" className="num">{duration(week.get(o.id) ?? 0)}</td>
                    <td data-l="Time, 30 days" className="num">{duration(month.get(o.id) ?? 0)}</td>
                    <td data-l="Last active">{last ? <LocalTime iso={new Date(last).toISOString()} /> : <span className="muted">Never</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
