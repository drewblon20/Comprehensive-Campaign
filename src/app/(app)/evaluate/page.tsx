import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { seesAllProspects } from "@/lib/permissions";
import { evaluate, toEvaluable, TRACKS, type TrackKey } from "@/lib/evaluate";
import { ScoreBar, askText } from "@/components/Evaluation";

export const metadata = { title: "Evaluate donors" };

export default async function EvaluatePage({ searchParams }: { searchParams: Promise<{ track?: string; band?: string }> }) {
  const s = await requireFeature("PIPELINE");
  const sp = await searchParams;
  const track = (TRACKS.find((t) => t.key === sp.track)?.key ?? "major") as TrackKey;
  const onlyStrong = sp.band !== "all";
  const all = seesAllProspects(s);
  const rows = await db.prospect.findMany({
    where: { campaign: { orgId: s.org.id }, stage: { not: "CLOSED" }, ...(all ? {} : { ownerId: s.user.id }) },
    include: { owner: { select: { name: true } }, research: { select: { prospectId: true } } },
    take: 2000,
  });
  const now = Date.now();
  const evals = rows.map((p) => ({ p, e: evaluate(toEvaluable(p), now) }));
  const count = (k: TrackKey, band: string) => evals.filter((x) => x.e.tracks.find((t) => t.key === k)!.band === band).length;
  const list = evals
    .map((x) => ({ ...x, t: x.e.tracks.find((t) => t.key === track)! }))
    .filter((x) => (onlyStrong ? x.t.band !== "Not yet" : true))
    .sort((a, b) => b.t.score - a.t.score);
  const info = TRACKS.find((t) => t.key === track)!;

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Evaluate donors</h1>
            <p className="muted">Every donor{all ? "" : " in your portfolio"} rated for four kinds of giving, from the giving history in your CRM. Pick a strategy to see who fits it best, why, what to ask for and the next step.</p>
          </div>
          <Link href="/evaluate/new" className="btn ghost">Evaluate someone not on your list</Link>
        </div>

        {rows.length === 0 ? (
          <p className="empty panel">No donors yet. <Link href="/strategy">Import them from your CRM</Link> or add them to the pipeline, and they&rsquo;re evaluated here automatically.</p>
        ) : (
          <>
            <nav className="evtabs" aria-label="Strategy">
              {TRACKS.map((t) => (
                <Link key={t.key} href={`/evaluate?track=${t.key}`} aria-current={t.key === track ? "page" : undefined}>
                  <b>{t.label}</b>
                  <span><span className="n strong">{count(t.key, "Strong")}</span> strong · {count(t.key, "Possible")} possible</span>
                </Link>
              ))}
            </nav>

            <section className="panel scroll" aria-labelledby="ev">
              <div className="vh">
                <div>
                  <h2 id="ev" className="sech" style={{ margin: 0 }}>{info.label}</h2>
                  <p className="small muted">{info.question}</p>
                </div>
                <span className="small">{onlyStrong ? <Link href={`/evaluate?track=${track}&band=all`}>Show everyone</Link> : <Link href={`/evaluate?track=${track}`}>Strong and possible only</Link>}</span>
              </div>
              {list.length ? (
                <table className="stack evtable">
                  <thead><tr><th>Donor</th><th>Fit</th><th>Why</th><th>Ask</th><th>Next step</th></tr></thead>
                  <tbody>
                    {list.slice(0, 100).map(({ p, t, e }) => (
                      <tr key={p.id}>
                        <td data-l="Donor"><b><Link href={`/pipeline/${p.id}#evaluation`}>{p.name}</Link></b><br /><span className="small muted">{p.owner?.name ?? "No owner"}{e.primary.key !== track ? ` · best fit: ${e.primary.label.toLowerCase()}` : ""}</span></td>
                        <td data-l="Fit"><ScoreBar t={t} /></td>
                        <td data-l="Why" className="small">{t.why.slice(0, 2).join(". ")}</td>
                        <td data-l="Ask" className="small">{askText(t)}</td>
                        <td data-l="Next step" className="small">{t.next}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="muted">No one is a strong or possible fit for this yet. <Link href={`/evaluate?track=${track}&band=all`}>See everyone</Link>.</p>}
              {list.length > 100 && <p className="small muted">Showing the top 100 of {list.length}.</p>}
            </section>
            <p className="small muted" style={{ marginTop: 12 }}>How it works: <b>Strong</b> is 70 or more out of 100, <b>Possible</b> 40 to 69. Capacity comes from wealth screening where you have it, otherwise it&rsquo;s estimated from giving. Scores guide your judgment; they don&rsquo;t replace a conversation.</p>
          </>
        )}
      </div>
    </main>
  );
}
