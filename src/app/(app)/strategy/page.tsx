import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { CrmImport } from "@/components/CrmImport";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { canEditCampaignData, seesAllProspects } from "@/lib/permissions";
import { CAPACITY_BANDS, CRM_SYSTEMS, scoreProspect } from "@/lib/crm";
import { aiEnabled } from "@/lib/ai";
import { money, moneyFull, STAGE_LABEL } from "@/lib/format";
import { importCrm, writeBrief, type Brief } from "@/app/strategy-actions";

export const metadata = { title: "Research and strategy" };


const SEG = [
  { key: "ask", label: "Ready to ask", hint: "High capacity, strong affinity" },
  { key: "cultivate", label: "Cultivate", hint: "High capacity, thin engagement" },
  { key: "steward", label: "Loyal", hint: "Strong affinity, smaller capacity" },
  { key: "annual", label: "Annual", hint: "Keep warm, watch for signals" },
] as const;

export default async function Strategy({ searchParams }: { searchParams: Promise<{ seg?: string; q?: string }> }) {
  const s = await requireFeature("STRATEGIST");
  const { seg = "", q = "" } = await searchParams;
  const staff = canEditCampaignData(s.role) && seesAllProspects(s);
  const c = await db.campaign.findUniqueOrThrow({ where: { orgId: s.org.id }, select: { id: true, strategyBrief: true, strategyAt: true } });
  const ps = await db.prospect.findMany({
    where: { campaignId: c.id, stage: { not: "CLOSED" }, ...(staff ? {} : { ownerId: s.user.id }) },
    include: { owner: { select: { name: true } } },
  });
  const scored = ps
    .map((p) => ({ p, sc: scoreProspect({ ...p, capacity: p.capacity == null ? null : Number(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift) }) }))
    .sort((a, b) => b.sc.capacity * (b.sc.affinity + 10) - a.sc.capacity * (a.sc.affinity + 10));
  const needle = q.trim().toLowerCase();
  const list = scored.filter((x) => (!seg || x.sc.segment === seg) && (!needle || `${x.p.name} ${x.p.location}`.toLowerCase().includes(needle)));
  const brief = c.strategyBrief as Brief | null;
  const ai = aiEnabled();
  const totalCap = scored.reduce((n, x) => n + x.sc.capacity, 0);
  const imported = ps.filter((p) => p.crm).length;
  const researched = new Set((await db.prospectResearch.findMany({ where: { prospectId: { in: ps.map((p) => p.id) } }, select: { prospectId: true } })).map((r) => r.prospectId));
  const queue = scored.filter((x) => !researched.has(x.p.id) && x.sc.capacity >= 100_000).slice(0, 6);
  const [reports, links] = await Promise.all([
    db.contactReport.count({ where: { prospect: { campaignId: c.id } } }),
    db.mention.count({ where: { source: { campaignId: c.id } } }),
  ]);

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Research and strategy</h1>
            <p className="muted">Everything about who to ask, in one place: import your CRM, see each prospect scored for capacity and affinity, research the top ones, and get the campaign strategy brief. {ai ? "The AI strategist writes the brief." : "Briefs are written from the scoring rules until an AI key is added."}</p>
          </div>
          <div className="tools"><Link href="/pipeline" className="btn ghost sm">Pipeline</Link></div>
        </div>

        <div className="stages segs">
          {SEG.map((g) => {
            const n = scored.filter((x) => x.sc.segment === g.key);
            return (
              <Link key={g.key} href={seg === g.key ? "/strategy" : `/strategy?seg=${g.key}`} className={seg === g.key ? "on" : ""} title={g.hint}>
                <span>{g.label}</span><b>{n.length}</b><span>{money(n.reduce((t, x) => t + x.sc.suggestedAsk, 0))} suggested</span>
              </Link>
            );
          })}
        </div>

        {staff && queue.length > 0 && (
          <section className="panel" aria-labelledby="rq" style={{ marginBottom: 24 }}>
            <div className="vh"><h2 id="rq">Research next</h2><span className="small muted">Highest capacity with no research yet</span></div>
            <ul className="rqueue">
              {queue.map(({ p, sc }) => (
                <li key={p.id}>
                  <div><b>{p.name}</b><span className="small muted">{[p.location, `${money(sc.capacity)} capacity`, `affinity ${sc.affinity}`].filter(Boolean).join(" · ")}</span></div>
                  <Link href={`/pipeline/${p.id}/research`} className="btn sm">Research</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid2" style={{ marginBottom: 24 }}>
          <section className="panel" aria-labelledby="br">
            <div className="vh"><h2 id="br">Campaign strategy brief</h2>{brief && <span className="tag">{brief.engine === "claude" ? "AI strategist" : "Rules"}</span>}</div>
            {brief ? (
              <>
                <p><b>{brief.headline}</b></p>
                <p className="muted">{brief.summary}</p>
                {brief.priorities.length > 0 && <>
                  <h3 className="teamh">Priorities</h3>
                  <ol className="brief">
                    {brief.priorities.map((p) => <li key={p.ref}><b>{p.name || p.ref}</b> · ask {moneyFull(p.ask)} · {p.asker}<br /><span className="small">{p.move}</span>{p.why && <><br /><span className="small muted">{p.why}</span></>}</li>)}
                  </ol>
                </>}
                {brief.segments.length > 0 && <><h3 className="teamh">Segments</h3><ul className="brief">{brief.segments.map((g) => <li key={g.name}><b>{g.name}:</b> {g.plan}</li>)}</ul></>}
                {brief.risks.length > 0 && <><h3 className="teamh">Risks</h3><ul className="brief">{brief.risks.map((r) => <li key={r}>{r}</li>)}</ul></>}
                {brief.next30days.length > 0 && <><h3 className="teamh">Next 30 days</h3><ul className="brief">{brief.next30days.map((r) => <li key={r}>{r}</li>)}</ul></>}
                <p className="small muted">Written {c.strategyAt?.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. Donor names are never sent to the AI; it sees reference codes and giving summaries only.</p>
              </>
            ) : <p className="muted">No brief yet. {staff ? "Import your CRM export or add prospects, then write one." : "Your campaign leadership can write one."}</p>}
            {staff && <ActionForm action={writeBrief} submitLabel={brief ? "Rewrite the brief" : "Write the strategy brief"}><span /></ActionForm>}
          </section>

          <CrmImport staff={staff} imported={imported} reports={reports} links={links} />
        </div>

        <div className="vh">
          <h2 className="teamh">Scored prospects {seg && <span className="muted small">· {SEG.find((g) => g.key === seg)?.label}</span>}</h2>
          <form className="tools" role="search">
            {seg && <input type="hidden" name="seg" value={seg} />}
            <input className="search" type="search" name="q" defaultValue={q} placeholder="Search name or location" aria-label="Search prospects" />
            <button type="submit" className="btn ghost sm">Search</button>
          </form>
        </div>
        <p className="small muted">Total estimated capacity {money(totalCap)} across {scored.length} open prospects. Capacity bands: {CAPACITY_BANDS.map((b) => b.label).join(" · ")}.</p>
        <div className="panel scroll">
          {list.length ? (
            <table className="stack">
              <thead><tr><th>Prospect</th><th className="n">Affinity</th><th className="n">Capacity</th><th>Segment</th><th className="n">Suggested ask</th><th>Next move and asker</th><th /></tr></thead>
              <tbody>
                {list.slice(0, 200).map(({ p, sc }) => (
                  <tr key={p.id}>
                    <td data-l="Prospect"><b>{p.name}</b><br /><span className="small muted">{[p.location, p.age ? `age ${p.age}` : "", STAGE_LABEL[p.stage], p.owner?.name ?? "unassigned"].filter(Boolean).join(" · ")}</span></td>
                    <td data-l="Affinity" className="n"><span className="aff" title={sc.affinityWhy.join("\n") || "No engagement signals yet"}><i style={{ width: `${sc.affinity}%` }} /></span> {sc.affinity}</td>
                    <td data-l="Capacity" className="n">{money(sc.capacity)}<br /><span className="small muted">{sc.capacitySource === "screening" ? "screened" : "from giving"}</span></td>
                    <td data-l="Segment"><span className={"tag" + (sc.segment === "ask" ? " hot" : "")}>{sc.segmentLabel}</span>{sc.flags.map((f) => <span key={f} className="tag" style={{ marginLeft: 4 }}>{f}</span>)}</td>
                    <td data-l="Suggested ask" className="n">{moneyFull(sc.suggestedAsk)}</td>
                    <td data-l="Next move"><span className="small">{sc.nextMove}</span><br /><span className="small muted">{sc.asker}</span></td>
                    <td className="acts"><Link href={`/pipeline/${p.id}`} className="btn ghost sm">Open</Link> <Link href={`/pipeline/${p.id}/research`} className={"btn sm" + (researched.has(p.id) ? " ghost" : "")}>Research</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="empty">No prospects here yet.</p>}
        </div>
        {list.length > 200 && <p className="small muted">Showing the top 200 by expected value. Search or filter to find others.</p>}
        <p className="small muted" style={{ marginTop: 12 }}>How scores work: affinity adds points for recent and consistent giving, years as a donor, events, alumni status, volunteering, board or committee service and recent staff contact (hover the bar for the reasons). Capacity uses your wealth-screening rating when the import has one; otherwise it&apos;s an estimate from giving history, flagged for research. These are guides for your team&apos;s judgment, not facts about donors.</p>
      </div>
    </main>
  );
}
