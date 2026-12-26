import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { average, byMonth, HISTORY_TYPES, historyItem, MODES, type HistoryType } from "@/lib/practice-history";

export const metadata = { title: "Practice history" };

const PER_PAGE = 50;

// Everything one person has practised, newest first. Only they see it: leaders see scores and
// skill areas on the team pages, never these conversations.
export default async function PracticeHistory({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const sp = await searchParams;
  const type = (HISTORY_TYPES.find((t) => t[0] === sp.type)?.[0] ?? "all") as HistoryType;
  const page = Math.max(1, Math.min(200, Number.parseInt(sp.page ?? "1", 10) || 1));
  const mine = { orgId: s.org.id, OR: [{ userId: s.user.id }, { partnerId: s.user.id, mode: "meeting" }] };
  // Meetings show while in progress; calls and strategist sessions once they've ended (as on their own pages).
  const where = { ...mine, mode: { in: MODES[type] }, NOT: { mode: { in: ["call", "voicemail", "strategist"] }, endedAt: null } };

  const [rows, total, all] = await Promise.all([
    db.simSession.findMany({
      where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE,
      select: { id: true, mode: true, seat: true, persona: true, feedback: true, score: true, createdAt: true, endedAt: true, videoStart: true, userId: true, partnerId: true, user: { select: { name: true } }, partner: { select: { name: true } } },
    }),
    db.simSession.count({ where }),
    db.simSession.findMany({ where: { ...mine, mode: { in: MODES.all }, NOT: { mode: { in: ["call", "voicemail", "strategist"] }, endedAt: null } }, orderBy: { createdAt: "desc" }, take: 5000, select: { mode: true, seat: true, score: true, createdAt: true } }),
  ]);
  const items = rows.map((r) => historyItem(r, s.user.id));
  const now = new Date();
  const month = all.filter((x) => x.createdAt.getUTCFullYear() === now.getUTCFullYear() && x.createdAt.getUTCMonth() === now.getUTCMonth()).length;
  const meetAvg = average(all.filter((x) => x.mode === "meeting" && x.seat === "pro").slice(0, 20).map((x) => x.score));
  const callAvg = average(all.filter((x) => x.mode === "call" && x.seat === "pro").slice(0, 20).map((x) => x.score));
  const plans = all.filter((x) => x.mode === "strategist").length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const link = (t: string, p = 1) => `/progress/history?${new URLSearchParams({ ...(t !== "all" ? { type: t } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`;

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Practice history</h1>
            <p className="muted">Every donor meeting, call and strategist session you&apos;ve had, with your scores, feedback and plans. Open any one to see the transcript and what to work on. Only you see this page: leaders see scores and skill areas, never what was said.</p>
          </div>
        </div>

        <div className="kpis mini">
          <div><span>Sessions</span><b>{all.length}</b><span>in all</span></div>
          <div><span>This month</span><b>{month}</b><span>sessions</span></div>
          <div><span>Meetings</span><b>{meetAvg ?? "–"}</b><span>average score, last 20</span></div>
          <div><span>Calls</span><b>{callAvg ?? "–"}</b><span>average score, last 20</span></div>
          <div><span>Strategist</span><b>{plans}</b><span>sessions</span></div>
        </div>

        <nav className="periods" aria-label="Show" style={{ marginBottom: 16 }}>
          {HISTORY_TYPES.map(([t, label]) => (
            <Link key={t} href={link(t)} className={t === type ? "on" : ""} aria-current={t === type ? "page" : undefined}>{label}</Link>
          ))}
        </nav>

        {items.length ? byMonth(items).map(([m, list]) => (
          <section className="panel" key={m} aria-label={m} style={{ marginBottom: 16 }}>
            <h2>{m}</h2>
            <div className="tablewrap">
              <table className="history">
                <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Session</th><th scope="col">Result</th></tr></thead>
                <tbody>
                  {list.map((i) => (
                    <tr key={i.id}>
                      <td className="small muted">{i.when.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}</td>
                      <td className="small">{i.kind}{i.video ? " · video" : ""}</td>
                      <td><Link href={i.href}><b>{i.title}</b></Link>{i.detail && <div className="small muted">{i.detail}</div>}</td>
                      <td>{!i.done ? <span className="tag">In progress</span> : i.score != null ? <span className={"tag" + (i.score >= 75 ? " ok" : "")}>{i.score}/100</span> : <Link className="small" href={i.href}>{i.kind === "Strategist" ? "Open plan" : "Open"}</Link>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )) : (
          <p className="panel muted">Nothing here yet. Start with the <Link href="/simulator">donor simulator</Link> or a <Link href="/simulator/call">practice call</Link>.</p>
        )}

        {pages > 1 && (
          <p className="center">
            {page > 1 && <Link className="btn ghost sm" href={link(type, page - 1)}>Newer</Link>}{" "}
            <span className="small muted">Page {page} of {pages}</span>{" "}
            {page < pages && <Link className="btn ghost sm" href={link(type, page + 1)}>Older</Link>}
          </p>
        )}
      </div>
    </main>
  );
}
