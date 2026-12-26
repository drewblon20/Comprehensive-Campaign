import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { startCall } from "@/app/call-actions";
import { callsThisMonth, type CallPersona } from "@/lib/call-usage";
import { ANSWERERS, CALL_MINUTES, CALLS_PER_PERSON, LIGHT_CALLS, MOODS, OUTCOME_LABEL, SITUATIONS, callPlan, whoAnswers, type CallFeedback, type VoicemailFeedback } from "@/lib/coldcall";
import { videoEnabled } from "@/lib/tavus";

export const metadata = { title: "Cold-call practice" };

function Chips({ name, legend, items, wide = false }: { name: string; legend: string; items: readonly (readonly [string, string, string?])[]; wide?: boolean }) {
  return (
    <fieldset className={"field wide focuschips" + (wide ? "" : " tight")}>
      <legend>{legend}</legend>
      <label className="chip"><input type="radio" name={name} value="" defaultChecked /><span><b>Random</b>{wide && <span className="small muted">A surprise every time.</span>}</span></label>
      {items.map(([v, t, d]) => (
        <label key={v} className="chip"><input type="radio" name={name} value={v} /><span><b>{t}</b>{wide && d && <span className="small muted">{d}</span>}</span></label>
      ))}
    </fieldset>
  );
}

export default async function CallPractice({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const { error } = await searchParams;
  const on = videoEnabled();
  const m = await callsThisMonth(s.org.id, s.org.features);
  const plan = callPlan(s.org.features);
  const mine = await db.simSession.findMany({ where: { userId: s.user.id, mode: { in: ["call", "voicemail"] }, endedAt: { not: null } }, orderBy: { createdAt: "desc" }, take: 40, select: { id: true, mode: true, seat: true, score: true, persona: true, feedback: true, createdAt: true } });
  const calls = mine.filter((x) => x.mode === "call" && x.seat === "pro" && x.feedback);
  const fbs = calls.map((x) => x.feedback as unknown as CallFeedback);
  const booked = fbs.filter((f) => f.metrics?.outcome === "booked").length;
  const avg = fbs.length ? Math.round(fbs.reduce((n, f) => n + f.score, 0) / fbs.length) : null;
  const rated = [...mine].reverse().map((x) => (x.feedback as { comfort?: number } | null)?.comfort).filter((c): c is number => typeof c === "number");
  const beaten = new Map<string, [number, number]>();
  for (const f of fbs) for (const b of f.metrics?.brushoffs ?? []) {
    const k = b.said.toLowerCase();
    const [ok, n] = beaten.get(k) ?? [0, 0];
    beaten.set(k, [ok + (b.handled ? 1 : 0), n + 1]);
  }
  const pct = Math.min(100, Math.round((m.used / m.pool) * 100));

  return (
    <main className="band">
      <div className="wrap">
        <p className="small"><Link href="/simulator">Practice</Link> / Cold calls</p>
        <div className="vh">
          <div>
            <h1>Cold-call practice</h1>
            <p className="muted">Call a donor to book a visit. The phone rings, then the donor, their spouse, their assistant or their voicemail picks up. Voice only, {CALL_MINUTES} minutes at most, scored out of 100 when you hang up. Use headphones for the clearest sound.</p>
          </div>
        </div>

        {error && <p className="msg" role="alert">{error.slice(0, 300)}</p>}
        <section className="panel" aria-labelledby="al" style={{ marginBottom: 24 }}>
          <div className="vh"><h2 id="al">Your team&apos;s calls this month</h2><b>{m.used} of {m.pool}</b></div>
          <span className="callbar" aria-hidden="true"><i className={m.state === "ok" ? "" : "low"} style={{ width: `${pct}%` }} /></span>
          <p className="small muted">{CALLS_PER_PERSON[plan]} practice calls per person each month on your plan ({LIGHT_CALLS} for campus askers and board members), shared across your team. Voicemail drills don&apos;t count. {m.state === "warn" ? "Your team has used 80% of this month's calls." : m.state === "out" ? "Your team has used every call this month; voicemail drills still work." : "Calls reset on the 1st."}</p>
        </section>

        {calls.length > 0 && (
          <section className="panel" aria-labelledby="st" style={{ marginBottom: 24 }}>
            <h2 id="st">How your calls are going</h2>
            <div className="kpis">
              <div><b>{calls.length}</b><span>calls made</span></div>
              <div><b>{Math.round((booked / calls.length) * 100)}%</b><span>booked a visit</span></div>
              <div><b>{avg}</b><span>average score</span></div>
              <div><b>{rated.length ? `${rated[0]} → ${rated.at(-1)}` : "–"}</b><span>comfort, first call to latest (1–5)</span></div>
            </div>
            {beaten.size > 0 && (
              <p className="small">Brush-offs: {[...beaten.entries()].slice(0, 6).map(([k, [ok, n]]) => `"${k}" ${ok}/${n}`).join(" · ")}</p>
            )}
          </section>
        )}

        {!on ? (
          <p className="panel">Phone practice turns on when the voice service is connected.</p>
        ) : (
          <section className="panel" aria-labelledby="nc" style={{ marginBottom: 24 }}>
            <h2 id="nc">Make a call</h2>
            <ActionForm action={startCall} submitLabel="Get the call ready" className="form">
              <fieldset className="field wide focuschips">
                <legend>Who&apos;s calling</legend>
                <label className="chip"><input type="radio" name="seat" value="pro" defaultChecked /><span><b>You call</b><span className="small muted">You make the call and get scored.</span></span></label>
                <label className="chip"><input type="radio" name="seat" value="donor" /><span><b>Hear a model call</b><span className="small muted">An AI officer from your school calls you; you play whoever answers. Not scored.</span></span></label>
              </fieldset>
              <Chips name="answerer" legend="Who picks up" items={ANSWERERS} wide />
              <Chips name="situation" legend="The donor" items={SITUATIONS} wide />
              <Chips name="mood" legend="Their mood" items={MOODS.map(([v, t]) => [v, t] as const)} />
              <Chips name="difficulty" legend="Difficulty" items={[["easy", "Easy", "Patient; rarely hangs up."], ["realistic", "Realistic", "Hangs up if you ramble or stumble."], ["tough", "Tough", "Little patience; hangs up fast."]] as const} wide />
            </ActionForm>
          </section>
        )}

        {mine.length > 0 && (
          <section className="panel" aria-labelledby="rc">
            <h2 id="rc">Your recent calls</h2>
            <p className="small"><Link href="/progress/history?type=call">See every call in your practice history</Link></p>
            <ul className="mlist">
              {mine.slice(0, 12).map((x) => {
                const p = x.persona as unknown as CallPersona;
                const f = x.feedback as unknown as (CallFeedback | VoicemailFeedback | null);
                const what = x.seat === "donor" ? "Model call (you answered)" : x.mode === "voicemail" ? "Voicemail drill" : f && f.kind === "call" ? OUTCOME_LABEL[f.metrics.outcome] : "Call";
                return (
                  <li key={x.id}>
                    <Link href={`/simulator/call/${x.id}`}>{p.call ? whoAnswers(p, p.call) : p.name}</Link> · {what}{p.call ? ` · ${p.call.difficulty}` : ""}{x.score !== null && x.seat === "pro" ? ` · ${x.score}/100` : ""} <span className="small muted">{x.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
