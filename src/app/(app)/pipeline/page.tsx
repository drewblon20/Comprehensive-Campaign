import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { loadCampaign } from "@/lib/data";
import { sum } from "@/lib/campaign";
import { daysBetween, formatDate, todayUTC } from "@/lib/dates";
import { money, moneyFull, STAGES, STAGE_LABEL } from "@/lib/format";
import { canEditCampaignData, canManageTeam, isStaff, seesAllProspects } from "@/lib/permissions";
import { emailEnabled } from "@/lib/email";
import { dueLabel, planFollowUps, STAGE_MEANING, todoFor, type Todo } from "@/lib/followup";
import { snoozeFollowUp } from "@/app/followup-actions";
import { db } from "@/lib/db";
import { inQueue, QUEUES, type Queue } from "@/lib/stewardship";
import { decisionState } from "@/lib/asks";

export const metadata = { title: "Donor pipeline" };

export default async function Pipeline({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string; queue?: string; done?: string }> }) {
  const s = await requireFeature("PIPELINE");
  const { q = "", stage = "", queue: rawQueue = "", done = "" } = await searchParams;
  const queue = (QUEUES.some(([k]) => k === rawQueue) ? rawQueue : "") as Queue | "";
  const c = await loadCampaign(s.org.id);
  const staff = seesAllProspects(s);
  const today = todayUTC();
  const mine = staff ? c.prospects : c.prospects.filter((p) => p.ownerId === s.user.id);
  // The to-do list is always your own portfolio; leaders with none of their own see everyone's.
  const own = c.prospects.filter((p) => p.ownerId === s.user.id);
  const plan = planFollowUps(own.length || !staff ? own : mine, today);
  const doNow = [...plan.overdue, ...plan.today];
  const openAsks = isStaff(s.role) ? await db.ask.findMany({ where: { campaignId: c.id, status: "PRESENTED", decisionBy: { not: null } }, select: { prospectId: true, status: true, decisionBy: true } }) : [];
  const decisionDue = new Set(openAsks.filter((a) => decisionState(a, today)).map((a) => a.prospectId));
  const qp = (p: (typeof mine)[number]) => ({ ...p, capacity: p.capacity == null ? null : Number(p.capacity) });
  const counts = Object.fromEntries(QUEUES.map(([k]) => [k, mine.filter((p) => inQueue(k, qp(p), today, decisionDue.has(p.id))).length])) as Record<Queue, number>;
  const manager = canManageTeam(s.role);
  const team = manager ? await db.membership.findMany({ where: { orgId: s.org.id, role: { in: ["OWNER", "ADMIN", "STAFF"] } }, select: { userId: true, user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }) : [];
  const needle = q.trim().toLowerCase();
  const list = mine
    .filter((p) => !needle || `${p.name} ${p.owner?.name ?? ""} ${p.notes}`.toLowerCase().includes(needle))
    .filter((p) => !stage || p.stage === stage)
    .filter((p) => !queue || inQueue(queue, qp(p), today, decisionDue.has(p.id)))
    .sort((a, b) => (a.followUpOn?.getTime() ?? Infinity) - (b.followUpOn?.getTime() ?? Infinity) || STAGES.indexOf(b.stage) - STAGES.indexOf(a.stage) || b.ask - a.ask);
  const prio = new Map(c.priorities.map((p) => [p.id, p.name]));
  const showOwner = staff && !own.length;
  const nothingDue = !doNow.length && !plan.week.length && !plan.attention.length;

  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>{staff ? "Donor pipeline" : "My prospects"}</h1>
            <p className="muted">What to do next with each donor, when, and why it matters. Start at the top: overdue and due today first, then the rest of the week.</p>
          </div>
          <form className="tools" role="search">
            <input className="search" type="search" name="q" defaultValue={q} placeholder="Search prospects" aria-label="Search prospects" />
            <button type="submit" className="btn ghost sm">Search</button>
            {canManageTeam(s.role) && <Link href="/pipeline/handoff" className="btn ghost sm">Hand off donors</Link>}
            {canEditCampaignData(s.role) && seesAllProspects(s) && <Link href="/pipeline/import" className="btn ghost sm">Import from your CRM</Link>}
            <Link href="/pipeline/new" className="btn">Add prospect</Link>
          </form>
        </div>

        {done && <p className="msg ok" role="status">{done.slice(0, 160)}. The change is in the activity log.</p>}
        <details className="panel explain" open={c.prospects.length === 0}>
          <summary><b>How the Donors section works</b> <span className="muted small">Getting donors in, the stages, follow-ups and each tab</span></summary>
          <div className="explaingrid">
            <div>
              <h3>Getting your donors in</h3>
              <ul className="brief">
                <li><b>Import from your CRM.</b> Export a constituent list from Raiser&rsquo;s Edge, Salesforce, Bloomerang, DonorPerfect or another CRM as a CSV file and <Link href="/pipeline/import">import it</Link>. Gifts, contact reports and relationships can follow.</li>
                <li><b>Add one at a time.</b> Use <Link href="/pipeline/new">Add prospect</Link> for a new name or a donor you&rsquo;re about to meet.</li>
                <li><b>Handed to you.</b> A manager can move donors between officers with Hand off donors; the new officer gets a brief of everything that happened.</li>
              </ul>
              <p className="small muted">Your CRM stays the system of record. With a live Salesforce connection, donors, gifts, reports and asks update at each sync, and a manager can choose to send reports and asks logged here back to Salesforce. Otherwise, reports can be downloaded for your CRM team to load, and re-importing updates donors by their CRM ID instead of duplicating them.</p>
            </div>
            <div>
              <h3>The five stages</h3>
              <ol className="brief">
                {STAGES.map((st) => <li key={st}><b>{STAGE_LABEL[st]}:</b> {STAGE_MEANING[st]}.</li>)}
              </ol>
              <p className="small muted">Move a donor to the next stage when you log a contact. The stage sets what the next step is and which conversation you rehearse.</p>
            </div>
            <div>
              <h3>Follow-ups</h3>
              <ul className="brief">
                <li><b>Do now:</b> overdue or due today.</li>
                <li><b>This week:</b> due in the next seven days.</li>
                <li><b>Needs a plan:</b> no follow-up date yet, and the relationship needs attention. Open the donor and set the next step.</li>
              </ul>
              <p className="small muted">After any contact, log a short report and pick the next date. That date becomes your reminder here and in the Monday email.</p>
            </div>
            <div>
              <h3>The other tabs</h3>
              <ul className="brief">
                <li><b>Evaluate donors:</b> work out what kind of gift fits a donor: major, planned, future or annual.</li>
                {staff && s.org.features.includes("STRATEGIST") && <li><b>Research and strategy:</b> capacity and affinity scores for every donor, public-signal research and a campaign strategy brief.</li>}
                {staff && <li><b>Campaign progress:</b> the gift range chart and what the campaign still needs.</li>}
                {staff && s.org.features.includes("GIFTS") && <li><b>Gifts:</b> gifts and pledges recorded toward the campaign goal.</li>}
                {staff && <li><b>Ways to engage:</b> the events, visits and volunteer roles that move donors forward.</li>}
                <li><b>Each donor&rsquo;s page:</b> their timeline, contact reports, research and the <b>Prepare</b> button for rehearsing your next visit.</li>
              </ul>
            </div>
          </div>
        </details>

        <ol className="howto" aria-label="How this page works">
          <li><b>Do what&rsquo;s due.</b> Each card says what to do and why it matters now.</li>
          <li><b>Prepare before visits.</b> Read the brief and rehearse with a practice donor built from their record.</li>
          <li><b>Log it and set the next date.</b> After any contact, add a short report. The follow-up date becomes your next reminder.</li>
        </ol>

        <section className="panel todo" aria-labelledby="todo">
          <div className="vh">
            <h2 id="todo">{own.length || !staff ? "Your follow-ups" : "Team follow-ups"}</h2>
            <span className="small muted">
              {emailEnabled() ? "You also get a Monday email with the week’s follow-ups." : "Add any follow-up to your calendar so it reminds you there too."}
            </span>
          </div>
          {nothingDue ? (
            <p className="empty">Nothing due this week.{plan.unplanned ? ` ${plan.unplanned} ${plan.unplanned === 1 ? "donor has" : "donors have"} no follow-up date yet; open one below and set the next step.` : " Nice work."}</p>
          ) : (
            <>
              <Group title="Do now" tone="urgent" items={doNow} showOwner={showOwner} empty="Nothing overdue or due today." />
              <Group title="This week" items={plan.week} showOwner={showOwner} />
              <Group title="Needs a plan" hint="No follow-up date yet, and the relationship needs attention. Open the donor, decide the next step and set a date." items={plan.attention.slice(0, 6)} showOwner={showOwner} />
            </>
          )}
          {(plan.later > 0 || plan.unplanned > plan.attention.length) && (
            <p className="small muted">
              {plan.later ? `${plan.later} more ${plan.later === 1 ? "follow-up is" : "follow-ups are"} scheduled later. ` : ""}
              {plan.unplanned > plan.attention.length ? `${plan.unplanned - plan.attention.length} other ${plan.unplanned - plan.attention.length === 1 ? "donor has" : "donors have"} no date set.` : ""}
            </p>
          )}
        </section>

        <h2 className="sech">Where everyone stands</h2>
        <div className="stages explained">
          {STAGES.map((st) => {
            const ps = mine.filter((p) => p.stage === st);
            return (
              <Link key={st} href={stage === st ? "/pipeline" : `/pipeline?stage=${st}`} className={stage === st ? "on" : undefined} aria-current={stage === st ? "true" : undefined}>
                <span>{STAGE_LABEL[st]}</span>
                <b>{ps.length}</b>
                <span>{money(sum(ps.map((p) => p.ask)))}</span>
                <small>{STAGE_MEANING[st]}</small>
              </Link>
            );
          })}
        </div>

        <h2 className="sech">Queues</h2>
        <nav className="queues" aria-label="Queues">
          {QUEUES.filter(([k]) => k !== "unassigned" || staff).map(([k, label, why]) => (
            <Link key={k} href={queue === k ? "/pipeline" : `/pipeline?queue=${k}`} aria-current={queue === k ? "true" : undefined} title={why} className={counts[k] ? undefined : "zero"}>
              <b>{counts[k]}</b><span>{label}</span>
            </Link>
          ))}
        </nav>

        <form className="panel scroll" action="/pipeline/bulk" method="get">
          {stage && <p className="small">Showing {STAGE_LABEL[stage as keyof typeof STAGE_LABEL] ?? stage} only · <Link href="/pipeline">Show everyone</Link></p>}
          {queue && <p className="small">Showing <b>{QUEUES.find(([k]) => k === queue)![1]}</b>: {QUEUES.find(([k]) => k === queue)![2]} · <Link href="/pipeline">Show everyone</Link></p>}
          {manager && list.length > 0 && (
            <div className="bulkbar">
              <span className="small muted">Select donors, then:</span>
              <select name="act" aria-label="Action" defaultValue="reassign">
                <option value="reassign">Reassign to…</option>
                <option value="followup">Set a follow-up date</option>
              </select>
              <select name="to" aria-label="New officer" defaultValue="">
                <option value="">(choose an officer, to reassign)</option>
                {team.map((m) => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}
              </select>
              <input type="date" name="on" aria-label="Follow-up date" />
              <button className="btn ghost sm" type="submit">Preview</button>
            </div>
          )}
          {list.length ? (
            <table className="stack">
              <thead><tr>{manager && <th><span className="sr-only">Select</span></th>}<th>Prospect</th><th>Stage</th><th className="n">Ask</th><th>Owner</th><th>Next step</th><th>Follow-up</th><th /></tr></thead>
              <tbody>
                {list.map((p) => {
                  const d = p.lastContact ? daysBetween(p.lastContact, today) : null;
                  const stale = p.stage !== "CLOSED" && (d === null || d > 60);
                  const t = todoFor(p, today);
                  return (
                    <tr key={p.id}>
                      {manager && <td className="acts sel"><input type="checkbox" name="ids" value={p.id} aria-label={`Select ${p.name}`} /></td>}
                      <td data-l="Prospect"><Link href={`/pipeline/${p.id}`}><b>{p.name}</b></Link>{p.priorityId && <><br /><span className="muted small">{prio.get(p.priorityId)}</span></>}</td>
                      <td data-l="Stage"><span className={"tag" + (p.stage === "ASK_READY" ? " hot" : "")}>{STAGE_LABEL[p.stage]}</span></td>
                      <td data-l="Ask" className="n">{moneyFull(p.ask)}</td>
                      <td data-l="Owner">{p.owner?.name ?? <span className="muted">Unassigned</span>}</td>
                      <td data-l="Next step"><span className={t.when === "overdue" || t.when === "today" || (t.urgent && p.ownerId && p.stage !== "IDENTIFIED") ? "nm urgent" : "nm"}>{t.what}</span><br /><span className={"small " + (stale && p.ownerId && p.lastContact ? "late" : "muted")}>{d === null ? "Never contacted" : `Last contact ${d} days ago`}</span></td>
                      <td data-l="Follow-up">{p.followUpOn ? <span className={t.when === "overdue" ? "late" : t.when === "today" ? "nm urgent" : ""}>{formatDate(p.followUpOn)}</span> : <span className="muted small">Not set</span>}</td>
                      <td className="acts"><Link href={`/pipeline/${p.id}/rehearse`} className="btn sm">Prepare</Link> {isStaff(s.role) && <Link href={`/pipeline/${p.id}/research`} className="btn ghost sm">Research</Link>} <Link href={`/pipeline/${p.id}`} className="btn ghost sm">Open</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="empty">{needle || stage || queue ? "No prospects match." : staff ? "No prospects yet. Add the people who could make your largest gifts." : "No prospects are assigned to you yet."}</p>
          )}
        </form>
      </div>
    </main>
  );
}

type Row = Todo<Todo["p"] & { owner?: { name: string } | null }>;

function Group({ title, items, tone, hint, empty, showOwner }: { title: string; items: Row[]; tone?: "urgent"; hint?: string; empty?: string; showOwner: boolean }) {
  if (!items.length && !empty) return null;
  return (
    <div className={"tgroup" + (tone ? " " + tone : "")}>
      <h3>{title} <span className="muted small">{items.length || ""}</span></h3>
      {hint && <p className="small muted">{hint}</p>}
      {items.length ? (
        <ul className="tcards">
          {items.map((t) => (
            <li key={t.p.id} className={t.when === "overdue" ? "over" : undefined}>
              <div className="tc-head">
                <Link href={`/pipeline/${t.p.id}`}><b>{t.p.name}</b></Link>
                <span className="tag">{STAGE_LABEL[t.p.stage]}</span>
                {t.p.ask > 0 && <span className="small muted">{moneyFull(t.p.ask)} ask</span>}
                {showOwner && t.p.owner && <span className="small muted">· {t.p.owner.name}</span>}
                <span className={"due " + t.when}>{dueLabel(t, t.p.followUpOn)}</span>
              </div>
              <p className="tc-what"><span className="eyebrow">What to do</span>{t.what}</p>
              <p className="tc-why"><span className="eyebrow">Why</span>{t.why}</p>
              <div className="tc-acts">
                {t.meeting && <Link href={`/pipeline/${t.p.id}/rehearse`} className="btn sm">Prepare</Link>}
                <Link href={`/pipeline/${t.p.id}?log=1#log`} className={"btn sm" + (t.meeting ? " ghost" : "")}>{t.when === "none" ? "Set the next step" : "Done: log it"}</Link>
                {t.p.followUpOn && (
                  <>
                    <form action={snoozeFollowUp} className="inline">
                      <input type="hidden" name="prospectId" value={t.p.id} />
                      <input type="hidden" name="days" value="7" />
                      <button className="btn ghost sm">Snooze a week</button>
                    </form>
                    <a href={`/api/followup-ics?id=${t.p.id}`} className="small">Add to calendar</a>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="small muted">{empty}</p>}
    </div>
  );
}
