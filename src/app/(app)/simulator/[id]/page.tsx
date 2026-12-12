import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { meetingOver, PERSONALITIES, PURPOSES, type Feedback, type Line, type Persona } from "@/lib/simulator";
import { endSim, practiceAgain, startVideoMeeting, videoMinutesUsed } from "@/app/sim-actions";
import { VIDEO_CALL_MINUTES, VIDEO_ORG_MINUTES, videoEnabled } from "@/lib/tavus";
import { initials, firstName } from "@/lib/format";
import { Chat } from "./Chat";
import { VideoTimer } from "./VideoTimer";
import { VideoCall } from "./VideoCall";
import { Scoring } from "./Scoring";

export const metadata = { title: "Practice meeting" };

export default async function SimRoom({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ video?: string; scoring?: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const { id } = await params;
  const sim = await db.simSession.findFirst({ where: { id, userId: s.user.id } });
  if (!sim) notFound();
  const p = sim.persona as Persona;
  const lines = sim.transcript as Line[];
  const fb = sim.feedback as Feedback | null;
  const { video, scoring } = await searchParams;
  const canVideo = videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO");
  const minutesLeft = canVideo ? Math.max(0, VIDEO_ORG_MINUTES - (await videoMinutesUsed(s.org.id))) : 0;
  const live = Boolean(sim.videoUrl && !sim.endedAt && !sim.videoEnd);
  const purpose = PURPOSES.find((x) => x[0] === p.purpose)?.[1];
  return (
    <main className="band">
      <div className="wrap">
        <p className="small"><Link href="/simulator">← Simulator</Link></p>
        <div className="vh">
          <div>
            <h1>Meeting with {p.name}</h1>
            <p className="muted">{purpose}{p.askAmount ? ` · ask about $${p.askAmount.toLocaleString("en-US")}` : ""}{p.designation ? ` for ${p.designation.charAt(0).toLowerCase() + p.designation.slice(1)}` : ""} · {p.difficulty} · {sim.engine === "ai" ? "AI donor" : "practice donor"}</p>
          </div>
        </div>
        {live && (
          <section className="vroom" aria-label={`Video meeting with ${p.name}`}>
            <VideoCall url={sim.videoUrl!} donor={p.name} role={p.occupation} you={s.user.name || "You"} />
            <div className="vbar">
              {sim.videoStart && <VideoTimer start={sim.videoStart.toISOString()} minutes={VIDEO_CALL_MINUTES} />}
              <form action={endSim}>
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn" type="submit">End the meeting and get feedback</button>
              </form>
            </div>
            <p className="small muted">Talk to {firstName(p.name)} as you would across a table. Your browser will ask for your camera and microphone the first time. Headphones give the clearest conversation: without them, the donor can hear itself and pause. After you speak, give {firstName(p.name)} a second or two to answer.</p>
          </section>
        )}
        <div className="simgrid">
          <aside className="panel simside">
            {!live && <div className="simavatar" aria-hidden="true"><span>{initials(p.name)}</span></div>}
            {!sim.endedAt && !live && (canVideo ? (
              sim.videoEnd ? <p className="small muted center">The video call has ended. End the meeting to get your feedback.</p> : (
              <form action={startVideoMeeting} className="center">
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn sm" type="submit" disabled={minutesLeft < 1}>Meet {firstName(p.name)} on video</button>
                <p className="small muted">Up to {VIDEO_CALL_MINUTES} minutes. {minutesLeft} video minutes left for your organization this month.</p>
                {video === "limit" && <p className="small msg err">Your organization has used this month&apos;s video minutes.</p>}
                {video === "error" && <p className="small msg err">The video donor couldn&apos;t start. Use the text conversation, or try again in a minute.</p>}
                {video === "busy" && <p className="small msg err">Another video practice meeting is running right now, and the video donor can hold one meeting at a time. Try again in a few minutes, or practice by text.</p>}
              </form>)
            ) : (
              <p className="small muted center">Video practice with a talking donor is available on request. Until then, the donor can speak aloud with your browser&apos;s voice.</p>
            ))}
            <h2 className="teamh"{...(live ? { style: { marginTop: 0 } } : {})}>Your brief</h2>
            <dl className="brief-dl small">
              {p.age && <><dt>Age</dt><dd>{p.age}{p.gender ? ` · ${p.gender}` : ""}</dd></>}
              {p.location && <><dt>Lives in</dt><dd>{p.location}</dd></>}
              {p.occupation && <><dt>Work</dt><dd>{p.occupation}</dd></>}
              {p.connection && <><dt>Connection</dt><dd>{p.connection}</dd></>}
              {p.givingHistory && <><dt>Giving</dt><dd>{p.givingHistory}</dd></>}
              {p.interactions && <><dt>History with you</dt><dd>{p.interactions}</dd></>}
              <dt>Personality</dt><dd>{PERSONALITIES.find((x) => x[0] === p.personality)?.[1]}</dd>
            </dl>
            <p className="small muted">Their interests, finances and concerns are for you to discover.</p>
            <p className="small muted privacy"><b>Who sees this:</b> only you see this conversation. Your managers see your score and skill areas, not what was said.{sim.videoId ? " The video call isn't recorded: the video service sends a written transcript for your debrief, and we ask it to delete its copy once we have it." : ""}</p>
          </aside>
          <section>
            {!sim.endedAt && sim.videoId && (scoring || sim.videoEnd) ? (
              <>
                <Scoring id={sim.id} />
                {lines.length > 0 && <div className="panel chatlog">{lines.map((l, i) => <p key={i} className={"bubble " + l.role}><b>{l.role === "you" ? "You" : firstName(p.name)}:</b> {l.text}</p>)}</div>}
              </>
            ) : sim.endedAt ? (
              <>
                {fb && (
                  <div className="panel" style={{ marginBottom: 16 }}>
                    <div className="vh"><h2>Debrief</h2><span className="score">{fb.score}<small>/100</small></span></div>
                    <p>{fb.summary}</p>
                    <table className="stack">
                      <tbody>{fb.categories.map((c) => <tr key={c.name}><td data-l="Area"><b>{c.name}</b><br /><span className="small muted">{c.note}</span></td><td className="n" data-l="Score">{c.score}/10</td></tr>)}</tbody>
                    </table>
                    <div className="grid2" style={{ marginTop: 12, gridTemplateColumns: "1fr 1fr" }}>
                      <div><h3 className="teamh">What worked</h3><ul className="brief">{fb.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>
                      <div><h3 className="teamh">Work on</h3><ul className="brief">{fb.improve.map((x) => <li key={x}>{x}</li>)}</ul></div>
                    </div>
                    <p className="small"><b>A line to try:</b> {fb.betterLine}</p>
                    <form action={practiceAgain}><input type="hidden" name="id" value={sim.id} /><button className="btn sm" type="submit">Practice this donor again</button></form>
                  </div>
                )}
                <div className="panel chatlog">{lines.map((l, i) => <p key={i} className={"bubble " + l.role}><b>{l.role === "you" ? "You" : firstName(p.name)}:</b> {l.text}</p>)}</div>
              </>
            ) : live ? (
              <details className="panel vtype">
                <summary>Type to {firstName(p.name)} instead</summary>
                <p className="small muted">For a quiet room. Typed lines are scored with the call.</p>
                <Chat id={sim.id} donor={p.name} initial={lines} initialOver={meetingOver(lines)} />
              </details>
            ) : (
              <>
                <Chat id={sim.id} donor={p.name} initial={lines} initialOver={meetingOver(lines)} />
                <form action={endSim} style={{ marginTop: 12 }}>
                  <input type="hidden" name="id" value={sim.id} />
                  <button className="btn ghost" type="submit">End the meeting and get feedback</button>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
