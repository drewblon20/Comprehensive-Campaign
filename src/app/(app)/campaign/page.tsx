import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { loadCampaign } from "@/lib/data";
import { byPriority, bySource, giftBands, insights, pct, sum, totals } from "@/lib/campaign";
import { formatDate, todayUTC } from "@/lib/dates";
import { money } from "@/lib/format";
import { canEditCampaignData, canManageTeam, canSimulateCampaign } from "@/lib/permissions";
import { MyContribution, TeamContribution } from "@/components/Contribution";

export const metadata = { title: "Campaign progress" };

export default async function CampaignProgress({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const s = await requireFeature("PIPELINE");
  const manager = canManageTeam(s.role);
  const sp = await searchParams;
  const view = sp.view === "mine" ? "mine" : sp.view === "team" && manager ? "team" : "";
  const c = await loadCampaign(s.org.id);
  const today = todayUTC();
  const t = totals(c.goal, c.startDate, c.endDate, today, c.gifts);
  const bands = giftBands(c.goal, c.gifts, c.prospects);
  const prios = byPriority(c.priorities, c.gifts);
  const sources = bySource(c.gifts);
  const ins = insights({ totals: t, bands, prospects: c.prospects, priorities: prios, gifts: c.gifts, today });
  const top = sum(bands.map((b) => b.min * b.count));
  const smallest = bands[bands.length - 1]?.min ?? 0;
  const small = sum(c.gifts.filter((g) => g.giftCount > 1 || g.amount < smallest).map((g) => g.amount));
  const maxSource = sources[0]?.amount ?? 1;
  const staff = canEditCampaignData(s.role);
  const gaps = bands.filter((b) => b.secured < b.count).map((b) => ({ ...b, need: b.count - b.secured, short: Math.max(0, (b.count - b.secured) * 3 - b.prospects) }));

  return (
    <>
      <section className="band top" aria-label="Campaign progress">
        <div className="wrap">
          <h1>{c.name}</h1>
          <p className="muted">{formatDate(c.startDate)} to {formatDate(c.endDate)}</p>
          <div className="hero">
            <div className="big">
              <strong>{money(t.committed)}</strong>
              <span>committed toward <b>{money(t.goal)}</b></span>
            </div>
            <div className="facts">
              <div><b>{Math.round(t.pctOfGoal)}%</b><span>of goal</span></div>
              <div><b>{money(Math.max(0, t.goal - t.committed))}</b><span>to go</span></div>
              <div><b>{t.daysLeft.toLocaleString("en-US")}</b><span>days left</span></div>
            </div>
          </div>
          <div className="meter" role="img" aria-label={`${Math.round(t.pctOfGoal)}% of goal committed, ${Math.round(t.timePct)}% of campaign time elapsed`}>
            <div className="fill" style={{ width: `${t.pctOfGoal}%` }} />
            <div className="tick" style={{ left: `calc(${t.timePct.toFixed(1)}% - 1px)` }}><span>Time elapsed</span></div>
          </div>
        </div>
      </section>
      <main className="band">
        <div className="wrap stackgap">
          <nav className="chips" aria-label="Show" style={{ marginBottom: 0 }}>
            <Link href="/campaign" aria-current={view === "" ? "page" : undefined}>Whole campaign</Link>
            <Link href="/campaign?view=mine" aria-current={view === "mine" ? "page" : undefined}>My contribution</Link>
            {manager && <Link href="/campaign?view=team" aria-current={view === "team" ? "page" : undefined}>By officer</Link>}
            {canSimulateCampaign(s) && <Link href="/campaign/simulator">Flight simulator</Link>}
          </nav>
          {view === "mine" && <MyContribution orgId={s.org.id} userId={s.user.id} c={c} committed={t.committed} today={today} />}
          {view === "team" && <TeamContribution orgId={s.org.id} c={c} today={today} />}
          {view === "" && <>
          {c.gifts.length === 0 && staff && (
            <div className="msg ok">
              <p>
                Your gift chart is ready. <Link href="/gifts/new">Record your first gift</Link> or <Link href="/pipeline/new">add a prospect</Link> to see it fill in.
              </p>
            </div>
          )}
          {gaps.length > 0 && c.goal > 0 && (
            <section className="panel" aria-label="What the campaign still needs">
              <h2 className="sech">What the campaign still needs</h2>
              <ul className="gaps">
                {gaps.slice(0, 4).map((g) => (
                  <li key={g.min} className={g.short ? "short" : undefined}>
                    <b>{g.need} more {g.need === 1 ? "gift" : "gifts"} of {money(g.min)}+</b>
                    <span className="small muted">{g.prospects} {g.prospects === 1 ? "prospect" : "prospects"} rated at this level{g.short ? `. A healthy pool is 3 per gift, so find about ${g.short} more.` : ". The pool is healthy."}</span>
                    {g.short > 0 && staff && <Link className="small" href="/strategy">Find prospects</Link>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="grid2">
            <div className="panel">
              <div className="ph">
                <h2>Gift range chart</h2>
                <p className="muted small">{sum(bands.map((b) => b.count))} gifts of {money(smallest)} or more make up {Math.round(pct(top, c.goal))}% of the goal</p>
              </div>
              <div className="gr hd"><span>Gift level</span><span className="sq">Gifts</span><span className="num">Secured</span><span className="num">Prospects</span></div>
              {bands.map((b) => (
                <div className="gr" key={b.min}>
                  <div className="lv"><b>{money(b.min)}+</b><small>{b.count} gift{b.count > 1 ? "s" : ""} · {money(b.min * b.count)}</small></div>
                  <div className="sq" role="img" aria-label={`${b.secured} of ${b.count} gifts secured`}>
                    {Array.from({ length: Math.max(b.count, b.secured) }, (_, k) => <i key={k} className={k < b.secured ? (k < b.count ? "on" : "x") : ""} />)}
                  </div>
                  <div className="num"><b>{b.secured}</b> of {b.count}</div>
                  <div className={"num" + (b.secured < b.count && b.prospects < (b.count - b.secured) * 3 ? " low" : "")}>{b.prospects} / {b.prospectsNeeded}</div>
                </div>
              ))}
              <div className="gr">
                <div className="lv"><b>Under {money(smallest)}</b><small>Many gifts · {money(Math.max(0, c.goal - top))}</small></div>
                <div className="row" style={{ margin: 0 }}><div className="bar"><span className="a" style={{ width: `${pct(small, c.goal - top)}%` }} /></div></div>
                <div className="num"><b>{money(small)}</b></div>
                <div />
              </div>
              <div className="legend">
                <span><i className="on" />Gift secured</span><span><i />Gift still needed</span>
                <span>Prospects: open prospects at that level, against the 3 to 4 per gift most campaigns need</span>
              </div>
            </div>
            <div className="side">
              <div className="panel">
                <h2>Campaign priorities</h2>
                {prios.map((p) => (
                  <div className="row" key={p.id}>
                    <span>{p.name}</span>
                    <b>{money(p.raised)} <span className="muted">/ {money(p.goal)}</span></b>
                    <div className="bar"><span style={{ width: `${p.pct}%` }} /></div>
                  </div>
                ))}
              </div>
              <div className="panel">
                <h2>Where the money comes from</h2>
                {sources.length ? sources.map((x) => (
                  <div className="row" key={x.source}>
                    <span>{x.source}</span><b>{money(x.amount)}</b>
                    <div className="bar"><span className={x.source === "Podcast" ? "a" : ""} style={{ width: `${pct(x.amount, maxSource)}%` }} /></div>
                  </div>
                )) : <p className="muted" style={{ marginTop: 10 }}>No gifts yet.</p>}
              </div>
            </div>
          </div>
          <div className="panel">
            <div className="ph"><h2>Campaign coach</h2></div>
            <ul className="ins">
              {ins.map((i) => <li key={i.title} className={i.warn ? "warn" : ""}><b>{i.title}</b>{i.body}</li>)}
            </ul>
          </div>
          </>}
        </div>
      </main>
    </>
  );
}
