import { SF_PUSHABLE } from "@/lib/sfapi";
import { crmLabel } from "@/lib/crm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { SALESFORCE } from "@/lib/sfapi";
import { canEditCampaignData, isStaff, seesAllProspects } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { moneyFull, STAGE_LABEL } from "@/lib/format";
import { scoreProspect } from "@/lib/crm";
import { cleanGifts, cleanSources, rate } from "@/lib/research";
import { fit, STAGE_INVOLVEMENT, type Opp } from "@/lib/engage";
import { contactRhythm, givingByYear, roomToGrow, type GivingTrend } from "@/lib/donorviz";
import { waysToGive } from "@/lib/waystogive";
import { GivingChart, RhythmChart, RoomChart } from "@/components/DonorCharts";
import { inviteDonor, setInvitation } from "@/app/engage-actions";
import { aiEnabled } from "@/lib/ai";
import { ActionForm } from "@/components/ActionForm";
import { EvaluationView } from "@/components/Evaluation";
import { evaluate, toEvaluable } from "@/lib/evaluate";
import { Field } from "@/components/Field";
import { deleteReport, retryReportSend, saveReport, suggestWays } from "@/app/report-actions";
import { clearFollowUp, setFollowUp, snoozeFollowUp } from "@/app/followup-actions";
import { dueLabel, suggestFollowUp, todoFor } from "@/lib/followup";
import { nextMove } from "@/lib/moves";
import { officerSpans, spanLabel, toBrief } from "@/lib/handoff";
import { writeBrief } from "@/app/handoff-actions";
import { headline, plainSynopsis, synopsisKey } from "@/lib/synopsis";
import { SynopsisRefresh } from "@/components/SynopsisRefresh";
import { AsksPanel } from "@/components/AsksPanel";
import { ASK_SHORT } from "@/lib/asks";

export const metadata = { title: "Prospect" };

type Ev = { at: Date; kind: string; title: string; detail?: string; head?: string; who?: string; href?: string; id?: string; mine?: boolean };
const KIND_LABEL: Record<string, string> = { VISIT: "Visit", CALL: "Call", EMAIL: "Email", EVENT: "Event", NOTE: "Note", STRATEGY: "Strategy (from a strategist session)", HANDOFF: "Handoff" };
const FILTERS = [["", "All"], ["report", "Reports"], ["ask", "Asks"], ["gift", "Gifts"], ["practice", "Practice"], ["research", "Research"], ["invite", "Invites"], ["mention", "Mentions"], ["stage", "Stage"]] as const;
const n = (d: unknown) => (d == null ? null : Number(d));
const initials = (name: string) => name.replace(/^the\s+/i, "").split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || "?";

export default async function ProspectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; log?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = sp.t ?? "";
  const s = await requireFeature("PIPELINE");
  const all = seesAllProspects(s);
  const p = await db.prospect.findFirst({
    where: { id, campaign: { orgId: s.org.id }, ...(all ? {} : { ownerId: s.user.id }) },
    include: {
      owner: { select: { name: true } },
      research: true,
      reports: { orderBy: { date: "desc" }, include: { author: { select: { name: true } } } },
      invitations: { orderBy: { createdAt: "desc" }, include: { opportunity: { select: { date: true, kind: true } } } },
      priority: { select: { name: true } },
      stageEvents: { orderBy: { at: "desc" }, include: { prospect: false } },
      mentionsIn: { include: { source: { select: { id: true, name: true } }, report: { select: { date: true, authorName: true, author: { select: { name: true } } } } } },
      mentionsOut: { include: { target: { select: { id: true, name: true, stage: true } } } },
      relationsFrom: { include: { to: { select: { id: true, name: true, stage: true } } } },
      relationsTo: { include: { from: { select: { id: true, name: true, stage: true } } } },
      stewardTasks: { where: { doneOn: null }, orderBy: { dueOn: "asc" }, take: 6 },
      asks: { orderBy: { createdAt: "desc" }, include: { priority: { select: { name: true } }, events: { orderBy: { at: "asc" } } } },
    },
  });
  if (!p) notFound();
  const staff = isStaff(s.role);
  const [gifts, sims, opps, members] = await Promise.all([
    staff ? db.gift.findMany({ where: { campaignId: p.campaignId, OR: [{ prospectId: p.id }, { prospectId: null, donorName: { equals: p.name, mode: "insensitive" } }] }, orderBy: { date: "desc" }, take: 400 }) : Promise.resolve([]),
    db.simSession.findMany({ where: { orgId: s.org.id, persona: { path: ["prospectId"], equals: p.id } }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, score: true, createdAt: true, user: { select: { name: true } }, feedback: true } }),
    db.opportunity.findMany({ where: { orgId: s.org.id, OR: [{ date: null }, { date: { gte: todayUTC() } }] }, take: 60 }),
    db.user.findMany({ where: { id: { in: p.stageEvents.map((e) => e.userId).filter((x): x is string => !!x) } }, select: { id: true, name: true } }),
  ]);
  const who = new Map(members.map((m) => [m.id, m.name]));
  const sfConn = staff && p.crm === SALESFORCE ? await db.crmConnection.findUnique({ where: { orgId: s.org.id }, select: { asksWriteBack: true, writeBack: true, writeBackSince: true } }) : null;
  const sendAsks = !!sfConn?.asksWriteBack;
  /** Where a report written here stands with Salesforce, for a donor who syncs. */
  const sendState = (r: (typeof p.reports)[number]): { text: string; warn?: boolean; retry?: boolean } | null => {
    if (r.externalId || !p.crmRecordId || p.crm !== SALESFORCE || !SF_PUSHABLE.includes(r.kind)) return null;
    if (r.pushedAt) return { text: `Sent to Salesforce ${formatDate(r.pushedAt)}` };
    if (r.pushError) return { text: `Salesforce refused it: ${r.pushError}`, warn: true, retry: true };
    if (!sfConn?.writeBack) return null;
    if (r.exportedAt) return { text: "Downloaded for the CRM team, so not sent" };
    if (sfConn.writeBackSince && r.createdAt < sfConn.writeBackSince) return { text: "Written before sending was turned on, so not sent" };
    return { text: "Goes to Salesforce at the next sync" };
  };
  const priorities = staff ? await db.priority.findMany({ where: { campaignId: p.campaignId }, orderBy: { sort: "asc" }, select: { id: true, name: true } }) : [];
  const synFresh = Boolean(p.synopsis && p.synopsisAt && p.synopsisKey === synopsisKey(p.reports, Number(p.lifetimeGiving)));

  // One newest-first list of everything that happened with this person.
  const evs: Ev[] = [
    ...p.reports.map((r) => ({ at: r.date, kind: "report", title: `${KIND_LABEL[r.kind] ?? "Note"}${r.nextStep ? "" : ""}`, detail: r.summary + (r.nextStep ? `\nNext step: ${r.nextStep}` : ""), head: (() => { const h = headline(r.summary); return h.more || r.nextStep ? h.head : undefined; })(), who: r.author?.name || r.authorName || "Imported from CRM", id: r.id, mine: r.authorId === s.user.id, send: sendState(r) })),
    ...p.mentionsIn.map((m) => ({ at: m.report.date, kind: "mention", title: `Named in a report on ${m.source.name}`, detail: `“${m.snippet}”`, who: `${m.report.author?.name || m.report.authorName || "Imported report"} · linked automatically`, href: `/pipeline/${m.source.id}` })),
    ...gifts.slice(0, 30).map((g) => ({ at: g.date, kind: "gift", title: `${g.kind === "PLEDGE" ? "Pledge" : "Gift"} ${moneyFull(Number(g.amount))}`, detail: g.notes || undefined, who: g.source })),
    ...sims.map((x) => ({ at: x.createdAt, kind: "practice", title: `Practice meeting${x.score != null ? `, scored ${x.score}` : ""}`, detail: (x.feedback as { summary?: string } | null)?.summary, who: `${x.user.name} · donor simulator`, href: `/simulator/${x.id}` })),
    ...p.invitations.map((v) => ({ at: v.status === "INVITED" ? v.createdAt : v.updatedAt, kind: "invite", title: `${v.status === "ATTENDED" ? "Took part in" : v.status === "DECLINED" ? "Declined" : "Invited to"} ${v.title}` })),
    ...p.asks.flatMap((a) => a.events.map((e) => ({ at: e.at, kind: "ask", title: `Ask ${moneyFull(Number(a.amount))}: ${ASK_SHORT[e.to]}`, detail: [a.purpose, e.note?.replace(/Salesforce NPSP/g, "Salesforce")].filter(Boolean).join(" · ") || undefined, who: e.userName ? crmLabel(e.userName) : undefined, href: "#asks" }))),
    ...p.stageEvents.map((e) => ({ at: e.at, kind: "stage", title: `Moved to ${STAGE_LABEL[e.to]}`, detail: `From ${STAGE_LABEL[e.from]}`, who: e.userId ? who.get(e.userId) : undefined })),
    ...(p.research && staff ? [{ at: p.research.updatedAt, kind: "research", title: "Research updated", detail: [p.research.title, p.research.employer].filter(Boolean).join(", ") || undefined, href: `/pipeline/${p.id}/research` }] : []),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const shown = t ? evs.filter((e) => e.kind === t) : evs;

  const sc = scoreProspect({ ...p, capacity: n(p.capacity), lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift) });
  const r = p.research;
  const rating = r ? rate({ career: r.career, realEstate: n(r.realEstate), properties: r.properties, stock: n(r.stock), business: n(r.business), foundation: n(r.foundation), publicGifts: cleanGifts(r.publicGifts), largestGift: Number(p.largestGift), screening: null, sources: cleanSources(r.sources) }) : null;

  // People around them: known relationships, and anyone named in a report with them (both directions).
  type Pal = { id: string; name: string; why: string; stage: string };
  const pals = new Map<string, Pal>();
  const add = (x: { id: string; name: string; stage: string }, why: string) => { if (!pals.has(x.id)) pals.set(x.id, { id: x.id, name: x.name, why, stage: x.stage }); };
  p.relationsFrom.forEach((x) => add(x.to, x.label));
  p.relationsTo.forEach((x) => add(x.from, x.label));
  p.mentionsOut.forEach((m) => add(m.target, `Named in ${p.name.split(" ")[0]}'s reports`));
  const sourceStages = new Map((await db.prospect.findMany({ where: { id: { in: p.mentionsIn.map((m) => m.sourceId) } }, select: { id: true, stage: true } })).map((x) => [x.id, x.stage]));
  p.mentionsIn.forEach((m) => add({ ...m.source, stage: sourceStages.get(m.source.id) ?? "IDENTIFIED" }, `Mentioned ${p.name.split(" ")[0]} in a report`));
  const people = [...pals.values()];
  const closeTo = people.find((x) => x.stage === "CLOSED" || x.stage === "ASKED");

  const person = { id: p.id, name: p.name, location: p.location, interests: [p.interests, r?.affiliations].filter(Boolean).join(", "), notes: p.notes, alumni: p.alumni, volunteer: p.volunteer, boardOrCommittee: p.boardOrCommittee, career: r?.career ?? "", employer: r?.employer ?? "" };
  const capacity = rating?.estimate ? rating.estimate : n(p.capacity) ?? (sc.capacity || null);
  const capSource = rating?.estimate ? "from research" : p.capacity ? "from a wealth screening" : "estimated from giving history";
  const fitPerson = { ...person, stage: p.stage, priorityId: p.priorityId, priorityName: p.priority?.name ?? null, capacity, largestGift: Number(p.largestGift), ask: Number(p.ask) };
  const invitedTo = new Set(p.invitations.map((v) => v.opportunityId));
  const scored = opps.map((o) => ({ o, m: fit({ ...o, amount: n(o.amount) } as Opp, fitPerson) })).filter((x) => x.m.score >= 25 && !invitedTo.has(x.o.id)).sort((a, b) => b.m.score - a.m.score);
  const ways = scored.filter((x) => x.o.kind !== "GIFT").slice(0, 3);
  const giftOpps = scored.filter((x) => x.o.kind === "GIFT").slice(0, 2);
  const giveWays = waysToGive({ stage: p.stage, age: p.age, lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift), giftYears: p.giftYears, capacity, ask: Number(p.ask), employer: r?.employer ?? "", assets: { stock: !!n(r?.stock), business: !!n(r?.business), realEstate: !!n(r?.realEstate) } }, 3);

  // The three pictures.
  const giftRows = gifts.map((g) => ({ date: g.date, amount: Number(g.amount), giftCount: g.giftCount }));
  const giving: GivingTrend | null = !staff ? null : giftRows.length || !Number(p.lifetimeGiving)
    ? givingByYear(giftRows, todayUTC())
    : { ...givingByYear([], todayUTC()), takeaway: `Your CRM shows ${moneyFull(Number(p.lifetimeGiving))} given${p.giftYears ? ` over ${p.giftYears} years` : ""}${p.firstGiftYear ? ` since ${p.firstGiftYear}` : ""}. Import gift records to see the year-by-year trend.` };
  const rhythm = contactRhythm([...p.reports.map((x) => ({ date: x.date, kind: x.kind })), ...p.invitations.filter((v) => v.status === "ATTENDED").map((v) => ({ date: v.opportunity?.date && v.opportunity.date <= todayUTC() ? v.opportunity.date : v.updatedAt, kind: "EVENT" }))], todayUTC());
  const room = roomToGrow({ capacity, largest: Number(p.largestGift), ask: Number(p.ask), lifetime: Number(p.lifetimeGiving), source: capSource });
  const lastReport = p.reports[0];
  const today = todayUTC();
  // Imported reports can be newer than the stored last-contact date; use whichever is latest.
  const seen = [p.lastContact, p.reports.find((x) => x.kind !== "NOTE")?.date ?? null].filter((x): x is Date => !!x).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const todo = todoFor({ ...p, ask: Number(p.ask), lastContact: seen }, today);
  const next = p.followUpOn ? todo.what : lastReport?.nextStep || sc.nextMove;
  const suggested = suggestFollowUp(p.stage, today).toISOString().slice(0, 10);
  const spans = officerSpans(p.reports.map((x) => ({ date: x.date, kind: x.kind, summary: x.summary, nextStep: x.nextStep, author: x.author?.name || x.authorName })));
  const brief = toBrief(p.brief);
  const firstName = p.name.replace(/^the\s+/i, "The ").split(" ")[0] === "The" ? "them" : p.name.split(" ")[0];

  return (
    <main className="band">
      <div className="wrap">
        <div className="phead">
          <div className="pava" aria-hidden="true">{initials(p.name)}</div>
          <div className="pwho">
            <h1>{p.name}</h1>
            <p className="muted">{[p.location, p.age ? `age ${p.age}` : "", rating ? `Rated ${rating.letter} (${rating.band})` : `${sc.capacitySource === "screening" ? "Screened" : "Est."} capacity ${moneyFull(sc.capacity)}`, `Affinity ${sc.affinity}`, p.owner ? `Owner: ${p.owner.name}` : "Unassigned"].filter(Boolean).join(" · ")}</p>
            {p.crm && <p className="small muted">From {crmLabel(p.crm)}{p.externalId ? ` (ID ${p.externalId})` : ""}{p.importedAt ? (p.crmRecordId ? `, last synced ${formatDate(p.importedAt)}. Updated at each sync.` : `, last imported ${formatDate(p.importedAt)}. Re-import to refresh.`) : "."}</p>}
          </div>
          <span className="tag stagepill">{STAGE_LABEL[p.stage]}</span>
          <div className="tools">
            <Link href={`/pipeline/${p.id}/rehearse`} className="btn sm">Prepare</Link>
            {staff && <Link href={`/pipeline/${p.id}/research`} className="btn ghost sm">Research</Link>}
            <Link href={`/pipeline/${p.id}/brief`} className="btn ghost sm">One-page brief</Link>
            <Link href={`/pipeline/${p.id}/edit`} className="btn ghost sm">Edit details</Link>
          </div>
        </div>

        <div className="tl-grid">
          <div className="tl-main">
          <section className="panel synopsis" aria-labelledby="syn">
            <div className="vh"><h2 id="syn">Relationship so far</h2><span className="small muted">{synFresh ? `Written by AI ${formatDate(p.synopsisAt!)}` : `From ${p.reports.length.toLocaleString("en-US")} ${p.reports.length === 1 ? "report" : "reports"}, every year and officer`}{aiEnabled() && !synFresh && p.reports.length > 0 && <SynopsisRefresh id={p.id} />}</span></div>
            {(synFresh ? p.synopsis : plainSynopsis({ name: p.name, lifetimeGiving: Number(p.lifetimeGiving), largestGift: Number(p.largestGift), giftYears: p.giftYears, lastGiftDate: p.lastGiftDate, followUpNote: p.followUpNote }, p.reports.map((r) => ({ date: r.date, kind: r.kind, summary: r.summary, nextStep: r.nextStep, author: r.author?.name || r.authorName })), todayUTC())).split(/\n\s*\n/).map((t, k) => <p key={k}>{t}</p>)}
            <p className="small"><Link href="#brief">Handoff brief</Link> · <Link href="#tl">Every report</Link></p>
          </section>
          <section className="panel glance" aria-labelledby="gl">
            <h2 id="gl">At a glance</h2>
            <div className="glance-grid">
              {giving && <GivingChart g={giving} thisYear={todayUTC().getUTCFullYear()} />}
              <RhythmChart r={rhythm} />
              {room ? <RoomChart room={room} /> : <figure className="dchart"><figcaption><b>Room to grow</b><span className="dc-tone none">No capacity estimate yet. {staff ? <Link href={`/pipeline/${p.id}/research`}>Research them</Link> : "Ask your prospect research team"} to see how big an ask could be.</span></figcaption></figure>}
            </div>
          </section>
          <section className="panel" id="brief" aria-labelledby="bf">
            <div className="vh"><h2 id="bf">Handoff brief</h2>{brief && p.briefAt && <span className="small muted">Written {formatDate(p.briefAt)}</span>}</div>
            {spans.length > 0 ? <p className="small"><b>Who has worked with {firstName}:</b> {spans.map(spanLabel).join(" → ")}</p> : <p className="small muted">No officer has logged a contact yet.</p>}
            {brief ? (
              <div className="small">
                <p>{brief.story}</p>
                <p><b>Where things stand:</b> {brief.whereThingsStand}</p>
                {brief.promises.length > 0 && <><b>Open promises</b><ul>{brief.promises.map((x) => <li key={x}>{x}</li>)}</ul></>}
                {brief.watchOuts.length > 0 && <><b>Watch out for</b><ul>{brief.watchOuts.map((x) => <li key={x}>{x}</li>)}</ul></>}
                <p><b>Next step:</b> {brief.nextStep}</p>
                <p><b>On your first call:</b> {brief.firstCall}</p>
              </div>
            ) : (
              <p className="small muted">A short brief from every officer&apos;s history with {firstName}: how the relationship developed, what was promised, where things stand and what to say first. Useful when you take over a donor.</p>
            )}
            <div className="nc-acts">
              <form action={writeBrief}><input type="hidden" name="id" value={p.id} /><button className="btn sm" type="submit">{brief ? "Update the brief" : "Write the brief"}</button></form>
              {s.org.features.includes("SIMULATOR_VIDEO") && <Link className="btn ghost sm" href={`/strategist?donor=${p.id}`}>Talk {firstName} through with the strategist</Link>}
            </div>
          </section>
          {staff && <AsksPanel prospectId={p.id} name={p.name} today={todayUTC()} canPractice={s.org.features.includes("SIMULATOR")} priorities={priorities} sendTo={sendAsks && p.crm === SALESFORCE && p.crmRecordId ? "Salesforce" : null}
            asks={p.asks.map((a) => ({ ...a, amount: Number(a.amount), committed: a.committed == null ? null : Number(a.committed), priority: a.priority?.name ?? null }))} />}
          <section className="panel" aria-labelledby="tl">
            <div className="vh">
              <h2 id="tl">Timeline</h2>
              <nav className="chips" aria-label="Show">
                {FILTERS.map(([k, label]) => <Link key={k} href={k ? `/pipeline/${p.id}?t=${k}` : `/pipeline/${p.id}`} aria-current={t === k ? "page" : undefined}>{label}</Link>)}
              </nav>
            </div>
            <details className="addreport" id="log" open={!p.reports.length || sp.log === "1"}>
              <summary className="btn sm">+ Add a contact report</summary>
              <ActionForm action={saveReport} submitLabel="Save report" className="form" resetOnOk>
                <input type="hidden" name="prospectId" value={p.id} />
                <Field name="date" label="Date" type="date" defaultValue={todayUTC().toISOString().slice(0, 10)} />
                <Field name="kind" label="What happened" type="select" options={[["VISIT", "Visit or meeting"], ["CALL", "Call"], ["EMAIL", "Email or letter"], ["EVENT", "Event"], ["NOTE", "Note"]]} />
                <Field name="summary" label="What you learned" type="textarea" wide hint="Name anyone who came up. They'll be connected automatically if they're in your pipeline." />
                <Field name="nextStep" label="Next step" hint="One concrete action, e.g. “Send the Learning Center proposal”." />
                <Field name="followUpOn" label="Remind me on" type="date" defaultValue={suggested} hint="Becomes your next reminder. Clear it if nothing is planned." />
                {aiEnabled() && <label className="check wide"><input type="checkbox" name="tidy" /> Tidy my notes with AI (keeps every fact)</label>}
              </ActionForm>
            </details>
            {shown.length ? (
              <ol className="tl">
                {shown.map((e, i) => (
                  <li key={i} className={"tl-" + e.kind}>
                    <time>{formatDate(e.at)}</time>
                    <div>
                      <p className="tl-h"><span className="tag">{FILTERS.find(([k]) => k === e.kind)?.[1].replace(/s$/, "") ?? e.kind}</span> <b>{e.href ? <Link href={e.href}>{e.title}</Link> : e.title}</b></p>
                      {e.detail && (e.head
                        ? <details className="tl-more"><summary className="tl-d">{e.head}</summary><p className="tl-d">{e.detail}</p></details>
                        : <p className="tl-d">{e.detail}</p>)}
                      {(e.who || e.mine) && (
                        <div className="small muted">{e.who}{e.id && e.mine && <form action={deleteReport} className="inline"><input type="hidden" name="id" value={e.id} /> · <button className="linkbtn small">Delete</button></form>}</div>
                      )}
                      {(() => {
                        const send = (e as { send?: { text: string; warn?: boolean; retry?: boolean } | null }).send;
                        return send ? <div className={`small ${send.warn ? "send-err" : "muted"}`}>{send.text}{send.retry && <form action={retryReportSend} className="inline"><input type="hidden" name="id" value={e.id} /> · <button className="linkbtn small">Try again at the next sync</button></form>}</div> : null;
                      })()}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="empty">{t ? "Nothing of this kind yet." : "Nothing here yet. Add your first contact report above."}</p>}
          </section>
            <section className="panel engage" aria-labelledby="we">
              <div className="vh"><h2 id="we">Get them involved</h2>{canEditCampaignData(s.role) && <Link href="/engage" className="small">All opportunities →</Link>}</div>
              <p className="small muted">{STAGE_INVOLVEMENT[p.stage]}</p>
              <div className="eng-grid">
              <div>
              <h3 className="eng-h">Invite them to</h3>
              {ways.length ? (
                <ul className="pals eng">
                  {ways.map(({ o, m }) => (
                    <li key={o.id}>
                      <span><b>{o.title}</b><span className="small muted">{[o.date ? formatDate(o.date) : "", o.location, m.why.join("; ")].filter(Boolean).join(" · ")}</span></span>
                      <form action={inviteDonor}><input type="hidden" name="prospectId" value={p.id} /><input type="hidden" name="opportunityId" value={o.id} /><button className="btn ghost sm">Invited</button></form>
                    </li>
                  ))}
                </ul>
              ) : <p className="small muted">Nothing on your list fits yet. {canEditCampaignData(s.role) ? <Link href="/engage">Add events, trips and roles</Link> : "Ask an admin to add events, trips and roles"}, or add this person&rsquo;s interests.</p>}

              </div>
              {p.stage !== "IDENTIFIED" && (
                <div>
                <>
                  <h3 className="eng-h">Giving opportunities</h3>
                  {giftOpps.length ? (
                    <ul className="pals eng">
                      {giftOpps.map(({ o, m }) => (
                        <li key={o.id}>
                          <span><b>{o.title}{o.amount ? ` · ${moneyFull(Number(o.amount))}` : ""}</b><span className="small muted">{m.why.join("; ")}</span></span>
                          <form action={inviteDonor}><input type="hidden" name="prospectId" value={p.id} /><input type="hidden" name="opportunityId" value={o.id} /><button className="btn ghost sm">Shared</button></form>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="small muted">No giving opportunity fits their interests and capacity yet{p.priority ? `. They care most about ${p.priority.name}` : ""}.{canEditCampaignData(s.role) ? <> <Link href="/engage">Add naming and fund opportunities</Link>.</> : ""}</p>}
                </>
                </div>
              )}
              <div>
              <h3 className="eng-h">Ways they could give</h3>
              <ul className="pals eng">
                {giveWays.map((w) => <li key={w.key}><span><b>{w.name}</b><span className="small muted">{w.why} <Link href={`/learn/vehicles#${w.key}`}>How it works</Link></span></span></li>)}
              </ul>
              <p className="small muted">Suggestions only. Donors should confirm tax details with their own advisor.</p>
              </div>
              </div>

              {p.invitations.length > 0 && (
                <>
                  <h3 className="eng-h">Invitations</h3>
                  <ul className="pals eng">
                    {p.invitations.slice(0, 6).map((v) => (
                      <li key={v.id}>
                        <span><b>{v.title}</b><span className={"small " + (v.status === "ATTENDED" ? "okt" : "muted")}>{v.status === "ATTENDED" ? "Took part" : v.status === "DECLINED" ? "Declined" : `Invited ${formatDate(v.createdAt)}`}</span></span>
                        {v.status === "INVITED" ? (
                          <span className="inv-acts">
                            <form action={setInvitation}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value="ATTENDED" /><button className="btn ghost sm">Came</button></form>
                            <form action={setInvitation}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value="DECLINED" /><button className="linkbtn small">Declined</button></form>
                          </span>
                        ) : (
                          <form action={setInvitation}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="status" value="INVITED" /><button className="linkbtn small">Undo</button></form>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <ActionForm action={suggestWays} submitLabel={aiEnabled() ? "Suggest more ways with AI" : "Find the best fits"} className="form one">
                <input type="hidden" name="prospectId" value={p.id} />
              </ActionForm>
            </section>
          </div>

          <aside className="tl-side">
            <section className="nextcard">
              <b className="eyebrow">Next step</b>
              <p>{next}</p>
              {p.followUpOn && <p className={"nc-due " + todo.when}>{dueLabel(todo, p.followUpOn)} · {formatDate(p.followUpOn)}</p>}
              <p className="nc-why">{todo.why}</p>
              <div className="nc-acts">
                <Link href={`/pipeline/${p.id}/rehearse`}>Prepare →</Link>
                {p.followUpOn && <a href={`/api/followup-ics?id=${p.id}`}>Add to calendar</a>}
              </div>
            </section>

            <section className="panel" id="reminder" aria-labelledby="rmh">
              <h2 id="rmh">{p.followUpOn ? "Change the reminder" : "Set a reminder"}</h2>
              <ActionForm action={setFollowUp} submitLabel={p.followUpOn ? "Save reminder" : "Set reminder"} className="form one">
                <input type="hidden" name="prospectId" value={p.id} />
                <Field name="followUpOn" id="rm_on" label="Follow up on" type="date" defaultValue={(p.followUpOn ?? new Date(suggested + "T00:00:00Z")).toISOString().slice(0, 10)} />
                <Field name="followUpNote" id="rm_note" label="What you'll do" defaultValue={p.followUpNote || (lastReport?.nextStep ?? "")} hint={`Suggested for this stage: ${nextMove({ ...p, ask: Number(p.ask) }, today).text}`} />
              </ActionForm>
              {p.followUpOn && (
                <div className="small rm-acts">
                  <form action={snoozeFollowUp} className="inline"><input type="hidden" name="prospectId" value={p.id} /><input type="hidden" name="days" value="7" /><button className="linkbtn small">Snooze a week</button></form>
                  {" · "}
                  <form action={clearFollowUp} className="inline"><input type="hidden" name="prospectId" value={p.id} /><button className="linkbtn small">Remove reminder</button></form>
                </div>
              )}
            </section>

            {staff && p.stewardTasks.length > 0 && (
              <section className="panel" id="steward" aria-labelledby="sth">
                <h2 id="sth">Stewardship</h2>
                <ul className="quick">
                  {p.stewardTasks.map((t) => <li key={t.id}><span>{t.title}</span><span className={"small " + (t.dueOn < todayUTC() ? "late" : "muted")}>{t.dueOn < todayUTC() ? "Was due " : "Due "}{formatDate(t.dueOn)}</span></li>)}
                </ul>
                <p className="small"><Link href="/pipeline/stewardship">Mark steps done</Link></p>
              </section>
            )}

            <section className="panel" id="evaluation" aria-labelledby="evh">
              <div className="vh"><h2 id="evh">Evaluation</h2><Link href="/evaluate" className="small">All donors →</Link></div>
              <EvaluationView e={evaluate(toEvaluable(p))} compact />
            </section>

            <section className="panel" aria-labelledby="pa">
              <div className="vh"><h2 id="pa">People around {p.name.replace(/^the\s+/i, "The ").split(" ")[0] === "The" ? "them" : p.name.split(" ")[0]}</h2><span className="small muted">from all reports</span></div>
              {people.length ? (
                <ul className="pals">
                  {people.slice(0, 8).map((x) => (
                    <li key={x.id}><span className="pava sm" aria-hidden="true">{initials(x.name)}</span><span><Link href={`/pipeline/${x.id}`}><b>{x.name}</b></Link><span className="small muted">{x.why} · {STAGE_LABEL[x.stage as keyof typeof STAGE_LABEL]}</span></span></li>
                  ))}
                </ul>
              ) : <p className="small muted">No connections yet. When anyone names {p.name.split(" ")[0]} in a contact report, or you import relationships, they show up here.</p>}
              {closeTo && <p className="idea">Idea: {closeTo.name} is {closeTo.stage === "CLOSED" ? "already a donor" : "close to a gift"}. Ask them to join a visit or host a dinner with {p.name.split(" ")[0]}.</p>}
            </section>


          </aside>
        </div>
      </div>
    </main>
  );
}
