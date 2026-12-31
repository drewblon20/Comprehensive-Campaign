import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { db } from "@/lib/db";
import { isStaff, seesAllProspects } from "@/lib/permissions";
import { formatDate, todayUTC } from "@/lib/dates";
import { money, moneyFull } from "@/lib/format";
import { askHistory, ASK_SHORT, decisionState, isOpen, VEHICLE_LABEL } from "@/lib/asks";
import { redirect } from "next/navigation";

export const metadata = { title: "Asks" };

const VIEWS = [["open", "Open"], ["due", "Decision due or late"], ["decided", "Decided"], ["all", "All"]] as const;

export default async function Asks({ searchParams }: { searchParams: Promise<{ v?: string; who?: string }> }) {
  const s = await requireFeature("PIPELINE");
  if (!isStaff(s.role)) redirect("/pipeline");
  const sp = await searchParams;
  const v = VIEWS.some(([k]) => k === sp.v) ? sp.v! : "open";
  const all = seesAllProspects(s);
  const mineOnly = !all || sp.who === "me";
  const today = todayUTC();
  const asks = await db.ask.findMany({
    where: { campaign: { orgId: s.org.id }, ...(mineOnly ? { OR: [{ solicitorId: s.user.id }, { prospect: { ownerId: s.user.id } }] } : {}) },
    include: { prospect: { select: { id: true, name: true, owner: { select: { name: true } } } }, priority: { select: { name: true } } },
    orderBy: [{ decisionBy: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
  });
  const rows = asks.map((a) => ({ ...a, amount: Number(a.amount), committed: a.committed == null ? null : Number(a.committed) }));
  const open = rows.filter((a) => isOpen(a.status));
  const due = open.filter((a) => decisionState(a, today));
  const list = v === "open" ? open : v === "due" ? due : v === "decided" ? rows.filter((a) => !isOpen(a.status)) : rows;
  const h = askHistory(rows);
  const presented = open.filter((a) => a.status === "PRESENTED");
  const q = (k: string) => `/pipeline/asks?v=${k}${sp.who === "me" ? "&who=me" : ""}`;

  return (
    <main className="band">
      <div className="wrap stackgap">
        <div className="vh">
          <div>
            <h1>Asks</h1>
            <p className="muted">Every solicitation: what was asked, for what, when the donor is expected to decide and what came of it. Add asks from each donor&rsquo;s page{s.org.features.includes("STRATEGIST") ? "; open opportunities in a connected Salesforce come in on each sync" : ""}.</p>
          </div>
        </div>
        <div className="contrib">
          <div><b>{open.length}</b><span>open {open.length === 1 ? "ask" : "asks"}, {money(open.reduce((t, a) => t + a.amount, 0))} in all</span></div>
          <div><b>{presented.length}</b><span>awaiting a decision, {money(presented.reduce((t, a) => t + a.amount, 0))}</span></div>
          <div><b>{due.length}</b><span>{due.length === 1 ? "decision" : "decisions"} due in two weeks or already late</span></div>
          <div><b>{h.rate === null ? "–" : `${Math.round(h.rate * 100)}%`}</b><span>{h.decided ? `of ${h.decided} decided asks accepted` : "accepted, once asks are decided"}</span></div>
        </div>
        <nav className="chips" aria-label="Show">
          {VIEWS.map(([k, l]) => <Link key={k} href={q(k)} aria-current={v === k ? "page" : undefined}>{l}</Link>)}
          {all && <Link href={`/pipeline/asks?v=${v}${sp.who === "me" ? "" : "&who=me"}`} aria-current={sp.who === "me" ? "page" : undefined}>Only mine</Link>}
        </nav>
        <div className="panel scroll">
          {list.length ? (
            <table className="stack">
              <thead><tr><th>Donor</th><th className="n">Amount</th><th>For</th><th>Status</th><th>Decision</th><th>Solicitor</th><th /></tr></thead>
              <tbody>
                {list.map((a) => {
                  const d = decisionState(a, today);
                  return (
                    <tr key={a.id}>
                      <td data-l="Donor"><Link href={`/pipeline/${a.prospect.id}#asks`}><b>{a.prospect.name}</b></Link>{a.priority && <><br /><span className="small muted">{a.priority.name}</span></>}</td>
                      <td data-l="Amount" className="n">{moneyFull(a.amount)}{a.status === "ACCEPTED" && a.committed && a.committed !== a.amount && <><br /><span className="small muted">{moneyFull(a.committed)} committed</span></>}</td>
                      <td data-l="For">{a.purpose}{a.vehicle && <><br /><span className="small muted">{VEHICLE_LABEL[a.vehicle]}</span></>}</td>
                      <td data-l="Status"><span className={"tag" + (a.status === "PRESENTED" ? " hot" : a.status === "ACCEPTED" ? " ok" : "")}>{ASK_SHORT[a.status]}</span>{a.externalId && <><br /><span className="small muted">{a.crmStage || a.crm}</span></>}</td>
                      <td data-l="Decision">{a.decidedOn ? formatDate(a.decidedOn) : a.decisionBy ? <span className={d === "late" ? "late" : d === "soon" ? "nm urgent" : ""}>{d === "late" ? "Late: " : ""}{formatDate(a.decisionBy)}</span> : <span className="muted small">No date</span>}</td>
                      <td data-l="Solicitor">{a.solicitorName || a.prospect.owner?.name || <span className="muted">–</span>}</td>
                      <td className="acts"><Link href={`/pipeline/${a.prospect.id}#asks`} className="btn ghost sm">Open</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p className="empty">{rows.length ? "No asks in this view." : "No asks yet. Open a donor and choose Add an ask when you start preparing a proposal."}</p>}
        </div>
      </div>
    </main>
  );
}
