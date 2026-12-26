import { DISCOVERY_TARGET, PLAN, TYPICAL_MINUTES } from "@/lib/meeting-plan";
import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { aiEnabled } from "@/lib/ai";
import { PERSONALITIES, PRESETS, PURPOSES, donorLabel, institutional, kindOf, type Persona } from "@/lib/simulator";
import { DonorTypeFields } from "./DonorTypeFields";
import { buildDonor, loadKnowledge, startOfficer, startPreset, startPresetVideo, surpriseDonor } from "@/app/sim-actions";
import { knowledgeGaps } from "@/lib/officer";
import { canManageTeam } from "@/lib/permissions";
import { PendingButton } from "@/components/PendingButton";
import { AGE_BANDS } from "@/lib/random-donor";
import { VIDEO_CALL_MINUTES, videoEnabled } from "@/lib/tavus";
import { skillScores, type Fb } from "@/lib/coach";

/** The four kinds of meeting people most want to see done well, shown first. */
const FOCUS: [string, string, string][] = [
  ["cultivation", "Engagement", "Reconnect, learn what they care about and invite them closer. No ask."],
  ["stewardship", "Stewardship", "Thank them and show what their gift has done. No ask."],
  ["ask", "Major giving", "Discovery, then a specific ask tied to a priority."],
  ["planned", "Planned giving", "A gentle conversation about legacy and their estate plans."],
];

export const metadata = { title: "Donor simulator" };

export default async function Simulator() {
  const s = await requireFeature("SIMULATOR");
  const past = await db.simSession.findMany({ where: { orgId: s.org.id, mode: "meeting", OR: [{ userId: s.user.id }, { partnerId: s.user.id }] }, orderBy: { createdAt: "desc" }, take: 15, select: { id: true, persona: true, score: true, createdAt: true, endedAt: true, seat: true, userId: true, partnerId: true, user: { select: { name: true } }, partner: { select: { name: true } } } });
  const invites = await db.simSession.findMany({ where: { orgId: s.org.id, partnerId: s.user.id, endedAt: null, createdAt: { gte: new Date(Date.now() - 2 * 86_400_000) } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, persona: true, user: { select: { name: true } } } });
  const ai = aiEnabled();
  const scored = await db.simSession.findMany({ where: { userId: s.user.id, mode: "meeting", score: { not: null } }, orderBy: { createdAt: "desc" }, take: 20, select: { feedback: true } });
  const skills = skillScores(scored.map((x) => x.feedback as Fb | null));
  const video = videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO");
  const know = await loadKnowledge(s.org.id);
  const gaps = knowledgeGaps(know);
  const seatsOn = video || ai;
  const admin = canManageTeam(s.role);
  const videoBox = video && (
    <label className="check"><input type="checkbox" name="video" defaultChecked /> Meet on video ({VIDEO_CALL_MINUTES} minutes, face to face with the donor; not recorded)</label>
  );
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Donor meeting simulator</h1>
            <p className="muted">Practise with an individual donor, a corporate partner or a foundation. Build any donor (their age, where they live, what they&apos;ve given, every past interaction, what this conversation is for) and practise the meeting. Type or speak; the donor answers, and you get a scored debrief at the end. Your conversations are private to you; managers see scores and skill areas. {ai ? "An AI plays the donor and coaches you." : "The built-in practice donor plays the part; an AI donor turns on when your administrator adds a key."}</p>
          </div>
        </div>

        <details className="panel plan10" style={{ marginBottom: 24 }}>
          <summary>Meeting standards: a typical donor visit and the 10-minute practice (how it&apos;s scored)</summary>
          <div className="tablewrap"><table className="plantable">
            <thead><tr><th>Stage</th><th>Typical donor visit ({TYPICAL_MINUTES} min)</th><th>10-minute practice (scored)</th></tr></thead>
            <tbody>{PLAN.map((x) => <tr key={x.stage}><td data-l="Stage"><b>{x.stage}</b></td><td data-l={`Typical (${TYPICAL_MINUTES} min)`}>{x.typical}</td><td data-l="10-minute practice">Minute {x.from}–{x.to}: {x.done}.</td></tr>)}</tbody>
          </table></div>
          <p className="small muted">Ready to ask when they&apos;ve told you what they care about, you&apos;ve said it back and they agreed, and they&apos;ve leaned in or asked how it works. Not yet if you&apos;ve asked fewer than {DISCOVERY_TARGET} questions or a concern is still open.</p>
        </details>

        {invites.length > 0 && (
          <section className="panel" aria-labelledby="inv" style={{ marginBottom: 24, borderLeft: "4px solid var(--gold)" }}>
            <h2 id="inv">A colleague invited you into a meeting</h2>
            <ul className="mlist">
              {invites.map((m) => (
                <li key={m.id}><b>{m.user.name}</b> asked you to join their meeting with <b>{donorLabel(m.persona as Persona)}</b>. <Link className="btn sm" href={`/simulator/${m.id}`}>Join the meeting</Link></li>
              ))}
            </ul>
          </section>
        )}

        {skills.length > 0 && (
          <section className="panel" aria-labelledby="sk" style={{ marginBottom: 24 }}>
            <div className="vh"><h2 id="sk">Your skills across {scored.length} practice {scored.length === 1 ? "session" : "sessions"}</h2><Link href={`/simulator/drill?skill=${encodeURIComponent(skills[0].skill)}`} className="btn sm">Drill your weakest: {skills[0].skill}</Link></div>
            <div className="skillbars">
              {[...skills].reverse().map((k) => <div key={k.skill}><span>{k.skill}</span><span className="bar"><i className={k.score < 60 ? "low" : ""} style={{ width: `${k.score}%` }} /></span><b>{k.score}</b></div>)}
            </div>
          </section>
        )}

        {videoEnabled() && (
          <section className="panel callcard" aria-labelledby="cc" style={{ marginBottom: 24 }}>
            <div className="vh">
              <div>
                <h2 id="cc">Cold-call practice</h2>
                <p className="small muted">Pick up the phone and book the visit. It rings, then the donor, their spouse, their assistant or voicemail answers. Voice only, five minutes at most, scored out of 100.</p>
              </div>
              <Link className="btn" href="/simulator/call">Practice a call</Link>
            </div>
          </section>
        )}
        {video && (
          <section className="panel" aria-labelledby="sg" style={{ marginBottom: 24 }}>
            <div className="vh">
              <div>
                <h2 id="sg">Strategist</h2>
                <p className="small muted">A video session with a senior advancement strategist who knows the profession and your institution. Bring a real situation and leave with a plan.</p>
              </div>
              <Link className="btn ghost" href="/strategist">Talk it through</Link>
            </div>
          </section>
        )}

        <section className="panel surprise" aria-labelledby="sp" style={{ marginBottom: 24 }}>
          <h2 id="sp">Surprise me</h2>
          <p className="small muted">A new donor every time: name, age, career, giving record, what they care about and what worries them, all fitting together. Choose anything you want to practise; leave the rest on Any.</p>
          <ActionForm action={surpriseDonor} submitLabel={video ? "Meet a random donor" : "Start with a random donor"} className="form surprisef">
            <Field id="s_gender" name="gender" label="Donor" type="select" options={[["", "Any"], ["woman", "Woman"], ["man", "Man"]]} />
            <Field id="s_age" name="age" label="Age" type="select" options={[["", "Any"], ...AGE_BANDS.map(([v, t]) => [v, t] as [string, string])]} />
            <Field id="s_personality" name="personality" label="Personality" type="select" options={[["", "Any"], ...PERSONALITIES.map(([v, t]) => [v, t] as [string, string])]} />
            <Field id="s_purpose" name="purpose" label="Stage of the gift" type="select" options={[["", "Any"], ...PURPOSES.map(([v, t]) => [v, t] as [string, string])]} />
            <Field id="s_difficulty" name="difficulty" label="Difficulty" type="select" options={[["", "Any"], ["easy", "Easy"], ["realistic", "Realistic"], ["tough", "Tough"]]} />
            {videoBox}
          </ActionForm>
        </section>

        {seatsOn && (
          <section className="panel seats" aria-labelledby="sw" style={{ marginBottom: 24 }}>
            <h2 id="sw">Switch seats: you play the donor</h2>
            <p className="small muted">Hear how a strong meeting sounds. You play the donor; an AI development officer from {know.orgName} runs the meeting using your case for support, talking points, campaign and your own courses, so it speaks about {know.orgName} the way your staff are taught to. Afterwards, every line the officer said is labelled with what it did and why it works. Nothing is scored.</p>
            {gaps.length > 0 && (
              <p className="small msg">The officer only knows what your organization has written down, and it&apos;s missing {gaps.join(", ")}. Without them the officer stays general and offers to follow up.{admin ? <> <Link href="/settings#officer">Add them in Settings</Link>.</> : " Ask an administrator to add them in Settings."}</p>
            )}
            <ActionForm action={startOfficer} submitLabel={video ? "Meet the officer on video" : "Meet the officer"} className="form">
              <Field id="o_play" name="play" label="You'll play" type="select" options={[["me", "Yourself, a prospective donor"], ...PRESETS.filter((p) => kindOf(p.p) !== "couple").map((p) => [p.key, `${p.p.name}: ${p.label}`] as [string, string])]} />
              <fieldset className="field wide focuschips">
                <legend>What the officer is there to do</legend>
                {FOCUS.map(([v, t, d], i) => (
                  <label key={v} className="chip">
                    <input type="radio" name="purpose" value={v} defaultChecked={i === 0} />
                    <span><b>{t}</b><span className="small muted">{d}</span></span>
                  </label>
                ))}
                <details className="small">
                  <summary>More meeting goals</summary>
                  {PURPOSES.filter(([v]) => !FOCUS.some((f) => f[0] === v)).map(([v, t]) => (
                    <label key={v} className="chip"><input type="radio" name="purpose" value={v} /><span>{t}</span></label>
                  ))}
                </details>
              </fieldset>
              <Field id="o_conn" name="connection" label={`Your connection to ${know.orgName}`} wide hint="Optional. For example: a 1998 business graduate who gives to scholarships, or a parent of a current student." />
              <Field id="o_priority" name="priority" label="Priority to discuss" type="select" options={[["", know.priorities.length ? "Officer chooses from what you share" : "No priorities set up yet"], ...know.priorities.map((p) => [p.name, p.name] as [string, string])]} />
              <Field id="o_ask" name="askAmount" label="Ask amount, if it's an ask ($)" hint="Leave blank to use the donor's" />
              <Field id="o_officer" name="officer" label="Officer" type="select" options={[["", "Any"], ["woman", "Woman"], ["man", "Man"]]} />
              {video && ai ? <Field id="o_how" name="how" label="Meet" type="select" options={[["video", `On video (${VIDEO_CALL_MINUTES} minutes)`], ["text", "By text"]]} /> : <input type="hidden" name="how" value={video ? "video" : "text"} />}
            </ActionForm>
          </section>
        )}

        <section aria-labelledby="qs" style={{ marginBottom: 24 }}>
          <h2 id="qs" className="teamh">Start with a ready-made donor</h2>
          <div className="cards">
            {PRESETS.map((p) => (
              <form key={p.key} action={startPreset} className="card">
                <input type="hidden" name="preset" value={p.key} />
                <h3>{p.label}</h3>
                <p className="small muted">{kindOf(p.p) === "couple" ? `${donorLabel(p.p)} · together` : institutional(p.p) ? `${p.p.name}, ${p.p.occupation} · ${p.p.orgName}` : `${p.p.name}, ${p.p.age}`} · {p.p.location}<br />{p.p.connection}</p>
                <p className="small">Goal: {PURPOSES.find((x) => x[0] === p.p.purpose)?.[1]} · {p.p.difficulty}</p>
                <div className="row">
                  <PendingButton className="btn sm" pendingText="Starting…">Practice</PendingButton>
                  {video && kindOf(p.p) !== "couple" && <PendingButton className="btn sm ghost" formAction={startPresetVideo} pendingText="Starting video…">On video</PendingButton>}
                </div>
              </form>
            ))}
          </div>
        </section>

        <div className="grid2">
          <section className="panel" aria-labelledby="bd">
            <h2 id="bd">Build a donor</h2>
            <ActionForm action={buildDonor} submitLabel="Start the meeting">
              <DonorTypeFields />
              <Field name="name" label="Name of the person you're meeting" required />
              <Field name="gender" label="Donor is a" type="select" options={[["", "Not specified"], ["woman", "Woman"], ["man", "Man"]]} />
              <Field name="age" label="Age" type="number" />
              <Field name="location" label="Where they live" />
              <Field name="occupation" label="Occupation or background" />
              <Field name="connection" label="Connection to your organization" wide hint="Alumni class, parent, grateful patient, former board member…" />
              <Field name="givingHistory" label="Previous giving" wide hint="For example: $1,000 a year to the annual fund for 12 years" />
              <Field name="largestGift" label="Largest gift ($)" />
              <Field name="capacity" label="Capacity (what research suggests)" hint="Private to the donor; shapes how they respond" />
              <Field name="interactions" label="Previous interactions" type="textarea" wide hint="Events, visits, complaints, who they know here" />
              <Field name="interests" label="What they care about" wide />
              <Field name="family" label="Family" />
              <Field name="objections" label="Concerns or likely objections" wide />
              <Field name="purpose" label="This conversation is for" type="select" options={PURPOSES.map(([v, t]) => [v, t])} />
              <Field name="askAmount" label="Ask amount, if any ($)" />
              <Field name="designation" label="What the gift would support" wide />
              <Field name="personality" label="Personality" type="select" options={PERSONALITIES.map(([v, t]) => [v, t])} />
              <Field name="difficulty" label="Difficulty" type="select" defaultValue="realistic" options={[["easy", "Easy"], ["realistic", "Realistic"], ["tough", "Tough"]]} />
              {videoBox}
            </ActionForm>
          </section>
          <section className="panel" aria-labelledby="ps">
            <h2 id="ps">Your practice meetings</h2>
            {past.length ? (
              <ul className="mlist">
                {past.map((x) => {
                  const p = x.persona as Persona;
                  return (
                    <li key={x.id}>
                      <Link href={`/simulator/${x.id}`}><b>{donorLabel(p)}</b></Link> <span className="small muted">· {PURPOSES.find((q) => q[0] === p.purpose)?.[1]}{x.partnerId ? ` · with ${(x.userId === s.user.id ? x.partner?.name : x.user.name) ?? "a colleague"}` : ""} · {x.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                      <span className={"tag" + (x.score != null && x.score >= 75 ? " ok" : "")} style={{ marginLeft: 6 }}>{x.seat === "donor" ? (x.endedAt ? "Officer demo" : "Officer demo, in progress") : x.endedAt ? `${x.score ?? "–"}/100` : "In progress"}</span>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="muted">None yet. Pick a donor and start.</p>}
            <p className="small muted" style={{ marginTop: 16 }}><Link href="/progress/history?type=meeting">See your full practice history</Link>. Tip: practise the same donor at a harder difficulty after you score 75 or more. Voice works in Chrome, Edge and Safari: press the microphone and talk. To practise as a team, start a meeting and invite a colleague from inside it.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
