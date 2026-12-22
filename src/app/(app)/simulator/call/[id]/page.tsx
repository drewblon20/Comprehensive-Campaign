import Link from "next/link";
import { dedupeLines } from "@/lib/tavus";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import type { CallPersona } from "@/lib/call-usage";
import { DIFFICULTY_NOTE, CALLBACK_NUMBER, CALL_MINUTES, OUTCOME_LABEL, SITUATIONS, VOICEMAIL_SECONDS, whoAnswers, type CallFeedback, type VoicemailFeedback } from "@/lib/coldcall";
import type { Line } from "@/lib/simulator";
import { rateComfort, redialCall } from "@/app/call-actions";
import { PhoneCall } from "./PhoneCall";

export const metadata = { title: "Practice call" };

const mmss = (s: number | null) => (s === null ? "–" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

export default async function CallPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const { id } = await params;
  const sim = await db.simSession.findFirst({ where: { id, userId: s.user.id, mode: { in: ["call", "voicemail"] } } });
  if (!sim) notFound();
  const p = sim.persona as unknown as CallPersona;
  const c = p.call;
  const switched = sim.seat === "donor";
  const situation = SITUATIONS.find((x) => x[0] === c.situation)?.[1] ?? "";
  const lines = dedupeLines(sim.transcript as unknown as Line[]);

  if (!sim.endedAt) {
    // Rings: two to four (voicemail rings longer), fixed for this call.
    const rings = c.answerer === "voicemail" ? 4 : 2 + (sim.id.charCodeAt(sim.id.length - 1) % 3);
    return (
      <main className="band">
        <div className="wrap narrow">
          <p className="small"><Link href="/simulator/call">Cold calls</Link> / Practice call</p>
          {switched ? (
            <section className="panel" style={{ marginBottom: 16 }}>
              <h1>Hear a model call</h1>
              <p>{p.caller?.name} from {c.school} is calling. You play <b>{whoAnswers(p, c)}</b>{c.answerer === "voicemail" ? "" : `: ${c.mood === "busy" ? "you're busy" : c.mood === "skeptical" ? "you're wary of fundraising calls" : "you're friendly"}, and push back the way a real ${c.answerer === "donor" ? "donor" : c.answerer} would`}. Tap Call to let the phone ring, then answer.</p>
            </section>
          ) : (
            <section className="panel" style={{ marginBottom: 16 }}>
              <h1>Call {p.name}</h1>
              <p className="small muted">{situation}. Your goal: book a short visit. Don&apos;t ask for money on this call.</p>
              <p className={`diff diff-${c.difficulty}`}><b>Difficulty: {DIFFICULTY_NOTE[c.difficulty][0]}</b> · {c.mood === "busy" ? "Busy" : c.mood === "skeptical" ? "Skeptical" : "Friendly"}. {DIFFICULTY_NOTE[c.difficulty][1]}</p>
              <ul className="small">
                <li><b>Who they are:</b> {p.age ? `${p.age}, ` : ""}{p.occupation}, {p.location}</li>
                <li><b>Connection:</b> {p.connection}</li>
                <li><b>Giving:</b> {p.givingHistory}</li>
                <li><b>Cares about:</b> {p.interests}</li>
                {c.situation === "reengage" && <li><b>What you&apos;ve heard:</b> {p.interactions}</li>}
              </ul>
              <p className="small">If you reach voicemail, keep it under {VOICEMAIL_SECONDS} seconds and leave your number twice: <b>{CALLBACK_NUMBER}</b>.</p>
            </section>
          )}
          <PhoneCall id={sim.id} url={sim.videoUrl ?? ""} calling={p.name} answeredBy={whoAnswers(p, c)} voicemail={sim.mode === "voicemail"} minutes={CALL_MINUTES} vmSeconds={VOICEMAIL_SECONDS} rings={rings} />
        </div>
      </main>
    );
  }

  const fb = sim.feedback as unknown as (CallFeedback | VoicemailFeedback | null);
  return (
    <main className="band">
      <div className="wrap narrow">
        <p className="small"><Link href="/simulator/call">Cold calls</Link> / Debrief</p>
        <div className="vh">
          <div>
            <h1>{switched ? "Model call" : sim.mode === "voicemail" ? "Voicemail drill" : `Call with ${whoAnswers(p, c)}`}</h1>
            <p className="muted">{situation} · {c.difficulty} · {c.mood}{switched && p.caller ? ` · ${p.caller.name} called` : ""}</p>
          </div>
          {fb && <div className="bigscore"><b>{fb.score}</b><span>/100</span></div>}
        </div>

        {fb?.kind === "call" && (
          <section className="panel" style={{ marginBottom: 16 }}>
            <p><span className={`chip-${fb.metrics.outcome}`}>{OUTCOME_LABEL[fb.metrics.outcome]}</span> {fb.summary}</p>
            <div className="kpis">
              <div><b>{mmss(fb.metrics.reasonAt)}</b><span>until you said why you called</span></div>
              <div><b>{fb.metrics.talkShare}%</b><span>of the talking was you</span></div>
              <div><b>{fb.metrics.questions}</b><span>questions asked</span></div>
              <div><b>{fb.metrics.fillersPerMin}</b><span>filler words a minute</span></div>
              <div><b>{fb.metrics.asks ? mmss(fb.metrics.askAt) : "–"}</b><span>{fb.metrics.asks ? `asked for the visit (${fb.metrics.asks}×)` : "never asked for the visit"}</span></div>
              <div><b>{mmss(fb.metrics.seconds)}</b><span>call length</span></div>
            </div>
          </section>
        )}
        {fb?.kind === "voicemail" && <section className="panel" style={{ marginBottom: 16 }}><p>{fb.summary}</p></section>}

        {fb && (
          <section className="panel" style={{ marginBottom: 16 }}>
            <h2>Your score</h2>
            <div className="callcats">
              {fb.categories.map((x) => (
                <div key={x.name}>
                  <div className="vh"><b>{x.name}</b><span>{x.score}/{x.max}</span></div>
                  <span className="callbar" aria-hidden="true"><i className={x.score / x.max < 0.6 ? "low" : ""} style={{ width: `${Math.round((x.score / x.max) * 100)}%` }} /></span>
                  <p className="small muted">{x.note}</p>
                </div>
              ))}
            </div>
            {fb.kind === "call" && fb.metrics.brushoffs.length > 0 && (
              <>
                <h3>Brush-offs</h3>
                <ul className="small">{fb.metrics.brushoffs.map((b, i) => <li key={i}>&ldquo;{b.said}&rdquo;: {b.handled ? "handled" : "not handled yet"}</li>)}</ul>
              </>
            )}
            {fb.improve.length > 0 && <><h3>Work on next</h3><ul>{fb.improve.map((x) => <li key={x}>{x}</li>)}</ul></>}
            <h3>Try saying</h3>
            <p><i>{fb.betterLine}</i></p>
          </section>
        )}

        {fb && !switched && (
          <section className="panel" style={{ marginBottom: 16 }}>
            {typeof fb.comfort === "number" ? (
              <p className="small">You rated this call <b>{fb.comfort} of 5</b> for comfort.</p>
            ) : (
              <form action={rateComfort} className="form inline">
                <input type="hidden" name="id" value={sim.id} />
                <fieldset className="field focuschips tight">
                  <legend>How comfortable did that call feel?</legend>
                  {[1, 2, 3, 4, 5].map((n) => <label key={n} className="chip"><input type="radio" name="comfort" value={n} required /><span><b>{n}</b></span></label>)}
                </fieldset>
                <button className="btn sm" type="submit">Save</button>
                <p className="small muted">1 = very uncomfortable, 5 = completely at ease. Your comfort from your first call to your tenth shows on your progress.</p>
              </form>
            )}
          </section>
        )}

        <section className="panel" style={{ marginBottom: 16 }}>
          <h2>What was said</h2>
          {lines.length ? (
            <ol className="transcript">
              {lines.map((l, i) => <li key={i}><b>{l.role === "you" ? "You" : switched ? p.caller?.name ?? "Officer" : whoAnswers(p, c).split(",")[0]}:</b> {l.text}</li>)}
            </ol>
          ) : <p className="small muted">No words were captured on this call.</p>}
        </section>

        <div className="callbtns">
          <form action={redialCall}><input type="hidden" name="id" value={sim.id} /><button className="btn" type="submit">{switched ? "Hear it again" : `Call ${p.name.split(" ")[0]} again`}</button></form>
          <Link className="btn ghost" href="/simulator/call">New call</Link>
        </div>
      </div>
    </main>
  );
}
