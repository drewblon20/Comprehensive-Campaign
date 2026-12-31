import Link from "next/link";
import { redirect } from "next/navigation";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageTeam, isStaff, seesAllProspects } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { moneyFull } from "@/lib/format";
import { dueState, planOf, planText, PLAN_WINDOW_DAYS } from "@/lib/stewardship";
import { planStewardship } from "@/lib/steward-plan";
import { completeStep, saveStewardPlan, skipStep } from "@/app/steward-actions";
import { ActionForm } from "@/components/ActionForm";

export const metadata = { title: "Stewardship" };

export default async function Stewardship({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const s = await requireFeature("PIPELINE");
  if (!isStaff(s.role)) redirect("/pipeline");
  const sp = await searchParams;
  const all = seesAllProspects(s);
  const team = all && sp.who === "team";
  const c = await db.campaign.findUnique({ where: { orgId: s.org.id }, select: { id: true, stewardMin: true, stewardPlan: true } });
  if (!c) redirect("/pipeline");
  await planStewardship(c.id);
  const today = todayUTC();
  const horizon = new Date(today.getTime() + 60 * 86_400_000);
  const scope = team ? {} : { OR: [{ ownerId: s.user.id }, { prospect: { ownerId: s.user.id } }] };
  const [open, done] = await Promise.all([
    db.stewardTask.findMany({ where: { campaignId: c.id, doneOn: null, dueOn: { lte: horizon }, ...scope }, orderBy: { dueOn: "asc" }, include: { prospect: { select: { id: true, name: true, owner: { select: { name: true } } } }, gift: { select: { amount: true, date: true } } }, take: 300 }),
    db.stewardTask.findMany({ where: { campaignId: c.id, doneOn: { not: null }, ...scope }, orderBy: { doneOn: "desc" }, include: { prospect: { select: { id: true, name: true } } }, take: 15 }),
  ]);
  const late = open.filter((t) => dueState(t.dueOn, today) === "late");
  const soon = open.filter((t) => ["today", "week"].includes(dueState(t.dueOn, today)));
  const later = open.filter((t) => dueState(t.dueOn, today) === "later");
  const plan = planOf(c.stewardPlan);
  const custom = Array.isArray(c.stewardPlan) && c.stewardPlan.length > 0;

  const List = ({ title, items, tone }: { title: string; items: typeof open; tone?: string }) => items.length ? (
    <div className={"tgroup" + (tone ? " " + tone : "")}>
      <h3>{title} <span className="muted small">{items.length}</span></h3>
      <ul className="tcards">
        {items.map((t) => (
          <li key={t.id} className={tone === "urgent" ? "over" : undefined}>
            <div className="tc-head">
              <Link href={`/pipeline/${t.prospect.id}`}><b>{t.prospect.name}</b></Link>
              <span className="tag">{t.title}</span>
              {t.gift && <span className="small muted">for {moneyFull(Number(t.gift.amount))} on {formatDate(t.gift.date)}</span>}
              {team && t.prospect.owner && <span className="small muted">· {t.prospect.owner.name}</span>}
              <span className={"due " + (dueState(t.dueOn, today) === "late" ? "overdue" : dueState(t.dueOn, today))}>{dueState(t.dueOn, today) === "late" ? `Was due ${formatDate(t.dueOn)}` : dueState(t.dueOn, today) === "today" ? "Due today" : `Due ${formatDate(t.dueOn)}`}</span>
            </div>
            <div className="tc-acts">
              <details className="inline-d">
                <summary className="btn sm">Done</summary>
                <ActionForm action={completeStep} submitLabel="Mark it done" className="form">
                  <input type="hidden" name="id" value={t.id} />
                  <label className="field wide" htmlFor={`n_${t.id}`}><span>What happened (optional)</span><input id={`n_${t.id}`} name="note" /></label>
                  <label className="check"><input type="checkbox" name="log" defaultChecked /> Log it on {t.prospect.name}&rsquo;s timeline</label>
                </ActionForm>
              </details>
              <form action={skipStep} className="inline"><input type="hidden" name="id" value={t.id} /><button className="btn ghost sm">Skip</button></form>
            </div>
          </li>
        ))}
      </ul>
    </div>
  ) : null;

  return (
    <main className="band">
      <div className="wrap stackgap">
        <div className="vh">
          <div>
            <h1>Stewardship</h1>
            <p className="muted">What you promised after each gift, and when: the thank-you, the impact report, the anniversary and the next conversation. Every gift of {moneyFull(Number(c.stewardMin))} or more gets a plan as soon as it&rsquo;s recorded or synced, for gifts made in the last {PLAN_WINDOW_DAYS} days.</p>
          </div>
        </div>
        {all && (
          <nav className="chips" aria-label="Show">
            <Link href="/pipeline/stewardship" aria-current={!team ? "page" : undefined}>Mine</Link>
            <Link href="/pipeline/stewardship?who=team" aria-current={team ? "page" : undefined}>Whole team</Link>
          </nav>
        )}
        <section className="panel todo" aria-label="Stewardship steps">
          {open.length ? (
            <>
              <List title="Late" items={late} tone="urgent" />
              <List title="Due this week" items={soon} />
              <List title="Next 60 days" items={later} />
            </>
          ) : <p className="empty">Nothing due in the next 60 days{team ? " for the team" : ""}. New gifts of {moneyFull(Number(c.stewardMin))} or more will add steps here.</p>}
        </section>
        {done.length > 0 && (
          <section className="panel" aria-labelledby="dn">
            <h2 id="dn">Recently done</h2>
            <ul className="quick">
              {done.map((t) => (
                <li key={t.id}>
                  <span><Link href={`/pipeline/${t.prospect.id}`}>{t.prospect.name}</Link>: {t.title}{t.skipped ? " (skipped)" : ""}{t.note ? ` · ${t.note}` : ""}</span>
                  <span className="muted small">{formatDate(t.doneOn!)}{t.doneByName ? `, ${t.doneByName}` : ""} <form action={skipStep} className="inline"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="undo" value="1" /><button className="linkbtn small">Reopen</button></form></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="panel" aria-labelledby="pl">
          <h2 id="pl">The plan {custom ? "your team set" : "(the standard one)"}</h2>
          <ol className="small">{[...plan].sort((a, b) => a.days - b.days).map((p) => <li key={p.title}><b>{p.title}</b>: {p.days === 0 ? "the day of the gift" : `${p.days} days after the gift`}</li>)}</ol>
          {canManageTeam(s.role) ? (
            <details>
              <summary className="btn ghost sm">Change the plan</summary>
              <ActionForm action={saveStewardPlan} submitLabel="Save the plan" className="form">
                <label className="field" htmlFor="sp_min"><span>Smallest gift that gets a plan ($)</span><input id="sp_min" name="min" defaultValue={Number(c.stewardMin)} inputMode="numeric" /></label>
                <label className="field wide" htmlFor="sp_plan"><span>Steps, one a line: days after the gift | what to do</span><textarea id="sp_plan" name="plan" rows={8} defaultValue={planText(plan)} /></label>
                <p className="small muted">Leave the steps empty to go back to the standard plan. Changes apply to new gifts; plans already made keep their steps.</p>
              </ActionForm>
            </details>
          ) : <p className="small muted">Owners and admins can change the plan and the gift amount it starts at.</p>}
        </section>
      </div>
    </main>
  );
}
