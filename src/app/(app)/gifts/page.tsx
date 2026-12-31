import { crmLabel } from "@/lib/crm";
import Link from "next/link";
import { requireFeature } from "@/lib/auth";
import { loadCampaign } from "@/lib/data";
import { totals } from "@/lib/campaign";
import { formatDate, todayUTC } from "@/lib/dates";
import { money, moneyFull } from "@/lib/format";
import { canEditCampaignData } from "@/lib/permissions";

export const metadata = { title: "Gifts" };

export default async function Gifts() {
  const s = await requireFeature("GIFTS", canEditCampaignData);
  const c = await loadCampaign(s.org.id);
  const t = totals(c.goal, c.startDate, c.endDate, todayUTC(), c.gifts);
  const prio = new Map(c.priorities.map((p) => [p.id, p.name]));
  return (
    <main className="band">
      <div className="wrap">
        <div className="vh">
          <div>
            <h1>Gifts and pledges</h1>
            <p className="muted">Every commitment counts toward the goal. Pledges are paid over time, so track them until the cash arrives.</p>
          </div>
          <Link href="/gifts/new" className="btn">Record a gift</Link>
        </div>
        <div className="kpis">
          <div><b>{money(t.committed)}</b><span>committed</span></div>
          <div><b>{money(t.cash)}</b><span>cash received</span></div>
          <div><b>{money(t.pledged)}</b><span>pledged, to be paid</span></div>
          <div><b>{t.giftsCounted.toLocaleString("en-US")}</b><span>gifts counted</span></div>
        </div>
        <div className="panel scroll">
          {c.gifts.length ? (
            <table className="stack">
              <thead><tr><th>Date</th><th>Donor</th><th className="n">Amount</th><th>Type</th><th>Priority</th><th>Came from</th><th /></tr></thead>
              <tbody>
                {c.gifts.map((g) => (
                  <tr key={g.id}>
                    <td data-l="Date">{formatDate(g.date)}</td>
                    <td data-l="Donor"><b>{g.donorName}</b>{g.giftCount > 1 && <span className="muted small"> · {g.giftCount.toLocaleString("en-US")} gifts</span>}</td>
                    <td data-l="Amount" className="n">{moneyFull(g.amount)}</td>
                    <td data-l="Type"><span className={"tag" + (g.kind === "CASH" ? " dark" : "")}>{g.kind === "CASH" ? "Cash" : "Pledge"}</span></td>
                    <td data-l="Priority">{g.priorityId ? prio.get(g.priorityId) : "Unrestricted"}</td>
                    <td data-l="Came from">{crmLabel(g.source)}</td>
                    <td className="acts"><Link href={`/gifts/${g.id}`} className="btn ghost sm">Edit</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">No gifts recorded yet.</p>
          )}
        </div>
      </div>
    </main>
  );
}
