// "My contribution" and, for owners and admins, every officer's part, on the Campaign progress page.
import Link from "next/link";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { active, officerStats, prevQuarterStart, type OfficerRow } from "@/lib/contribution";

type Camp = { id: string; startDate: Date; gifts: { prospectId: string | null; amount: number; giftCount: number; date: Date }[]; prospects: { id: string; ownerId: string | null; stage: string; ask: number; lastContact: Date | null }[] };

async function rows(orgId: string, c: Camp, today: Date) {
  const since = new Date(Math.min(prevQuarterStart(today).getTime(), today.getTime() - 90 * 86_400_000));
  const [members, asks, reports] = await Promise.all([
    db.membership.findMany({ where: { orgId }, select: { userId: true, title: true, user: { select: { name: true } } } }),
    // Asks recorded as asks count by their solicitor; a move to "Asked" counts only for a donor with no ask recorded.
    Promise.all([
      db.ask.findMany({ where: { campaignId: c.id, presentedOn: { gte: c.startDate }, status: { not: "PLANNED" } }, select: { solicitorId: true } }),
      db.stageEvent.findMany({ where: { to: "ASKED", at: { gte: c.startDate }, prospect: { campaignId: c.id, asks: { none: {} } } }, select: { userId: true } }),
    ]).then(([a, e]) => [...a.map((x) => ({ userId: x.solicitorId })), ...e]),
    db.contactReport.findMany({ where: { prospect: { campaignId: c.id }, date: { gte: since }, authorId: { not: null } }, select: { authorId: true, kind: true, date: true } }),
  ]);
  return officerStats({ members: members.map((m) => ({ userId: m.userId, name: m.user.name, title: m.title })), prospects: c.prospects, gifts: c.gifts, asks, reports, start: c.startDate, today });
}

const HEAD = ["Raised", "Gifts", "$25K+", "Asks", "Visits", "Contacts, 90 days", "Portfolio · open asks", "Quiet 6+ months"];
const trend = (now: number, before: number) => (now === before ? "same as last quarter" : `${now > before ? "up" : "down"} from ${before} last quarter`);

export async function MyContribution({ orgId, userId, c, committed, today }: { orgId: string; userId: string; c: Camp; committed: number; today: Date }) {
  const me = (await rows(orgId, c, today)).find((r) => r.userId === userId);
  if (!me) return null;
  const share = committed > 0 ? Math.round((me.raised / committed) * 100) : 0;
  return (
    <section className="panel" aria-labelledby="mine-h">
      <h2 id="mine-h">My contribution</h2>
      <p className="small muted">Your part of this campaign so far. Gifts count toward the officer who has the donor now; asks toward whoever moved the donor to Asked.</p>
      <div className="contrib">
        <div><b>{money(me.raised)}</b><span>from your donors{committed > 0 ? `, ${share}% of everything committed` : ""}</span></div>
        <div><b>{me.gifts.toLocaleString("en-US")}</b><span>{me.gifts === 1 ? "gift" : "gifts"}, {me.majorGifts} of $25,000 or more</span></div>
        <div><b>{me.asks}</b><span>{me.asks === 1 ? "ask" : "asks"} made</span></div>
        <div><b>{me.visitsQ}</b><span>{me.visitsQ === 1 ? "visit" : "visits"} this quarter, {trend(me.visitsQ, me.visitsPrevQ)}</span></div>
        <div><b>{me.contacts90}</b><span>visits, calls, emails and events in the last 90 days</span></div>
        <div><b>{me.donors}</b><span>{me.donors === 1 ? "donor" : "donors"} assigned to you, {money(me.openPipeline)} in open asks</span></div>
      </div>
      {me.quiet > 0 && <p className="msg warn" style={{ marginTop: 14 }}><b>{me.quiet} of your donors</b> {me.quiet === 1 ? "hasn't" : "haven't"} heard from you in six months or more. <Link href="/pipeline">See your pipeline</Link></p>}
    </section>
  );
}

export async function TeamContribution({ orgId, c, today }: { orgId: string; c: Camp; today: Date }) {
  const list = (await rows(orgId, c, today)).filter(active);
  const cell = (r: OfficerRow) => [money(r.raised), r.gifts.toLocaleString("en-US"), String(r.majorGifts), String(r.asks), `${r.visitsQ} (${r.visitsPrevQ})`, String(r.contacts90), `${r.donors} · ${money(r.openPipeline)}`, String(r.quiet)];
  return (
    <section className="panel" aria-labelledby="team-h">
      <h2 id="team-h">By officer</h2>
      <p className="small muted">Only owners and admins see this. Listed by name, not ranked: use it to see who needs support, not to compare. Visits show this quarter, with last quarter in brackets.</p>
      {list.length ? (
        <div className="tablewrap">
          <table className="stack">
            <thead><tr><th scope="col">Officer</th>{HEAD.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
            <tbody>{list.map((r) => <tr key={r.userId}><th scope="row">{r.name}{r.title && <span className="small muted"> · {r.title}</span>}</th>{cell(r).map((v, i) => <td key={i} data-l={HEAD[i]}>{v}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : <p className="muted">No officer has donors assigned or activity logged yet.</p>}
    </section>
  );
}
