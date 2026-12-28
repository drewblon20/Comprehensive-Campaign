import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { meetingOver, PERSONALITIES, PURPOSES, donorLabel, institutional, kindOf, speakerName, type Feedback, type Line, type Persona } from "@/lib/simulator";
import { isStaff } from "@/lib/permissions";
import { PLAN, TYPICAL_MINUTES, coachTips } from "@/lib/meeting-plan";
import { endSim, inviteColleague, recordScreenShare, practiceAgain, practiceSkill, removeColleague, startVideoMeeting, videoMinutesAllowed, videoMinutesUsed } from "@/app/sim-actions";
import { VIDEO_CALL_MINUTES, VIDEO_ORG_MINUTES, videoEnabled, dedupeLines } from "@/lib/tavus";
import { initials, firstName } from "@/lib/format";
import { Chat } from "./Chat";
import { VideoTimer } from "./VideoTimer";
import { VideoCall } from "./VideoCall";
import { Scoring } from "./Scoring";
import { OfficerRoom } from "./OfficerRoom";
import { SKILL_LESSON, SKILL_MODULE, SKILL_VIDEO } from "@/lib/practice-insights";
import { DRILLS } from "@/lib/coach";
import { videosForSkill } from "@/lib/video-practice";
import { canReviewSims, EXPERT_CHECKS_ON } from "@/lib/review";
import { askForReview, reviewSim } from "@/app/practice-actions";
import { moduleOn } from "@/lib/content-server";
import { videoAllowed } from "@/lib/content";

/** For the weakest areas of a meeting: the lesson, video and drill that teach each one. */
async function learnFor(names: string[], content: string[]) {
  const out: { name: string; lesson?: { id: string; title: string }; video?: { id: string; title: string }; drill: boolean }[] = [];
  for (const name of names) {
    const n = SKILL_MODULE[name];
    const [ln, lt] = SKILL_LESSON[name] ?? [n, ""];
    const inModule = (m: number) => ({ course: { sort: 1000 + m, org: { isPlatform: true } } });
    const lesson = ln && moduleOn(content, ln)
      ? (lt ? await db.lesson.findFirst({ where: { ...inModule(ln), title: lt }, select: { id: true, title: true } }) : null) ??
        await db.lesson.findFirst({ where: inModule(ln), orderBy: { sort: "asc" }, select: { id: true, title: true } })
      : null;
    const best = SKILL_VIDEO[name];
    const nos = [...(best ? [best] : []), ...videosForSkill(name).filter((x) => x !== best)];
    const vids = nos.length && content.includes("guide:videos") ? await db.videoTraining.findMany({ where: { academyNo: { in: nos }, published: true }, orderBy: { academyNo: "asc" }, select: { id: true, title: true, category: true, academyNo: true } }) : [];
    const video = nos.map((no) => vids.find((v) => v.academyNo === no)).find((v) => v && videoAllowed(v.category, content));
    out.push({ name, lesson: lesson ?? undefined, video: video ? { id: video.id, title: video.title } : undefined, drill: Boolean(DRILLS[name]) });
  }
  return out;
}

/** A short search phrase per skill, for "More on this". */
const SKILL_SEARCH: Record<string, string> = {
  "Rapport and opening": "first meeting",
  "Discovery questions": "discovery questions",
  "Listening and reflecting": "listening",
  "Connecting to impact": "impact",
  "Purpose achieved": "ask",
  "Handling objections": "objections",
  "Clear next step": "next step",
};

export const metadata = { title: "Practice meeting" };

export default async function SimRoom({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ video?: string; scoring?: string; invited?: string }> }) {
  const s = await requireFeature("SIMULATOR");
  const { id } = await params;
  const reviewer = canReviewSims(s);
  const sim = await db.simSession.findFirst({
    where: { id, OR: [{ orgId: s.org.id, OR: [{ userId: s.user.id }, { partnerId: s.user.id }] }, ...(reviewer ? [{ reviewAsked: { not: null }, endedAt: { not: null }, ...(s.user.superAdmin ? {} : { orgId: s.org.id }) }] : [])] },
    include: { user: { select: { name: true } }, partner: { select: { name: true } }, reviews: { include: { reviewer: { select: { name: true } } }, orderBy: { createdAt: "asc" } } },
  });
  if (!sim) notFound();
  const mine = sim.userId === s.user.id || sim.partnerId === s.user.id;
  const p = sim.persona as Persona;
  const host = sim.userId === s.user.id;
  const me = s.user.name || s.user.email;
  const mate = host ? sim.partner?.name ?? "" : sim.user.name;
  const team = Boolean(sim.partnerId);
  const couple = kindOf(p) === "couple";
  const label = donorLabel(p);
  const short = couple ? label.replace(/ \S+$/, "") : firstName(p.name);
  const colleagues = host && !sim.endedAt && !team ? (await db.membership.findMany({ where: { orgId: s.org.id, userId: { not: s.user.id } }, include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } })).filter((m) => isStaff(m.role)) : [];
  const said = (l: Line) => speakerName(l, p.name, me);
  const lines = dedupeLines(sim.transcript as Line[]);
  const fb = sim.feedback as Feedback | null;
  const { video, scoring, invited } = await searchParams;
  const canVideo = videoEnabled() && s.org.features.includes("SIMULATOR_VIDEO");
  const minutesLeft = canVideo ? Math.max(0, (await videoMinutesAllowed(s.org.id)).allowed - (await videoMinutesUsed(s.org.id))) : 0;
  if (sim.seat === "donor" && p.officer) return <OfficerRoom sim={sim} me={me} canVideo={canVideo} minutesLeft={minutesLeft} video={video} scoring={scoring} />;
  const live = Boolean(sim.videoUrl && !sim.endedAt && !sim.videoEnd);
  const purpose = PURPOSES.find((x) => x[0] === p.purpose)?.[1];
  const weak = fb && sim.endedAt ? [...fb.categories].filter((c) => c.score < 7).sort((a, b) => a.score - b.score).map((c) => c.name) : [];
  const learn = mine && weak.length ? await learnFor(weak, s.org.content) : [];
  const focused = sim.focus && fb ? fb.categories.find((c) => c.name === sim.focus) : null;
  const myReview = sim.reviews.find((r) => r.reviewerId === s.user.id);
  return (
    <main className="band">
      <div className="wrap">
        <p className="small"><Link href="/simulator">← Simulator</Link></p>
        <div className="vh">
          <div>
            <h1>Meeting with {label}</h1>
            <p className="muted">{purpose}{p.askAmount ? ` · ask about $${p.askAmount.toLocaleString("en-US")}` : ""}{p.designation ? ` for ${p.designation.charAt(0).toLowerCase() + p.designation.slice(1)}` : ""} · {p.difficulty} · {sim.engine === "ai" ? "AI donor" : "practice donor"}{team ? ` · with ${mate}` : ""}</p>
          </div>
        </div>
        {live && (
          <section className="vroom" aria-label={`Video meeting with ${p.name}`}>
            <VideoCall onShare={recordScreenShare.bind(null, sim.id)} url={sim.videoUrl!} donor={p.name} role={institutional(p) && p.orgName ? `${p.occupation}, ${p.orgName}` : p.occupation} you={s.user.name || "You"} mate={mate} />
            <div className="vbar">
              {sim.videoStart && <VideoTimer start={sim.videoStart.toISOString()} minutes={VIDEO_CALL_MINUTES} />}
              <form action={endSim}>
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn" type="submit">End the meeting and get feedback</button>
              </form>
            </div>
            <p className="small muted">Talk to {firstName(p.name)} as you would across a table. Your browser will ask for your camera and microphone the first time. Headphones give the clearest conversation: without them, the donor can hear itself and pause. After you speak, give {firstName(p.name)} a second or two to answer.{team ? ` ${firstName(mate)} joins this same call from their own computer. Agree who leads which part, and hand over to each other by name.` : ""}</p>
          </section>
        )}
        <div className="simgrid">
          <aside className="panel simside">
            {!live && <div className="simavatar" aria-hidden="true"><span>{initials(p.name)}</span></div>}
            {!sim.endedAt && !live && (couple ? (
              <p className="small muted center">Couples practise by text or voice: the video donor is one person. Turn on &ldquo;Donor speaks aloud&rdquo; to hear them.</p>
            ) : canVideo ? (
              sim.videoEnd ? <p className="small muted center">The video call has ended. End the meeting to get your feedback.</p> : (
              <form action={startVideoMeeting} className="center">
                <input type="hidden" name="id" value={sim.id} />
                <button className="btn sm" type="submit" disabled={minutesLeft < 1}>Meet {firstName(p.name)} on video</button>
                <p className="small muted">Up to {VIDEO_CALL_MINUTES} minutes. {minutesLeft} video minutes left for your organization this month.</p>
                {video === "limit" && <p className="small msg err">Your organization has used this month&apos;s video minutes.</p>}
                {video === "error" && <p className="small msg err">The video donor couldn&apos;t start. Use the text conversation, or try again in a minute.</p>}
                {video === "couple" && <p className="small msg err">The video donor is one person, so a couple meets by text or voice.</p>}
                {video === "busy" && <p className="small msg err">Another video practice meeting is running right now, and the video donor can hold one meeting at a time. Try again in a few minutes, or practice by text.</p>}
              </form>)
            ) : (
              <p className="small muted center">Video practice with a talking donor is available on request. Until then, the donor can speak aloud with your browser&apos;s voice.</p>
            ))}
            {!sim.endedAt && (team ? (
              <div className="teamcard small">
                <b>Team meeting with {mate}.</b> {host ? `${firstName(mate)} sees this meeting on their Simulator page and joins from their own computer.` : `${sim.user.name} invited you. You both talk to the same donor.`} Either of you can speak, start video or end the meeting.
                {host && <form action={removeColleague} style={{ marginTop: 6 }}><input type="hidden" name="id" value={sim.id} /><button className="linkbtn small" type="submit">Remove {firstName(mate)} from this meeting</button></form>}
              </div>
            ) : host && colleagues.length > 0 && (
              <form action={inviteColleague} className="teamcard small">
                <input type="hidden" name="id" value={sim.id} />
                <label htmlFor="colleague"><b>Practise as a team.</b> Invite a colleague to join this meeting live from their computer.</label>
                <select id="colleague" name="colleague" required defaultValue="" style={{ margin: "6px 0", width: "100%" }}>
                  <option value="" disabled>Choose a colleague</option>
                  {colleagues.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}{m.title ? `, ${m.title}` : ""}</option>)}
                </select>
                <button className="btn sm" type="submit">Invite</button>
                {invited === "0" && <p className="msg err">That person isn&apos;t in your organization.</p>}
              </form>
            ))}
            <h2 className="teamh"{...(live ? { style: { marginTop: 0 } } : {})}>Your brief</h2>
            <dl className="brief-dl small">
              {institutional(p) && p.orgName && <><dt>{kindOf(p) === "foundation" ? "Foundation" : "Company"}</dt><dd>{p.orgName}</dd></>}
              {p.age && <><dt>Age</dt><dd>{p.age}{p.gender ? ` · ${p.gender}` : ""}</dd></>}
              {p.location && <><dt>Lives in</dt><dd>{p.location}</dd></>}
              {p.occupation && <><dt>{institutional(p) ? "Title" : "Work"}</dt><dd>{p.occupation}</dd></>}
              {couple && p.partner && <><dt>Spouse</dt><dd>{p.partner.name}{p.partner.age ? `, ${p.partner.age}` : ""}{p.partner.occupation ? ` · ${p.partner.occupation}` : ""}</dd></>}
              {p.connection && <><dt>Connection</dt><dd>{p.connection}</dd></>}
              {p.givingHistory && <><dt>Giving</dt><dd>{p.givingHistory}</dd></>}
              {p.interactions && <><dt>History with you</dt><dd>{p.interactions}</dd></>}
              <dt>Personality</dt><dd>{PERSONALITIES.find((x) => x[0] === p.personality)?.[1]}</dd>
            </dl>
            <p className="small muted">{institutional(p) ? "Their priorities, budget, concerns and how they decide are for you to discover." : couple ? "What each of them cares about, their finances and concerns are for you to discover." : "Their interests, finances and concerns are for you to discover."}</p>
            <p className="small muted privacy"><b>Who sees this:</b> {!mine ? "this conversation was shared for an expert check, so managers and directors can read it. Its owner's managers see the score and skill areas." : sim.reviewAsked ? "you shared this conversation for an expert check, so your managers and directors can read it." : team ? `only you and ${firstName(mate)} see this conversation.` : "only you see this conversation."}{mine ? " Your managers see your score and skill areas, not what was said." : ""}{sim.videoId ? " The video call isn't recorded: the video service sends a written transcript for your debrief, and we ask it to delete its copy once we have it." : ""}</p>
          </aside>
          <section>
            {!sim.endedAt && sim.videoId && (scoring || sim.videoEnd) ? (
              <>
                <Scoring id={sim.id} />
                {lines.length > 0 && <div className="panel chatlog" tabIndex={0} role="region" aria-label="Meeting transcript">{lines.map((l, i) => <p key={i} className={"bubble " + l.role + (l.role === "you" && l.by && l.by !== me ? " mate" : "")}><b>{said(l)}:</b> {l.text}</p>)}</div>}
              </>
            ) : sim.endedAt ? (
              <>
                {fb && (
                  <div className="panel" style={{ marginBottom: 16 }}>
                    <div className="vh"><h2>Debrief</h2><span className="score">{fb.score}<small>/100</small></span></div>
                    {focused && <p className="tag soft">You practised {focused.name.toLowerCase()}: {focused.score}/10</p>}
                    <p>{fb.summary}</p>
                    <table className="stack">
                      <tbody>{fb.categories.map((c) => {
                        const fix = learn.find((l) => l.name === c.name);
                        return (
                          <tr key={c.name}><td data-l="Area"><b>{c.name}</b><br /><span className="small muted">{c.note}</span>
                            {fix && (() => { const t = coachTips(c.name, p); return t ? (
                              <div className="tips">
                                <p><b>Try saying:</b> {t.say.join(" ")}</p>
                                <p><b>When to move on:</b> {t.move}</p>
                              </div>
                            ) : null; })()}
                            {fix && (
                              <div className="fixit">
                                <span className="fixlab">Improve this:</span>
                                {fix.video && <Link href={`/learn/videos/${fix.video.id}`}>▶ {fix.video.title}</Link>}
                                {fix.lesson && <Link href={`/learn/${fix.lesson.id}`}>Lesson: {fix.lesson.title}</Link>}
                                {fix.drill && <Link href={`/simulator/drill?skill=${encodeURIComponent(c.name)}`}>2-minute drill</Link>}
                                <Link href={`/learn/search?q=${encodeURIComponent(SKILL_SEARCH[c.name] ?? c.name)}`}>More on this</Link>
                                <form action={practiceSkill}><input type="hidden" name="focus" value={c.name} /><input type="hidden" name="purpose" value={p.purpose} /><button type="submit" className="linkbtn">Practise just this skill</button></form>
                              </div>
                            )}
                          </td><td className="n" data-l="Score">{c.score}/10</td></tr>
                        );
                      })}</tbody>
                    </table>
                    <div className="grid2" style={{ marginTop: 12, gridTemplateColumns: "1fr 1fr" }}>
                      <div><h3 className="teamh">What worked</h3><ul className="brief">{fb.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>
                      <div><h3 className="teamh">Work on</h3><ul className="brief">{fb.improve.map((x) => <li key={x}>{x}</li>)}</ul></div>
                    </div>
                    {fb.team && (
                      <div className="teamcard">
                        <h3 className="teamh" style={{ marginTop: 0 }}>How you worked as a team</h3>
                        <table className="stack">
                          <tbody>{fb.team.people.map((x) => <tr key={x.name}><td data-l="Person"><b>{x.name}</b><br /><span className="small muted">{x.note}</span></td><td className="n" data-l="Score">{x.score}/100</td></tr>)}</tbody>
                        </table>
                        <ul className="brief">{fb.team.notes.map((x) => <li key={x}>{x}</li>)}</ul>
                      </div>
                    )}
                    {team && sim.videoId && <p className="small muted">The video service&apos;s transcript doesn&apos;t say which of you spoke on the call, so the per-person measures count typed lines only.</p>}
                    <p className="small"><b>A line to try:</b> {fb.betterLine}</p>
                    <details className="plan10">
                      <summary>Meeting standards: a typical donor visit and the 10-minute practice this is scored against</summary>
                      <div className="tablewrap"><table className="plantable">
            <thead><tr><th>Stage</th><th>Typical donor visit ({TYPICAL_MINUTES} min)</th><th>10-minute practice (scored)</th></tr></thead>
            <tbody>{PLAN.filter((x) => x.stage !== "The ask" || p.purpose === "ask" || p.purpose === "upgrade").map((x) => <tr key={x.stage}><td data-l="Stage"><b>{x.stage}</b></td><td data-l={`Typical (${TYPICAL_MINUTES} min)`}>{x.typical}</td><td data-l="10-minute practice">Minute {x.from}–{x.to}: {x.done}.</td></tr>)}</tbody>
          </table></div>
                    </details>
                    {mine && <form action={practiceAgain}><input type="hidden" name="id" value={sim.id} /><button className="btn sm" type="submit">Practice this donor again</button></form>}
                  </div>
                )}
                {EXPERT_CHECKS_ON && fb && sim.seat === "pro" && (
                  <div className="panel" style={{ marginBottom: 16 }}>
                    <h2 className="sech">Expert check</h2>
                    {sim.reviews.length > 0 && <ul className="brief">{sim.reviews.map((r) => <li key={r.id}><b>{r.reviewer.name}</b> scored it {r.score}/100{r.note ? `: ${r.note}` : "."}</li>)}</ul>}
                    {mine ? (sim.reviewAsked ? (
                      <form action={askForReview}><input type="hidden" name="id" value={sim.id} /><input type="hidden" name="undo" value="1" /><p className="small muted">Shared for review: your managers and directors can read this conversation and give their own score.</p><button className="btn ghost sm">Stop sharing</button></form>
                    ) : (
                      <form action={askForReview}><input type="hidden" name="id" value={sim.id} /><p className="small muted">Ask an experienced colleague to score this meeting too. Sharing lets your managers and directors read this conversation.</p><button className="btn sm">Ask for an expert score</button></form>
                    )) : reviewer ? (
                      <form action={reviewSim} className="tools">
                        <input type="hidden" name="id" value={sim.id} />
                        <label>Your score (0–100) <input type="number" name="score" min={0} max={100} required defaultValue={myReview?.score} /></label>
                        <label>Note <input name="note" maxLength={1000} defaultValue={myReview?.note} placeholder="What you'd tell them" /></label>
                        <button className="btn sm">{myReview ? "Update score" : "Save score"}</button>
                        <span className="small muted">The coach gave {fb.score}. Score it as you would, without looking for agreement.</span>
                      </form>
                    ) : null}
                  </div>
                )}
                <div className="panel chatlog" tabIndex={0} role="region" aria-label="Meeting transcript">{lines.map((l, i) => <p key={i} className={"bubble " + l.role + (l.role === "you" && l.by && l.by !== me ? " mate" : "")}><b>{said(l)}:</b> {l.text}</p>)}</div>
              </>
            ) : live ? (
              <details className="panel vtype">
                <summary>Type to {short} instead</summary>
                <p className="small muted">For a quiet room. Typed lines are scored with the call.</p>
                <Chat id={sim.id} donor={couple ? label : p.name} initial={lines} initialOver={meetingOver(lines)} me={me} team={team} live />
              </details>
            ) : (
              <>
                <Chat id={sim.id} donor={couple ? label : p.name} initial={lines} initialOver={meetingOver(lines)} me={me} team={team} />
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
