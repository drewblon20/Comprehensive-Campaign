// Pure campaign math: no database access, so it is easy to test.
import { daysBetween } from "./dates";
import { money } from "./format";

export type GiftInput = {
  donorName: string;
  amount: number;
  kind: "CASH" | "PLEDGE";
  source: string;
  priorityId: string | null;
  giftCount: number;
};

export type ProspectInput = {
  name: string;
  ask: number;
  stage: "IDENTIFIED" | "CULTIVATING" | "ASK_READY" | "ASKED" | "CLOSED";
  lastContact: Date | null;
};

export type PriorityInput = { id: string; name: string; goal: number };

export type Band = {
  /** Smallest gift at this level */
  min: number;
  /** Gifts needed at this level */
  count: number;
  /** Donors whose total giving falls in this level */
  secured: number;
  /** Open prospects whose ask falls in this level */
  prospects: number;
  /** Prospects a healthy campaign has for this level (3 to 4 per gift) */
  prospectsNeeded: number;
};

// Classic gift range chart: the lead gift is about 15% of the goal, and each
// level below asks for roughly twice as many gifts at about half the size.
const SPEC: [number, number][] = [
  [0.15, 1],
  [0.075, 2],
  [0.04, 4],
  [0.02, 8],
  [0.01, 12],
  [0.005, 20],
  [0.0025, 40],
];
const NICE = [1, 1.25, 1.5, 2, 2.5, 3, 3.75, 4, 5, 6, 7.5, 8, 10];

export function niceAmount(v: number): number {
  if (v <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return NICE.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a)) * p;
}

/** Total given per individual donor; grouped rows (giftCount > 1) are excluded. */
export function donorTotals(gifts: GiftInput[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const g of gifts) {
    if (g.giftCount !== 1) continue;
    const key = g.donorName.trim().toLowerCase();
    totals.set(key, (totals.get(key) ?? 0) + g.amount);
  }
  return totals;
}

export function giftBands(goal: number, gifts: GiftInput[], prospects: ProspectInput[]): Band[] {
  const totals = [...donorTotals(gifts).values()];
  const open = prospects.filter((p) => p.stage !== "CLOSED");
  const bands = SPEC.map(([f, count]) => ({ min: niceAmount(goal * f), count }));
  return bands.map((b, i) => {
    const hi = i === 0 ? Infinity : bands[i - 1].min;
    const inBand = (v: number) => v >= b.min && v < hi;
    return {
      ...b,
      secured: totals.filter(inBand).length,
      prospects: open.filter((p) => inBand(p.ask)).length,
      prospectsNeeded: b.count * (i < 2 ? 4 : 3),
    };
  });
}

export type Totals = {
  committed: number;
  cash: number;
  pledged: number;
  goal: number;
  pctOfGoal: number;
  timePct: number;
  daysLeft: number;
  giftsCounted: number;
};

export function totals(goal: number, start: Date, end: Date, today: Date, gifts: GiftInput[]): Totals {
  const committed = sum(gifts.map((g) => g.amount));
  const cash = sum(gifts.filter((g) => g.kind === "CASH").map((g) => g.amount));
  const span = daysBetween(start, end);
  const gone = Math.min(span, Math.max(0, daysBetween(start, today)));
  return {
    committed,
    cash,
    pledged: committed - cash,
    goal,
    pctOfGoal: pct(committed, goal),
    timePct: span > 0 ? (gone / span) * 100 : 0,
    daysLeft: Math.max(0, daysBetween(today, end)),
    giftsCounted: sum(gifts.map((g) => g.giftCount)),
  };
}

export function byPriority(priorities: PriorityInput[], gifts: GiftInput[]) {
  return priorities.map((p) => {
    const raised = sum(gifts.filter((g) => g.priorityId === p.id).map((g) => g.amount));
    return { ...p, raised, pct: pct(raised, p.goal) };
  });
}

export function bySource(gifts: GiftInput[]) {
  const m = new Map<string, number>();
  for (const g of gifts) m.set(g.source, (m.get(g.source) ?? 0) + g.amount);
  return [...m.entries()].map(([source, amount]) => ({ source, amount })).sort((a, b) => b.amount - a.amount);
}

export type Insight = { title: string; body: string; warn: boolean };

export function insights(args: {
  totals: Totals;
  bands: Band[];
  prospects: ProspectInput[];
  priorities: ReturnType<typeof byPriority>;
  gifts: GiftInput[];
  today: Date;
  staleDays?: number;
}): Insight[] {
  const { totals: t, bands, prospects, priorities, gifts, today } = args;
  const staleDays = args.staleDays ?? 60;
  const out: Insight[] = [];

  if (t.goal > 0) {
    const diff = t.committed - (t.goal * t.timePct) / 100;
    out.push({
      title: diff >= 0 ? "Ahead of pace" : "Behind pace",
      warn: diff < 0,
      body: `You have ${Math.round(t.pctOfGoal)}% of the goal with ${Math.round(t.timePct)}% of the time gone, ${money(Math.abs(diff))} ${diff >= 0 ? "ahead of" : "behind"} a straight-line pace.`,
    });
  }

  const gap = bands
    .map((b) => ({ b, missing: Math.max(0, b.count - b.secured) }))
    .map((x) => ({ ...x, value: x.missing * x.b.min }))
    .sort((a, b) => b.value - a.value)[0];
  if (gap && gap.value > 0) {
    const { b, missing } = gap;
    out.push({
      title: `Biggest gap: ${money(b.min)} gifts`,
      warn: true,
      body: `You still need ${missing} gift${missing === 1 ? "" : "s"} at this level (${money(gap.value)}) and have ${b.prospects} open prospect${b.prospects === 1 ? "" : "s"}. Most campaigns need about ${missing * 3}.`,
    });
  }

  const stale = prospects.filter(
    (p) => p.stage !== "CLOSED" && (!p.lastContact || daysBetween(p.lastContact, today) > staleDays),
  );
  if (stale.length) {
    const names = stale.slice(0, 3).map((p) => p.name).join(", ");
    out.push({
      title: `${stale.length} prospect${stale.length === 1 ? "" : "s"} gone quiet`,
      warn: true,
      body: `${names}${stale.length > 3 ? ` and ${stale.length - 3} more` : ""}: no contact in over ${staleDays} days.`,
    });
  }

  const behind = [...priorities].filter((p) => p.goal > 0).sort((a, b) => a.pct - b.pct)[0];
  if (behind) {
    out.push({
      title: `Most behind: ${behind.name}`,
      warn: false,
      body: `${Math.round(behind.pct)}% funded. Give it the next podcast ask and a news story.`,
    });
  }

  const pod = gifts.filter((g) => g.source === "Podcast");
  if (pod.length) {
    out.push({
      title: "The podcast is working",
      warn: false,
      body: `${money(sum(pod.map((g) => g.amount)))} from ${pod.length} gift${pod.length === 1 ? "" : "s"} where the donor heard an episode first.`,
    });
  }

  if (t.pledged > 0) {
    out.push({
      title: `${money(t.pledged)} pledged, not yet paid`,
      warn: false,
      body: "Send pledge reminders with each payment schedule, and a thank-you with every payment.",
    });
  }

  return out;
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
