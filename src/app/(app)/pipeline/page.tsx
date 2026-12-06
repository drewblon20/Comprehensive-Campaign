import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { loadCampaign } from "@/lib/data";
import { sum } from "@/lib/campaign";
import { daysBetween, todayUTC } from "@/lib/dates";
import { money, moneyFull, STAGES, STAGE_LABEL } from "@/lib/format";
import { isStaff, seesAllProspects } from "@/lib/permissions";
import { nextMove } from "@/lib/moves";

export const metadata = { title: "Donor pipeline" };

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requireFeature("PIPELINE");
  const { q = "" } = await searchParams;
  const c = await loadCampaign(s.org.id);
  const staff = seesAllProspects(s);
  const today = todayUTC();
  const mine = staff ? c.prospects : c.prospects.filter((p) => p.ownerId === s.user.id);
  const needle = q.trim().toLowerCase();
  const list = mine
    .filter((p) => !needle || `${p.name} ${p.owner?.name ?? ""} ${p.notes}`.toLowerCase().includes(needle))
    .sort((a, b) => STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage) || b.ask - a.ask);
  const prio = new Map(c.priorities.map((p) => [p.id, p.name]));

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>{staff ? "Donor pipeline" : "My prospects"}</h1>
            <p className="muted">{staff ? "Every major-gift prospect, the next move with each, and who owns it." : "The people you're building relationships with and your next move with each."} Use Research to estimate capacity from public sources and get the next step, and Prepare before a visit to brush up and rehearse with a practice donor built from the prospect&rsquo;s record.</p>
          </div>
          <form className="tools" role="search">
            <input className="search" type="search" name="q" defaultValue={q} placeholder="Search prospects" aria-label="Search prospects" />
            <button type="submit" className="btn ghost sm">Search</button>
            {s.org.features.includes("STRATEGIST") && <Link href="/strategy" className="btn ghost sm">Research and strategy</Link>}
            <Link href="/pipeline/new" className="btn">Add prospect</Link>
          </form>
        </div>
        <div className="stages">
          {STAGES.map((st) => {
            const ps = mine.filter((p) => p.stage === st);
            return <div key={st}><span>{STAGE_LABEL[st]}</span><b>{ps.length}</b><span>{money(sum(ps.map((p) => p.ask)))}</span></div>;
          })}
        </div>
        <div className="panel scroll">
          {list.length ? (
            <table className="stack">
              <thead><tr><th>Prospect</th><th>Stage</th><th className="n">Ask</th><th>Priority</th><th>Owner</th><th>Next move</th><th /></tr></thead>
              <tbody>
                {list.map((p) => {
                  const d = p.lastContact ? daysBetween(p.lastContact, today) : null;
                  const stale = p.stage !== "CLOSED" && (d === null || d > 60);
                  const move = nextMove(p, today);
                  return (
                    <tr key={p.id}>
                      <td data-l="Prospect"><b>{p.name}</b>{p.notes && <><br /><span className="muted small">{p.notes}</span></>}</td>
                      <td data-l="Stage"><span className={"tag" + (p.stage === "ASK_READY" ? " hot" : "")}>{STAGE_LABEL[p.stage]}</span></td>
                      <td data-l="Ask" className="n">{moneyFull(p.ask)}</td>
                      <td data-l="Priority">{p.priorityId ? prio.get(p.priorityId) : ""}</td>
                      <td data-l="Owner">{p.owner?.name ?? <span className="muted">Unassigned</span>}</td>
                      <td data-l="Next move"><span className={move.urgent ? "nm urgent" : "nm"}>{move.text}</span><br /><span className={"small " + (stale ? "late" : "muted")}>{d === null ? "Never contacted" : `Last contact ${d} days ago`}</span></td>
                      <td className="acts"><Link href={`/pipeline/${p.id}/rehearse`} className="btn sm">Prepare</Link> {isStaff(s.role) && <Link href={`/pipeline/${p.id}/research`} className="btn ghost sm">Research</Link>} <Link href={`/pipeline/${p.id}`} className="btn ghost sm">Open</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="empty">{needle ? "No prospects match that search." : staff ? "No prospects yet. Add the people who could make your largest gifts." : "No prospects are assigned to you yet."}</p>
          )}
        </div>
      </div>
    </main>
  );
}
