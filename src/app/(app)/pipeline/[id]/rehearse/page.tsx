import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff, seesAllProspects } from "@/lib/permissions";
import { todayUTC, formatDate } from "@/lib/dates";
import { moneyFull, STAGE_LABEL } from "@/lib/format";
import { ACADEMY_SORT, ensureAcademy } from "@/lib/academy";
import { nextMove, STAGE_MODULE, STAGE_PURPOSE } from "@/lib/moves";
import { PURPOSES } from "@/lib/simulator";
import { rehearseProspect } from "@/app/sim-actions";
import { coachCards, oneSentenceAsk, skillScores, type Fb, type Line } from "@/lib/coach";

export const metadata = { title: "Prepare for the visit" };

export default async function Rehearse({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ask?: string }> }) {
  const { id } = await params;
  const { ask: askId = "" } = await searchParams;
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    include: { priority: { select: { name: true } }, owner: { select: { name: true } } },
  });
  if (!p) notFound();
  const ask = askId ? await db.ask.findFirst({ where: { id: askId, prospectId: p.id }, select: { id: true, amount: true, purpose: true, vehicle: true, objections: true } }) : null;
  const today = todayUTC();
  const move = nextMove({ stage: p.stage, ask: Number(p.ask), lastContact: p.lastContact }, today);
  const purpose = PURPOSES.find(([k]) => k === STAGE_PURPOSE[p.stage])?.[1] ?? "";
  const academy = s.org.features.includes("ACADEMY") ? await ensureAcademy() : null;
  const mod = academy ? await db.course.findFirst({ where: { orgId: academy, sort: ACADEMY_SORT + STAGE_MODULE[p.stage] }, include: { lessons: { orderBy: { sort: "asc" }, select: { id: true, title: true, completions: { where: { userId: s.user.id }, select: { userId: true } } } } } }) : null;
  const past = (await db.simSession.findMany({ where: { userId: s.user.id, persona: { path: ["prospectId"], equals: p.id } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, score: true, createdAt: true, feedback: true, transcript: true } }));
  const recent = past.some((x) => x.feedback) ? past : await db.simSession.findMany({ where: { userId: s.user.id, score: { not: null }, engine: { not: "drill" } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, score: true, createdAt: true, feedback: true, transcript: true } });
  const cards = coachCards(recent.map((x) => ({ feedback: x.feedback as Fb | null, transcript: (x.transcript as Line[]) ?? [] })));
  const mine = await db.simSession.findMany({ where: { userId: s.user.id, mode: "meeting", score: { not: null } }, orderBy: { createdAt: "desc" }, take: 20, select: { feedback: true } });
  const skills = skillScores(mine.map((x) => x.feedback as Fb | null));
  const weakest = skills[0];
  const askLine = Number(p.ask) ? oneSentenceAsk({ name: p.name, ask: Number(p.ask), priority: p.priority?.name }) : null;
  const sim = s.org.features.includes("SIMULATOR");
  const facts: [string, string][] = [
    ["Stage", STAGE_LABEL[p.stage]],
    ["Ask", Number(p.ask) ? moneyFull(Number(p.ask)) : "Not set"],
    ["Priority", p.priority?.name ?? "–"],
    ["Last contact", p.lastContact ? formatDate(p.lastContact) : "Never"],
    ["Lifetime giving", Number(p.lifetimeGiving) ? moneyFull(Number(p.lifetimeGiving)) : "–"],
    ["Largest gift", Number(p.largestGift) ? moneyFull(Number(p.largestGift)) : "–"],
    ["Capacity", p.capacity ? moneyFull(Number(p.capacity)) : "–"],
    ["Ties", [p.alumni && "Alumni", p.volunteer && "Volunteer", p.boardOrCommittee && "Board or committee", p.eventsAttended ? `${p.eventsAttended} events` : ""].filter(Boolean).join(", ") || "–"],
  ];
  return (
    <main className="band">
      <div className="wrap">
        <p className="small crumbs"><Link href="/pipeline">Donors</Link> / <Link href={`/pipeline/${p.id}`}>{p.name}</Link> /</p>
        <div className="vh">
          <div>
            <h1>Prepare for your visit with {p.name}</h1>
            <p className="muted">Next move: <b>{move.text}</b>. Learn what this conversation needs, rehearse it with a practice donor built from {p.name}&rsquo;s record, then update the prospect after the real visit.</p>
          </div>
        </div>
        <div className="prepgrid">
          <div className="stackgap">
            <section className="panel" aria-labelledby="r1">
              <h2 id="r1" className="sech">1. Rehearse it</h2>
              <p>The practice donor will have {p.name}&rsquo;s giving history, connections and notes. Choose the conversation you want to practice. It starts on the one their stage calls for: <b>{purpose}</b>.</p>
              {ask && <p className="msg ok">Rehearsing your ask: <b>{moneyFull(Number(ask.amount))}</b> for <b>{ask.purpose}</b>.{ask.objections ? <> Objections to be ready for: {ask.objections}</> : null}</p>}
              {sim ? (
                <form action={rehearseProspect} className="stackgap">
                  <input type="hidden" name="id" value={p.id} />
                  {ask && <input type="hidden" name="askId" value={ask.id} />}
                  <label className="field">
                    <span>Conversation to practice</span>
                    <select name="purpose" defaultValue={ask ? (ask.vehicle === "PLANNED" ? "planned" : "ask") : STAGE_PURPOSE[p.stage]}>
                      {PURPOSES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </label>
                  {!ask && Number(p.ask) > 0 && <p className="small muted">Asks and upgrades use the ask amount on {p.name}&rsquo;s record: {moneyFull(Number(p.ask))}.</p>}
                  <div><button className="btn">Start the practice meeting</button></div>
                </form>
              ) : <p className="muted">The donor simulator isn&rsquo;t turned on for {s.org.name}.</p>}
              {past.length > 0 && (
                <>
                  <h3 style={{ marginTop: 16 }}>Your rehearsals</h3>
                  <ul className="quick">{past.map((x) => <li key={x.id}><Link href={`/simulator/${x.id}`}>{formatDate(x.createdAt)}</Link><span className="muted small">{x.score === null ? "Not finished" : `Score ${x.score}`}</span></li>)}</ul>
                </>
              )}
            </section>
            <section className="panel" aria-labelledby="r15">
              <h2 id="r15" className="sech">What to say differently</h2>
              {cards.count ? (
                <>
                  <p className="small muted">From your {past.some((x) => x.feedback) ? `practice meetings with ${p.name}` : "latest practice meetings"}.</p>
                  <div className="kst">
                    <div className="k"><b className="eyebrow">Keep saying</b>{cards.keep.length ? cards.keep.map((x) => <p key={x}>{x}</p>) : <p className="small">Practice once to see what's working.</p>}</div>
                    <div className="s"><b className="eyebrow">Stop saying</b>{cards.stop.length ? cards.stop.map((x) => <p key={x}>{x}</p>) : <p className="small">Nothing to drop. Nice.</p>}</div>
                    <div className="t"><b className="eyebrow">Try saying</b>{cards.tries.map((x) => <p key={x}>{x}</p>)}</div>
                  </div>
                </>
              ) : <p className="muted">Rehearse once and you&rsquo;ll get three cards here: what to keep saying, what to stop saying and what to try instead.</p>}
              {askLine && <div className="askline"><b className="eyebrow">Your ask in one sentence</b><p>{askLine}</p></div>}
              {weakest && (
                <div className="drillcall">
                  <div><b>Your weakest skill: {weakest.skill}</b> <span className="small muted">({weakest.score}/100 across {weakest.n} meetings)</span></div>
                  <Link href={`/simulator/drill?skill=${encodeURIComponent(weakest.skill)}`} className="btn sm">Do a 2-minute drill</Link>
                </div>
              )}
            </section>
            {mod && (
              <section className="panel" aria-labelledby="r2">
                <h2 id="r2" className="sech">2. Brush up: {mod.title}</h2>
                <ul className="quick">
                  {mod.lessons.map((l) => <li key={l.id}><Link href={`/learn/${l.id}`}>{l.title}</Link><span className="muted small">{l.completions.length ? "Done" : "8 minutes"}</span></li>)}
                </ul>
              </section>
            )}
            <section className="panel" aria-labelledby="r3">
              <h2 id="r3" className="sech">3. After the visit</h2>
              <p>Log the date of contact and move the stage so your next move updates. <Link href={`/pipeline/${p.id}`}>Update {p.name}</Link>{s.org.features.includes("STRATEGIST") && <> or <Link href="/strategy">see research and strategy</Link></>}.</p>
            </section>
          </div>
          <aside className="panel" aria-labelledby="facts">
            <h2 id="facts" className="sech">What you know</h2>
            <dl className="prepdl">{facts.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
            {p.notes && <p style={{ marginTop: 12 }}>{p.notes}</p>}
            {isStaff(s.role) && <p className="small" style={{ marginTop: 12 }}><Link href={`/pipeline/${p.id}/research`}>Research {p.name}&rsquo;s capacity</Link> to check the ask amount.</p>}
          </aside>
        </div>
      </div>
    </main>
  );
}
