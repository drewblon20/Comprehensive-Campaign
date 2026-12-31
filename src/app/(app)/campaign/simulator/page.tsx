import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam, canSimulateCampaign } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { money } from "@/lib/format";
import { simData } from "@/lib/flightsim-data";
import { FlightSim } from "@/components/FlightSim";
import { deleteScenario } from "@/app/flightsim-actions";
import { auditView } from "@/lib/audit";

export const metadata = { title: "Campaign flight simulator" };

type Saved = { low: number; mid: number; high: number; committed: number; goal: number; end: string; baseline?: boolean };

export default async function CampaignSimulator() {
  const s = await requireFeature("PIPELINE");
  if (!canSimulateCampaign(s)) redirect("/campaign");
  const today = todayUTC();
  const d = await simData(s.org.id, today);
  const saved = await db.campaignScenario.findMany({ where: { campaign: { orgId: s.org.id } }, orderBy: { createdAt: "desc" }, take: 30 });
  await auditView(s, "campaign.simulator", "");
  const wire = { ...d.input, today: d.input.today.toISOString(), end: d.input.end.toISOString(), items: d.input.items.map((i) => ({ ...i, closeBy: i.closeBy?.toISOString() ?? null })) };

  return (
    <main className="band">
      <div className="wrap stackgap">
        <nav className="chips" aria-label="Show" style={{ marginBottom: 0 }}>
          <Link href="/campaign">Whole campaign</Link>
          <Link href="/campaign?view=mine">My contribution</Link>
          {canManageTeam(s.role) && <Link href="/campaign?view=team">By officer</Link>}
          <Link href="/campaign/simulator" aria-current="page">Flight simulator</Link>
        </nav>
        <div>
          <h1>Campaign flight simulator</h1>
          <p className="muted">Test a strategy before you commit people and time to it. Move a lever and see how the range for {d.campaign.name} changes by {formatDate(d.campaign.end)}. Built from your pipeline, your asks and assumptions you can read and change. Only vice presidents and AVPs see this page.</p>
        </div>
        <p className="small muted">Counting {d.input.items.length} {d.input.items.length === 1 ? "donor or ask" : "donors and asks"} from {d.coverage.active} active donors. {d.coverage.asks ? `${d.coverage.asks} asks recorded, ${d.coverage.withDates} with a decision date.` : "No asks recorded yet: donors count by their stage and ask amount."} {d.measured ? `One officer has brought in about ${money(d.input.perOfficerYear)} a year so far in this campaign.` : `Not enough campaign history yet to measure what an officer raises, so ${money(d.input.perOfficerYear)} a year is assumed.`}</p>
        <FlightSim data={wire} defaults={d.assumptions} fromHistory={d.fromHistory} decided={d.history.decided} />

        {d.actions.length > 0 && (
          <section className="panel" aria-labelledby="ac">
            <h2 id="ac">Actions most likely to close the gap</h2>
            <ol className="fs-actions">{d.actions.map((a) => <li key={a.title}><b>{a.title}</b><p>{a.body}</p><Link href={a.href} className="small">Go there</Link></li>)}</ol>
          </section>
        )}

        <section className="panel" aria-labelledby="ss">
          <h2 id="ss">Saved scenarios</h2>
          {saved.length ? (
            <table className="stack">
              <thead><tr><th>Scenario</th><th>Saved</th><th className="n">Range then</th><th className="n">Committed then</th><th className="n">Committed now</th><th /></tr></thead>
              <tbody>{saved.map((x) => { const r = x.result as Saved; return (
                <tr key={x.id}>
                  <td data-l="Scenario"><b>{x.name}</b>{x.note && <><br /><span className="small muted">{x.note}</span></>}</td>
                  <td data-l="Saved">{formatDate(x.createdAt)}{x.createdByName && <><br /><span className="small muted">{x.createdByName}</span></>}</td>
                  <td data-l="Range then" className="n">{money(r.low)} to {money(r.high)}<br /><span className="small muted">expected {money(r.mid)}</span></td>
                  <td data-l="Committed then" className="n">{money(r.committed)}</td>
                  <td data-l="Committed now" className="n">{money(d.input.committed)}{d.input.committed !== r.committed && <><br /><span className="small muted">{d.input.committed > r.committed ? "+" : "−"}{money(Math.abs(d.input.committed - r.committed))} since</span></>}</td>
                  <td className="acts"><form action={deleteScenario}><input type="hidden" name="id" value={x.id} /><button className="linkbtn small">Delete</button></form></td>
                </tr>
              ); })}</tbody>
            </table>
          ) : <p className="muted">Save today&rsquo;s course first, then the strategies you&rsquo;re weighing. Each keeps its assumptions, so you can see later how reality compared.</p>}
        </section>
        <p className="small muted">How it works: each open ask, and each donor with an ask amount, adds its amount times the share that usually closes at its stage, if it can close before the end date. Conservative and ambitious use 60% and 140% of those shares. It never gives a single number or a chance of reaching the goal, because no model knows your donors as well as your team does.</p>
      </div>
    </main>
  );
}
