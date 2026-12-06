import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { todayUTC } from "@/lib/dates";
import { duration } from "@/lib/usage";
import { secondsByDay, secondsByOrg, secondsBySection } from "@/lib/usage-data";
import { decidePodcast, setPaused } from "../../admin-actions";
import { ActionForm } from "@/components/ActionForm";
import { FEATURES } from "@/lib/features";
import { pausedFeatures } from "@/lib/settings";
import { DayBars, SectionBars } from "@/components/UsageCharts";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "CC Admin" };

export default async function AdminHome() {
  await requireSuperAdmin();
  const today = todayUTC();
  const week = new Date(today.getTime() - 6 * 86_400_000);
  const [orgs, users, activeToday, activeWeek, days, sections, byOrg, requests, newest] = await Promise.all([
    db.organization.count({ where: { isPlatform: false } }),
    db.user.count(),
    db.user.count({ where: { lastSeenAt: { gte: today } } }),
    db.user.count({ where: { lastSeenAt: { gte: week } } }),
    secondsByDay({}, 30),
    secondsBySection({}, 30),
    secondsByOrg(30),
    db.organization.findMany({ where: { podcastRequestedAt: { not: null } }, select: { id: true, name: true, podcastRequestedAt: true, podcastRequestNote: true } }),
    db.organization.findMany({ where: { isPlatform: false }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, name: true, createdAt: true, _count: { select: { memberships: true } } } }),
  ]);
  const fortnight = new Date(today.getTime() - 13 * 86_400_000);
  const health = (await db.organization.findMany({
    where: { isPlatform: false },
    select: { id: true, name: true, createdAt: true, memberships: { select: { user: { select: { lastSeenAt: true } } } }, policyAccepts: { where: { doc: "DPA" }, select: { id: true }, take: 1 }, campaign: { select: { _count: { select: { prospects: true } } } } },
  })).map((o) => {
    const seen = o.memberships.map((m) => m.user.lastSeenAt?.getTime() ?? 0);
    const active = seen.filter((t) => t >= fortnight.getTime()).length;
    const last = Math.max(0, ...seen);
    const prospects = o.campaign?._count.prospects ?? 0;
    const people = o.memberships.length;
    const reasons = [
      !last || last < fortnight.getTime() ? "no one active in 14 days" : people >= 3 && active / people < 0.3 ? "under 30% of people active" : "",
      prospects === 0 ? "no prospects yet" : "",
      o.policyAccepts.length === 0 ? "DPA not accepted" : "",
    ].filter(Boolean);
    return { id: o.id, name: o.name, people, active, last, prospects, reasons };
  }).sort((a, b) => b.reasons.length - a.reasons.length || a.active - b.active);
  const atRisk = health.filter((h) => h.reasons.length);
  const paused = await pausedFeatures();
  const jobsKept = paused.includes("JOBS") ? await db.job.count() : null;
  const topOrgIds = [...byOrg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const topOrgs = await db.organization.findMany({ where: { id: { in: topOrgIds.map(([id]) => id) } }, select: { id: true, name: true } });
  const name = new Map(topOrgs.map((o) => [o.id, o.name]));
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh"><div><h1>Platform overview</h1><p className="muted">Every organization, person and minute spent on The Comprehensive Campaign.</p></div></div>
        <div className="kpis">
          <div><b>{orgs}</b><span>organizations</span></div>
          <div><b>{users}</b><span>people</span></div>
          <div><b>{activeToday}</b><span>active today</span></div>
          <div><b>{activeWeek}</b><span>active in the last 7 days</span></div>
        </div>
        <section className="panel" style={{ marginBottom: 20 }} aria-labelledby="health">
          <h2 id="health" className="sech">Organization health</h2>
          <p className="small muted">{health.length - atRisk.length} of {health.length} organizations look healthy. An organization needs attention when no one has signed in for 14 days, fewer than 30% of its people are active, it has no prospects, or its owner has not accepted the Data Processing Agreement.</p>
          <table>
            <thead><tr><th>Organization</th><th className="num">People</th><th className="num">Active (14 days)</th><th className="num">Prospects</th><th>Last seen</th><th>Status</th></tr></thead>
            <tbody>{health.slice(0, 12).map((h) => (
              <tr key={h.id}>
                <td><Link href={`/admin/orgs/${h.id}`}>{h.name}</Link></td>
                <td className="num">{h.people}</td>
                <td className="num">{h.active}</td>
                <td className="num">{h.prospects}</td>
                <td className="small">{h.last ? <LocalTime iso={new Date(h.last).toISOString()} withTime={false} /> : "Never"}</td>
                <td>{h.reasons.length ? <span className="tag hot">Needs attention: {h.reasons.join(", ")}</span> : <span className="tag">Healthy</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
        {requests.length > 0 && (
          <section className="panel" style={{ marginBottom: 20 }} aria-labelledby="req">
            <h2 id="req" className="sech">Podcast requests</h2>
            {requests.map((r) => (
              <div key={r.id} className="reqrow">
                <div><b><Link href={`/admin/orgs/${r.id}`}>{r.name}</Link></b> wants their own podcast · <LocalTime iso={r.podcastRequestedAt!.toISOString()} withTime={false} />{r.podcastRequestNote && <p className="muted">&ldquo;{r.podcastRequestNote}&rdquo;</p>}</div>
                <div className="tools">
                  <form action={decidePodcast}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="approve" value="1" /><button className="btn sm">Approve</button></form>
                  <form action={decidePodcast}><input type="hidden" name="id" value={r.id} /><button className="btn ghost sm">Decline</button></form>
                </div>
              </div>
            ))}
          </section>
        )}
        <div className="grid2">
          <section className="panel" aria-labelledby="time">
            <h2 id="time" className="sech">Time spent, last 30 days</h2>
            <DayBars data={days} label="All organizations" />
            <h3 style={{ margin: "20px 0 4px" }}>By section</h3>
            <SectionBars data={sections} />
          </section>
          <div className="side">
            <section className="panel" aria-labelledby="paused">
              <h2 id="paused" className="sech">Paused for everyone</h2>
              <p className="small muted">A paused section disappears from every organization&rsquo;s menu and the home page. Its data is kept, and nothing is refreshed or deleted, so turning it back on restores it as it was.{jobsKept !== null && ` Jobs: ${jobsKept.toLocaleString("en-US")} openings saved.`}</p>
              <ActionForm action={setPaused} submitLabel="Save">
                <fieldset className="field wide">
                  <legend>Sections</legend>
                  {FEATURES.filter((f) => ["JOBS", "COMMUNITY", "LIVE", "PODCAST", "SIMULATOR_VIDEO", "TRAINING"].includes(f.key)).map((f) => (
                    <label key={f.key} className="check"><input type="checkbox" name={`p_${f.key}`} defaultChecked={paused.includes(f.key)} /> <span>{f.label}</span></label>
                  ))}
                </fieldset>
              </ActionForm>
            </section>
            <section className="panel" aria-labelledby="top">
              <h2 id="top" className="sech">Most active organizations</h2>
              {topOrgIds.length ? (
                <table><tbody>{topOrgIds.map(([id, sec]) => <tr key={id}><td><Link href={`/admin/orgs/${id}`}>{name.get(id) ?? "Unknown"}</Link></td><td className="num">{duration(sec)}</td></tr>)}</tbody></table>
              ) : <p className="muted">No activity yet.</p>}
            </section>
            <section className="panel" aria-labelledby="new">
              <h2 id="new" className="sech">Newest organizations</h2>
              <table><tbody>{newest.map((o) => <tr key={o.id}><td><Link href={`/admin/orgs/${o.id}`}>{o.name}</Link></td><td className="small muted num">{o._count.memberships} people · <LocalTime iso={o.createdAt.toISOString()} withTime={false} /></td></tr>)}</tbody></table>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
