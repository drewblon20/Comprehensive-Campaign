import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { PERSONALITIES, PURPOSES, type Feedback, type Line, type Persona } from "@/lib/simulator";
import { endSim, practiceAgain } from "@/app/sim-actions";
import { initials } from "@/lib/format";
import { Chat } from "./Chat";

export const metadata = { title: "Practice meeting" };

export default async function SimRoom({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const { id } = await params;
  const sim = await db.simSession.findFirst({ where: { id, userId: s.user.id } });
  if (!sim) notFound();
  const p = sim.persona as Persona;
  const lines = sim.transcript as Line[];
  const fb = sim.feedback as Feedback | null;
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
        <div className="simgrid">
          <aside className="panel simside">
            {/* Video avatar slot: when a Tavus or HeyGen interactive-avatar key is added, the donor's face and voice stream here. */}
            <div className="simavatar" aria-hidden="true"><span>{initials(p.name)}</span></div>
            <p className="small muted center">Video donor (Tavus or HeyGen) appears here when enabled. Until then, the donor speaks with your browser&apos;s voice.</p>
            <h2 className="teamh">Your brief</h2>
            <dl className="brief-dl small">
              {p.age && <><dt>Age</dt><dd>{p.age}</dd></>}
              {p.location && <><dt>Lives in</dt><dd>{p.location}</dd></>}
              {p.occupation && <><dt>Work</dt><dd>{p.occupation}</dd></>}
              {p.connection && <><dt>Connection</dt><dd>{p.connection}</dd></>}
              {p.givingHistory && <><dt>Giving</dt><dd>{p.givingHistory}</dd></>}
              {p.interactions && <><dt>History with you</dt><dd>{p.interactions}</dd></>}
              <dt>Personality</dt><dd>{PERSONALITIES.find((x) => x[0] === p.personality)?.[1]}</dd>
            </dl>
            <p className="small muted">Their interests, finances and concerns are for you to discover.</p>
          </aside>
          <section>
            {sim.endedAt ? (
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
                    <form action={practiceAgain}><input type="hidden" name="id" value={sim.id} /><button className="btn sm" type="submit">Practise this donor again</button></form>
                  </div>
                )}
                <div className="panel chatlog">{lines.map((l, i) => <p key={i} className={"bubble " + l.role}><b>{l.role === "you" ? "You" : p.name.split(" ")[0]}:</b> {l.text}</p>)}</div>
              </>
            ) : (
              <>
                <Chat id={sim.id} donor={p.name} initial={lines} />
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
