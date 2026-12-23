import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam } from "@/lib/permissions";
import { AUDIT_LABEL } from "@/lib/audit";
import { LocalTime } from "@/components/LocalTime";

export const metadata = { title: "Your data" };

export default async function YourData({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requireSession(canManageTeam);
  const { q = "" } = await searchParams;
  const needle = q.trim().slice(0, 60);
  const events = await db.auditEvent.findMany({
    where: { orgId: s.org.id, ...(needle ? { OR: [{ detail: { contains: needle, mode: "insensitive" } }, { user: { name: { contains: needle, mode: "insensitive" } } }] } : {}) },
    orderBy: { createdAt: "desc" },
    take: 300,
    include: { user: { select: { name: true } } },
  });
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/settings">Settings</Link> /</p>
        <div className="vh">
          <div>
            <h1>Your data</h1>
            <p className="muted">Your organization owns its information. Download it any time, and see who signed in, looked at or changed donor records, and changed people&apos;s access.</p>
          </div>
        </div>
        <div className="grid2">
          <section className="panel" aria-labelledby="exp">
            <h2 id="exp" className="sech">Download</h2>
            <p className="small muted">Spreadsheets (CSV) that open in Excel or Google Sheets and import into most CRMs. Each download is logged.</p>
            <div className="tools">
              <a className="btn sm" href="/api/export?type=prospects">Prospects</a>
              <a className="btn sm" href="/api/export?type=gifts">Gifts</a>
            </div>
            {(s.role === "OWNER" || s.role === "ADMIN") && <p className="small" style={{ marginTop: 10 }}><a href="/api/export/all">Download everything (JSON)</a>: every record your organization has stored, for a records request, a security review or leaving the service.</p>}
          </section>
          <section className="panel" aria-labelledby="pol">
            <h2 id="pol" className="sech">How we handle it</h2>
            <p className="small">Read the <Link href="/security">Security page</Link> and <Link href="/privacy">Privacy Policy</Link>, or share them with your IT and compliance teams.</p>
          </section>
        </div>
        <section className="panel" aria-labelledby="log" style={{ marginTop: 20 }}>
          <div className="ph">
            <h2 id="log" className="sech" style={{ margin: 0 }}>Access log</h2>
            <form className="tools"><input name="q" defaultValue={needle} placeholder="Person or prospect" aria-label="Search the log" /><button className="btn ghost sm">Search</button><a className="btn ghost sm" href="/api/export?type=log">Download log (CSV)</a></form>
          </div>
          {events.length ? (
            <div className="tablewrap">
              <table>
                <thead><tr><th>When</th><th>Who</th><th>What</th><th>Record</th></tr></thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.id}>
                      <td data-l="When" className="small"><LocalTime iso={e.createdAt.toISOString()} /></td>
                      <td data-l="Who">{e.user?.name ?? "Removed user"}</td>
                      <td data-l="What">{AUDIT_LABEL[e.action] ?? e.action}</td>
                      <td data-l="Record">{e.target && e.action.startsWith("research") ? <Link href={`/pipeline/${e.target}/research`}>{e.detail.split(":")[0] || "Prospect"}</Link> : e.detail || "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="muted">Nothing logged yet{needle ? " for that search" : ""}.</p>}
          <p className="small muted" style={{ marginTop: 10 }}>Shows the latest 300 entries; the download has the last 12 months. Repeat views of the same record by the same person within an hour are logged once.</p>
        </section>
      </div>
    </main>
  );
}
