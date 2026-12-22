import Link from "next/link";
import { PERSONALITIES, PURPOSES, institutional, type Line, type Persona } from "@/lib/simulator";
import { knowledgeGaps, type OfficerReview } from "@/lib/officer";
import { endSim, practiceAgain, rateOfficer, startVideoMeeting } from "@/app/sim-actions";
import { VIDEO_CALL_MINUTES, dedupeLines } from "@/lib/tavus";
import { firstName } from "@/lib/format";
import { Chat } from "./Chat";
import { VideoTimer } from "./VideoTimer";
import { VideoCall } from "./VideoCall";
import { Scoring } from "./Scoring";

type Sim = { id: string; persona: unknown; transcript: unknown; feedback: unknown; endedAt: Date | null; videoId: string | null; videoUrl: string | null; videoStart: Date | null; videoEnd: Date | null; engine: string };

/** "Switch seats": you play the donor, and an AI development officer runs the meeting so you can hear how it's done. */
export function OfficerRoom({ sim, me, canVideo, minutesLeft, video, scoring }: { sim: Sim; me: string; canVideo: boolean; minutesLeft: number; video?: string; scoring?: string }) {
  const p = sim.persona as Persona;
  const o = p.officer!;
  const lines = dedupeLines(sim.transcript as Line[]);
  const rv = sim.feedback as OfficerReview | null;
  const live = Boolean(sim.videoUrl && !sim.endedAt && !sim.videoEnd);
  const purpose = PURPOSES.find((x) => x[0] === p.purpose)?.[1];
  const of = firstName(o.name);
  const gaps = knowledgeGaps(o.knowledge);
  const tagsAt = new Map((rv?.lines ?? []).map((x) => [x.i, x.tags]));
  const bubble = (l: Line, i: number, notes: boolean) => (
    <div key={i} className={"bubble " + (l.role === "you" ? "you" : "donor")}>
      <b>{l.role === "you" ? `You (${firstName(p.name)})` : of}:</b> {l.text}
      {notes && l.role === "donor" && (tagsAt.get(i)?.length ?? 0) > 0 && (
        <ul className="otags">{tagsAt.get(i)!.map((t) => <li key={t.tag} title={t.why}><b>{t.tag}</b> <span>{t.why}</span></li>)}</ul>
      )}
    </div>
  );
  return (
    <main className="band">
      <div className="wrap">
        <p className="small"><Link href="/simulator">← Simulator</Link></p>
        <div className="vh">
          <div>
            <h1>You&apos;re {p.name}. {o.name} leads the meeting.</h1>
            <p className="muted">Switch seats · {purpose}{p.askAmount && (p.purpose === "ask" || p.purpose === "upgrade") ? ` · ask about $${p.askAmount.toLocaleString("en-US")}` : ""}{p.designation ? ` for ${p.designation}` : ""} · {o.name}, development officer at {o.knowledge.orgName}</p>
          </div>
        </div>
        {live && (
          <section className="vroom" aria-label={`Video meeting with ${o.name}`}>
            <VideoCall url={sim.videoUrl!} donor={o.name} role={`Development officer, ${o.knowledge.orgName}`} you={me || "You"} />
            <div className="vbar">
              {sim.videoStart && <VideoTimer start={sim.videoStart.toISOString()} minutes={VIDEO_CALL_MINUTES} />}
              <form action={endSim}>
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn" type="submit">End the meeting and see how it was done</button>
              </form>
            </div>
            <p className="small muted">Be {firstName(p.name)}: answer the way they would, and raise their concerns when it feels natural. Notice how {of} opens, which questions come next, and when (and how) the ask comes. Headphones give the clearest conversation.</p>
          </section>
        )}
        <div className="simgrid">
          <aside className="panel simside">
            {!sim.endedAt && !live && (canVideo ? (
              sim.videoEnd ? <p className="small muted center">The call has ended. End the meeting to see the walkthrough.</p> : (
              <form action={startVideoMeeting} className="center">
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn sm" type="submit" disabled={minutesLeft < 1}>Meet {of} on video</button>
                <p className="small muted">Up to {VIDEO_CALL_MINUTES} minutes. {minutesLeft} video minutes left for your organization this month.</p>
                {video === "limit" && <p className="small msg err">Your organization has used this month&apos;s video minutes.</p>}
                {video === "error" && <p className="small msg err">The video officer couldn&apos;t start. Try again in a minute.</p>}
                {video === "busy" && <p className="small msg err">Another video practice meeting is running right now, and video holds one meeting at a time. Try again in a few minutes.</p>}
              </form>)
            ) : null)}
            <h2 className="teamh"{...(live ? { style: { marginTop: 0 } } : {})}>Who you are</h2>
            <dl className="brief-dl small">
              {institutional(p) && p.orgName && <><dt>For</dt><dd>{p.orgName}</dd></>}
              {p.age && <><dt>Age</dt><dd>{p.age}</dd></>}
              {p.occupation && <><dt>{institutional(p) ? "Title" : "Work"}</dt><dd>{p.occupation}</dd></>}
              {p.connection && <><dt>Connection</dt><dd>{p.connection}</dd></>}
              {p.givingHistory && <><dt>Giving</dt><dd>{p.givingHistory}</dd></>}
              {p.capacity && <><dt>{institutional(p) ? "Budget" : "Finances"}</dt><dd>{p.capacity}</dd></>}
              {p.interests && <><dt>You care about</dt><dd>{p.interests}</dd></>}
              {p.family && <><dt>Family</dt><dd>{p.family}</dd></>}
              {p.objections && <><dt>Your concerns</dt><dd>{p.objections}</dd></>}
              <dt>Play it</dt><dd>{PERSONALITIES.find((x) => x[0] === p.personality)?.[1]}</dd>
            </dl>
            <p className="small muted">{of} only knows what your organization&apos;s file says: your name, connection, giving and past visits. The rest is for {of} to discover.</p>
            {gaps.length > 0 && <p className="small muted"><b>What {of} knew about {o.knowledge.orgName}:</b> it&apos;s missing {gaps.join(", ")}, so parts of the conversation may sound general. Administrators can add these under Campaign site.</p>}
            <p className="small muted privacy"><b>Who sees this:</b> only you. Nothing is scored.</p>
          </aside>
          <section>
            {!sim.endedAt && sim.videoId && (scoring || sim.videoEnd) ? (
              <Scoring id={sim.id} />
            ) : sim.endedAt ? (
              <>
                {rv && (
                  <div className="panel" style={{ marginBottom: 16 }}>
                    <h2>How {of} ran the meeting</h2>
                    <p>{of} spoke {Math.round(rv.share * 100)}% of the words{rv.questionsBeforeAsk !== null ? ` and asked ${rv.questionsBeforeAsk} open ${rv.questionsBeforeAsk === 1 ? "question" : "questions"} before the ask` : ""}. Each of {of}&apos;s lines below is labelled with what it did and why it works.</p>
                    {rv.moments.length > 0 && <><h3 className="teamh">Moments to notice</h3><ul className="brief">{rv.moments.map((m) => <li key={m}>{m}</li>)}</ul></>}
                    {rv.felt ? (
                      <p className="small"><b>You rated how it felt to be the donor:</b> {rv.felt.rating}/5{rv.felt.note ? `: ${rv.felt.note}` : ""}</p>
                    ) : (
                      <form action={rateOfficer} className="teamcard small">
                        <input type="hidden" name="id" value={sim.id} />
                        <b>How did it feel to be the donor?</b>
                        <div className="ratepick" role="radiogroup" aria-label="How it felt, 1 pushed to 5 heard">
                          <span className="muted">Pushed</span>
                          {[1, 2, 3, 4, 5].map((n) => <label key={n}><input type="radio" name="rating" value={n} required /> {n}</label>)}
                          <span className="muted">Heard</span>
                        </div>
                        <label htmlFor="note" className="sr">What stood out</label>
                        <input id="note" name="note" placeholder="What stood out, or what you'd say differently (optional)" style={{ width: "100%" }} />
                        <button className="btn sm" type="submit" style={{ marginTop: 6 }}>Save</button>
                      </form>
                    )}
                    <form action={practiceAgain}><input type="hidden" name="id" value={sim.id} /><button className="btn sm ghost" type="submit">Watch {of} again</button></form>
                  </div>
                )}
                <div className="panel chatlog">{lines.map((l, i) => bubble(l, i, true))}</div>
              </>
            ) : live ? (
              sim.engine === "ai" ? (
                <details className="panel vtype">
                  <summary>Type to {of} instead</summary>
                  <Chat id={sim.id} donor={o.name} initial={lines} me={me} live />
                </details>
              ) : null
            ) : sim.engine === "ai" ? (
              <>
                <Chat id={sim.id} donor={o.name} initial={lines} me={me} />
                <form action={endSim} style={{ marginTop: 12 }}>
                  <input type="hidden" name="id" value={sim.id} />
                  <button className="btn ghost" type="submit">End the meeting and see how it was done</button>
                </form>
              </>
            ) : (
              <div className="panel">
                <p>Meet {of} on video to start. Meeting by text turns on when your administrator adds the AI key.</p>
                {lines.length > 0 && <div className="chatlog">{lines.map((l, i) => bubble(l, i, false))}</div>}
                <form action={endSim} style={{ marginTop: 12 }}>
                  <input type="hidden" name="id" value={sim.id} />
                  <button className="btn ghost sm" type="submit">End the meeting</button>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
