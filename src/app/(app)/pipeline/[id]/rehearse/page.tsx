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

export const metadata = { title: "Prepare for the visit" };

export default async function Rehearse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireFeature("PIPELINE");
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(seesAllProspects(s) ? {} : { ownerId: s.user.id }) },
    include: { priority: { select: { name: true } }, owner: { select: { name: true } } },
  });
  if (!p) notFound();
  const today = todayUTC();
  const move = nextMove({ stage: p.stage, ask: Number(p.ask), lastContact: p.lastContact }, today);
  const purpose = PURPOSES.find(([k]) => k === STAGE_PURPOSE[p.stage])?.[1] ?? "";
  const academy = s.org.features.includes("ACADEMY") ? await ensureAcademy() : null;
  const mod = academy ? await db.course.findFirst({ where: { orgId: academy, sort: ACADEMY_SORT + STAGE_MODULE[p.stage] }, include: { lessons: { orderBy: { sort: "asc" }, select: { id: true, title: true, completions: { where: { userId: s.user.id }, select: { userId: true } } } } } }) : null;
  const past = (await db.simSession.findMany({ where: { userId: s.user.id, persona: { path: ["prospectId"], equals: p.id } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, score: true, createdAt: true } }));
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
              <p>The practice donor will have {p.name}&rsquo;s giving history, connections and notes, and the meeting is set up as: <b>{purpose}</b>{STAGE_PURPOSE[p.stage] === "ask" && Number(p.ask) ? ` for ${moneyFull(Number(p.ask))}` : ""}.</p>
              {sim ? (
                <form action={rehearseProspect} className="tools">
                  <input type="hidden" name="id" value={p.id} />
                  <button className="btn">Start the practice meeting</button>
                </form>
              ) : <p className="muted">The donor simulator isn&rsquo;t turned on for {s.org.name}.</p>}
              {past.length > 0 && (
                <>
                  <h3 style={{ marginTop: 16 }}>Your rehearsals</h3>
                  <ul className="quick">{past.map((x) => <li key={x.id}><Link href={`/simulator/${x.id}`}>{formatDate(x.createdAt)}</Link><span className="muted small">{x.score === null ? "Not finished" : `Score ${x.score}`}</span></li>)}</ul>
                </>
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
              <p>Log the date of contact and move the stage so your next move updates. <Link href={`/pipeline/${p.id}`}>Update {p.name}</Link>{s.org.features.includes("STRATEGIST") && <> or <Link href="/strategy">ask the AI strategist</Link> what comes next</>}.</p>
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
