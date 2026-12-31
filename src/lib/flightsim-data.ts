import "server-only";
// Everything the campaign flight simulator starts from, read from the campaign itself.
import { db } from "@/lib/db";
import { loadCampaign } from "@/lib/data";
import { giftBands, totals } from "@/lib/campaign";
import { askHistory, decisionState } from "@/lib/asks";
import { assumptionsFrom, itemsFrom, type SimInput } from "@/lib/flightsim";

const DAY = 86_400_000;
/** When the campaign has too little history to say, a common planning figure for a frontline major-gift officer. */
export const DEFAULT_PER_OFFICER_YEAR = 1_000_000;

export type SimAction = { title: string; body: string; href: string };

export async function simData(orgId: string, today: Date) {
  const c = await loadCampaign(orgId);
  const t = totals(c.goal, c.startDate, c.endDate, today, c.gifts);
  const bands = giftBands(c.goal, c.gifts, c.prospects).map((b) => ({ min: b.min, count: b.count, secured: b.secured }));
  const asks = (await db.ask.findMany({ where: { campaignId: c.id }, select: { prospectId: true, amount: true, committed: true, status: true, decisionBy: true } })).map((a) => ({ ...a, amount: Number(a.amount), committed: a.committed == null ? null : Number(a.committed) }));
  const history = askHistory(asks);
  const { a, fromHistory } = assumptionsFrom(history);
  const { items, noAsk, active } = itemsFrom(c.prospects, asks);

  // What one officer has brought in per year so far: committed in the campaign window, across officers with donors.
  const inWindow = c.gifts.filter((g) => g.date >= c.startDate && g.date <= today).reduce((s, g) => s + g.amount, 0);
  const officers = new Set(c.prospects.map((p) => p.ownerId).filter(Boolean)).size;
  const years = (today.getTime() - c.startDate.getTime()) / (365.25 * DAY);
  const measured = officers && years >= 0.5 && inWindow > 0 ? inWindow / officers / years : null;
  const perOfficerYear = Math.round(measured ?? DEFAULT_PER_OFFICER_YEAR);

  const input: SimInput = { goal: c.goal, committed: t.committed, today, end: c.endDate, items, perOfficerYear, bands };

  // Actions that close the gap, from the same data, each with where to do it.
  const actions: SimAction[] = [];
  const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  const open = c.prospects.filter((p) => p.stage !== "CLOSED");
  const askReadyQuiet = open.filter((p) => p.stage === "ASK_READY" && (!p.lastContact || today.getTime() - p.lastContact.getTime() > 90 * DAY));
  if (askReadyQuiet.length) actions.push({ title: `Re-engage ${askReadyQuiet.length} ask-ready ${askReadyQuiet.length === 1 ? "donor" : "donors"}`, body: `${money(askReadyQuiet.reduce((s, p) => s + p.ask, 0))} in asks are ready to make, but nobody has been in touch for 90 days or more.`, href: "/pipeline?queue=askready" });
  const late = asks.filter((x) => x.status === "PRESENTED" && decisionState(x, today) === "late");
  if (late.length) actions.push({ title: `Follow up on ${late.length} late ${late.length === 1 ? "decision" : "decisions"}`, body: `${money(late.reduce((s, x) => s + x.amount, 0))} in asks are past the date the donor was expected to decide.`, href: "/pipeline/asks?v=due" });
  const short = bands.map((b) => ({ ...b, need: b.count - b.secured })).filter((b) => b.need > 0).sort((x, y) => y.need * y.min - x.need * x.min)[0];
  if (short) {
    const able = open.filter((p) => (p.stage === "IDENTIFIED" || p.stage === "CULTIVATING") && Math.max(Number(p.capacity ?? 0), p.ask) >= short.min && !asks.some((x) => x.prospectId === p.id && (x.status === "PLANNED" || x.status === "PRESENTED")));
    actions.push({ title: `The biggest gap: gifts of ${money(short.min)} or more`, body: `The gift chart needs ${short.need} more at this level.${able.length ? ` ${able.length} ${able.length === 1 ? "donor" : "donors"} in cultivation could give at it: start preparing asks.` : " No donor in the pipeline has the capacity or ask for it yet: that's a research job first."}`, href: "/campaign" });
  }
  if (noAsk) actions.push({ title: `Set an ask amount on ${noAsk} ${noAsk === 1 ? "donor" : "donors"}`, body: `${noAsk} of ${active} active donors have no ask amount and no open ask, so the simulator can't count them. The range is low by whatever they would give.`, href: "/pipeline" });

  return { campaign: { name: c.name, goal: c.goal, end: c.endDate }, input, assumptions: a, fromHistory, history, measured: measured !== null, actions, coverage: { active, noAsk, asks: asks.length, withDates: asks.filter((x) => x.decisionBy).length } };
}
