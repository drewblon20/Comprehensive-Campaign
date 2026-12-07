import type { Evaluation, Track } from "@/lib/evaluate";

const usd = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })}M` : `$${Math.round(n).toLocaleString("en-US")}`);
export const askText = (t: Track) =>
  t.ask
    ? t.ask.low === t.ask.high ? usd(t.ask.low) : `${usd(t.ask.low)} to ${usd(t.ask.high)}`
    : t.key === "planned" ? "No dollar ask: a legacy conversation"
    : t.key === "future" ? "Not yet: build the relationship first"
    : "Not yet";

export function ScoreBar({ t }: { t: Pick<Track, "score" | "band"> }) {
  return (
    <span className={`evbar b-${t.band.replace(" ", "").toLowerCase()}`} title={`${t.score} of 100`}>
      <span className="fill" style={{ width: `${t.score}%` }} />
      <span className="lbl">{t.band} · {t.score}</span>
    </span>
  );
}

/** The four kinds of giving for one donor, with the best one first and a single next step for each. */
export function EvaluationView({ e, compact = false }: { e: Evaluation; compact?: boolean }) {
  const ordered = [e.primary, ...e.tracks.filter((t) => t.key !== e.primary.key)];
  return (
    <div className="evaluation">
      <div className="evbest">
        <span className="eyebrow">Best fit</span>
        <b>{e.primary.label}</b>
        <span className="small">{e.primary.next}</span>
      </div>
      <ol className="evtracks">
        {ordered.map((t) => (
          <li key={t.key} className={t.key === e.primary.key ? "on" : undefined}>
            <div className="evhead"><b>{t.label}</b><ScoreBar t={t} /></div>
            {!compact && <p className="small muted">{t.question}</p>}
            <ul className="evwhy">{t.why.map((w) => <li key={w}>{w}</li>)}</ul>
            <dl className="evfacts">
              <div><dt>Ask</dt><dd>{askText(t)}</dd></div>
              <div><dt>Gift type</dt><dd>{t.vehicle}</dd></div>
              {!compact && <div><dt>Who asks</dt><dd>{t.who}</dd></div>}
              <div><dt>Next step</dt><dd>{t.next}</dd></div>
            </dl>
          </li>
        ))}
      </ol>
      {e.flags.length > 0 && <p className="small">{e.flags.map((f) => <span key={f} className="tag">{f}</span>)}</p>}
      <p className="small muted">Capacity {usd(e.capacity)} ({e.capacitySource === "screening" ? "from wealth screening" : "estimated from their giving"}) · affinity {e.affinity} of 100. Scores use the giving history in your CRM: a guide for your judgment, not a replacement for it.</p>
    </div>
  );
}
