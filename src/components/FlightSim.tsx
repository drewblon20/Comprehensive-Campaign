"use client";
// The campaign flight simulator's controls, range and chart. Everything recalculates in the browser as the levers move;
// saving sends the levers and assumptions to the server, which works the range out again from the campaign's data.
import { useMemo, useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { saveScenario } from "@/app/flightsim-actions";
import { BASELINE, SIM_STAGE_LABEL, SIM_STAGES, simulate, type Assumptions, type Levers, type SimInput } from "@/lib/flightsim";

type Wire = Omit<SimInput, "today" | "end" | "items"> & { today: string; end: string; items: (Omit<SimInput["items"][number], "closeBy"> & { closeBy: string | null })[] };

const usd = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)}M` : Math.abs(n) >= 1e4 ? `$${Math.round(n / 1e3)}K` : Math.abs(n) >= 1e3 ? `$${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K` : `$${Math.round(n)}`);
const full = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const pct = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;
const qLabel = (d: Date) => `Q${Math.floor(d.getUTCMonth() / 3) + 1} ${d.getUTCFullYear()}`;

export function FlightSim({ data, defaults, fromHistory, decided }: { data: Wire; defaults: Assumptions; fromHistory: boolean; decided: number }) {
  const input: SimInput = useMemo(() => ({ ...data, today: new Date(data.today), end: new Date(data.end), items: data.items.map((i) => ({ ...i, closeBy: i.closeBy ? new Date(i.closeBy) : null })) }), [data]);
  const [l, setL] = useState<Levers>(BASELINE);
  const [a, setA] = useState<Assumptions>(defaults);
  const [poy, setPoy] = useState(data.perOfficerYear);
  const base = useMemo(() => simulate({ ...input, perOfficerYear: poy }, a, BASELINE), [input, a, poy]);
  const r = useMemo(() => simulate({ ...input, perOfficerYear: poy }, a, l), [input, a, l, poy]);
  const changed = JSON.stringify(l) !== JSON.stringify(BASELINE);
  const gap = input.goal - r.mid;
  const lever = (k: keyof Levers, v: number) => setL((x) => ({ ...x, [k]: v }));

  return (
    <div className="fsim stackgap">
      <section className="panel fs-range" aria-live="polite">
        <p className="eyebrow">By {input.end.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}{changed ? ", with your changes" : ", if things go on as they are"}</p>
        <p className="fs-big"><b>{usd(r.low)}</b> to <b>{usd(r.high)}</b></p>
        <p>Expected around <b>{usd(r.mid)}</b> against a goal of <b>{usd(input.goal)}</b>: {gap > 0 ? <>about <b>{usd(gap)} short</b> in the expected case.</> : <>about <b>{usd(-gap)} over</b> in the expected case.</>}
          {changed && <> That&rsquo;s {r.mid >= base.mid ? "up" : "down"} <b>{usd(Math.abs(r.mid - base.mid))}</b> from today&rsquo;s course.</>}</p>
        <p className="small muted">{full(input.committed)} is committed now. The range is what the pipeline adds if close rates land between {Math.round(0.6 * 100)}% and {Math.round(1.4 * 100)}% of the assumptions below. It&rsquo;s a planning tool, not a promise: change the assumptions to match what you know.</p>
      </section>

      <div className="fs-grid">
        <section className="panel" aria-labelledby="lv">
          <h2 id="lv">What if…</h2>
          <Slider id="l_close" label="Close rates" value={l.closeRate} min={-0.3} max={0.3} step={0.05} show={pct} onChange={(v) => lever("closeRate", v)} hint="Better preparation and timing, or a harder climate" />
          <Slider id="l_ask" label="Ask amounts" value={l.askSize} min={-0.3} max={0.5} step={0.05} show={pct} onChange={(v) => lever("askSize", v)} hint="Asking bigger usually lowers close rates too: move both" />
          <Slider id="l_pace" label="Time to close" value={l.pace} min={0.5} max={2} step={0.25} show={(v) => (v === 1 ? "As usual" : v < 1 ? `${Math.round((1 - v) * 100)}% faster` : `${Math.round((v - 1) * 100)}% slower`)} onChange={(v) => lever("pace", v)} hint="Slower means more gifts land after the campaign ends" />
          <Slider id="l_off" label="Major-gift officers added now" value={l.addOfficers} min={0} max={5} step={1} show={(v) => String(v)} onChange={(v) => lever("addOfficers", v)} hint={`Each ramps for 9 months, then raises about 70% of ${usd(poy)} a year`} />
          <Slider id="l_slip" label="Gifts of $100K+ that slip past the end" value={l.slip} min={0} max={0.5} step={0.05} show={(v) => `${Math.round(v * 100)}%`} onChange={(v) => lever("slip", v)} hint="Big decisions that get delayed" />
          {changed && <button type="button" className="btn ghost sm" onClick={() => setL(BASELINE)}>Back to today&rsquo;s course</button>}
        </section>
        <section className="panel" aria-labelledby="ch">
          <h2 id="ch">Committed over time</h2>
          <Chart r={r} goal={input.goal} committed={input.committed} today={input.today} />
        </section>
      </div>

      <div className="fs-grid">
        <section className="panel" aria-labelledby="gb">
          <h2 id="gb">The gift chart: what the range fills</h2>
          <table className="stack">
            <thead><tr><th>Gifts of</th><th className="n">Needed</th><th className="n">Secured</th><th className="n">Expected new</th><th className="n">Still short</th></tr></thead>
            <tbody>{r.bands.map((b) => { const left = Math.max(0, b.count - b.secured - b.expected); return (
              <tr key={b.min}><td data-l="Gifts of">{usd(b.min)}+</td><td data-l="Needed" className="n">{b.count}</td><td data-l="Secured" className="n">{b.secured}</td><td data-l="Expected new" className="n">{b.expected.toFixed(1)}</td><td data-l="Still short" className={"n" + (left >= 1 ? " late" : "")}>{left >= 1 ? left.toFixed(1) : "–"}</td></tr>
            ); })}</tbody>
          </table>
          <p className="small muted">Expected new is the sum of each gift&rsquo;s chance of closing, so 2.4 means two or three gifts.</p>
        </section>
        <section className="panel" aria-labelledby="dr">
          <h2 id="dr">Where the expected amount comes from</h2>
          <table className="stack">
            <thead><tr><th>Stage</th><th className="n">Donors or asks</th><th className="n">Asked or planned</th><th className="n">Expected</th></tr></thead>
            <tbody>
              {r.byStage.map((x) => <tr key={x.stage}><td data-l="Stage">{SIM_STAGE_LABEL[x.stage]}</td><td data-l="Donors or asks" className="n">{x.count}</td><td data-l="Asked or planned" className="n">{usd(x.asked)}</td><td data-l="Expected" className="n">{usd(x.expected)}</td></tr>)}
              {l.addOfficers > 0 && <tr><td data-l="Stage">{l.addOfficers} new {l.addOfficers === 1 ? "officer" : "officers"}</td><td data-l="Donors or asks" className="n">–</td><td data-l="Asked or planned" className="n">–</td><td data-l="Expected" className="n">{usd(r.fromNewOfficers.mid)}</td></tr>}
            </tbody>
          </table>
          {r.drivers.length > 0 && <p className="small">Largest single contributions: {r.drivers.map((d) => `${d.name} (${usd(d.expected)})`).join(", ")}.</p>}
          {r.beyondEnd > 0 && <p className="small muted">{r.beyondEnd} {r.beyondEnd === 1 ? "donor or ask is" : "donors or asks are"} not counted: at the assumed pace they close after the campaign ends.</p>}
        </section>
      </div>

      <details className="panel">
        <summary><b>Assumptions</b> <span className="small muted">{fromHistory ? `Asks awaiting a decision use your team's record: ${decided} decided asks.` : `Common rules of thumb, until your team has ${15} decided asks recorded here. Change any of them.`}</span></summary>
        <table className="stack fs-assume">
          <thead><tr><th>Stage</th><th>Share that closes</th><th>Months to close</th></tr></thead>
          <tbody>{SIM_STAGES.map((k) => (
            <tr key={k}>
              <td data-l="Stage">{SIM_STAGE_LABEL[k]}</td>
              <td data-l="Share that closes"><input type="number" aria-label={`Share that closes: ${SIM_STAGE_LABEL[k]}`} min={0} max={95} step={1} value={Math.round(a.rate[k] * 100)} onChange={(e) => setA((x) => ({ ...x, rate: { ...x.rate, [k]: Math.min(0.95, Math.max(0, Number(e.target.value) / 100)) } }))} />%</td>
              <td data-l="Months to close"><input type="number" aria-label={`Months to close: ${SIM_STAGE_LABEL[k]}`} min={0} max={60} step={1} value={a.months[k]} onChange={(e) => setA((x) => ({ ...x, months: { ...x.months, [k]: Math.min(60, Math.max(0, Number(e.target.value))) } }))} /></td>
            </tr>
          ))}</tbody>
        </table>
        <div className="form">
          <label className="field" htmlFor="as_real"><span>What donors commit, as a share of the ask</span><input id="as_real" type="number" min={10} max={150} step={5} value={Math.round(a.realized * 100)} onChange={(e) => setA((x) => ({ ...x, realized: Math.min(1.5, Math.max(0.1, Number(e.target.value) / 100)) }))} /></label>
          <label className="field" htmlFor="as_poy"><span>What one officer raises in a year ($)</span><input id="as_poy" type="number" min={0} step={50000} value={poy} onChange={(e) => setPoy(Math.max(0, Number(e.target.value)))} /></label>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => { setA(defaults); setPoy(data.perOfficerYear); }}>Reset the assumptions</button>
      </details>

      <section className="panel" aria-labelledby="sv">
        <h2 id="sv">Save this scenario</h2>
        <ActionForm action={saveScenario} submitLabel="Save the scenario" className="form" resetOnOk>
          <input type="hidden" name="state" value={JSON.stringify({ levers: l, assumptions: a, perOfficerYear: poy })} />
          <label className="field" htmlFor="sc_name"><span>Name</span><input id="sc_name" name="name" placeholder={changed ? "e.g. Two more officers, bigger asks" : "e.g. Today's course"} /></label>
          <label className="field wide" htmlFor="sc_note"><span>Notes for the cabinet (optional)</span><textarea id="sc_note" name="note" rows={3} /></label>
        </ActionForm>
      </section>
    </div>
  );
}

function Slider({ id, label, value, min, max, step, show, onChange, hint }: { id: string; label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void; hint: string }) {
  return (
    <label className="fs-slider" htmlFor={id}>
      <span className="fs-sl-top"><span>{label}</span><b>{show(value)}</b></span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-describedby={id + "_h"} />
      <span id={id + "_h"} className="small muted">{hint}</span>
    </label>
  );
}

/** Cumulative committed by quarter: the conservative-to-ambitious band, the expected line, and the goal. */
function Chart({ r, goal, committed, today }: { r: ReturnType<typeof simulate>; goal: number; committed: number; today: Date }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 260, L = 56, R = 16, T = 16, B = 32;
  const pts = [{ at: today, low: committed, mid: committed, high: committed }, ...r.path];
  const top = Math.max(goal, ...pts.map((p) => p.high)) * 1.05 || 1;
  const x = (i: number) => L + (i / Math.max(1, pts.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const line = (k: "low" | "mid" | "high") => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(" ");
  const band = `${line("high")} ${[...pts].reverse().map((p, i) => `L${x(pts.length - 1 - i).toFixed(1)},${y(p.low).toFixed(1)}`).join(" ")} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const every = Math.ceil(pts.length / 6);
  const h = hover === null ? null : pts[hover];
  return (
    <div className="fs-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Committed rises from ${usd(committed)} now to between ${usd(r.low)} and ${usd(r.high)} by the end, expected ${usd(r.mid)}, against a goal of ${usd(goal)}.`} onMouseLeave={() => setHover(null)}>
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="fs-grid-l" /><text x={L - 8} y={y(v) + 4} textAnchor="end" className="fs-ax">{usd(v)}</text></g>)}
        <path d={band} className="fs-band" />
        <path d={line("mid")} className="fs-mid" />
        <line x1={L} x2={W - R} y1={y(goal)} y2={y(goal)} className="fs-goal" />
        <text x={W - R} y={y(goal) - 6} textAnchor="end" className="fs-lab">Goal {usd(goal)}</text>
        <text x={x(pts.length - 1) - 4} y={y(r.mid) + (y(r.mid) > y(goal) - 18 && y(r.mid) < y(goal) + 18 ? 18 : -8)} textAnchor="end" className="fs-lab">Expected {usd(r.mid)}</text>
        {pts.map((p, i) => (i % every === 0 && pts.length - 1 - i >= every / 2 + 0.5) || i === pts.length - 1 || i === 0 ? <text key={i} x={x(i)} y={H - 10} textAnchor="middle" className="fs-ax">{i === 0 ? "Now" : qLabel(p.at)}</text> : null)}
        {h && <><line x1={x(hover!)} x2={x(hover!)} y1={T} y2={H - B} className="fs-cross" /><circle cx={x(hover!)} cy={y(h.mid)} r={4} className="fs-dot" /></>}
        {pts.map((_, i) => <rect key={i} x={x(i) - (W - L - R) / Math.max(1, pts.length - 1) / 2} y={T} width={(W - L - R) / Math.max(1, pts.length - 1)} height={H - T - B} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={-1} />)}
      </svg>
      <p className="fs-tip small" aria-live="polite">{h ? <><b>{hover === 0 ? "Now" : qLabel(h.at)}</b>: {usd(h.low)} to {usd(h.high)}, expected {usd(h.mid)}</> : <span className="muted">Point at the chart for each quarter. Shaded: conservative to ambitious. Line: expected.</span>}</p>
      <details><summary className="small">Show as a table</summary>
        <table className="stack"><thead><tr><th>Quarter</th><th className="n">Conservative</th><th className="n">Expected</th><th className="n">Ambitious</th></tr></thead>
          <tbody>{pts.map((p, i) => <tr key={i}><td data-l="Quarter">{i === 0 ? "Now" : qLabel(p.at)}</td><td data-l="Conservative" className="n">{full(p.low)}</td><td data-l="Expected" className="n">{full(p.mid)}</td><td data-l="Ambitious" className="n">{full(p.high)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
