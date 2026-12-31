// The campaign flight simulator: what the campaign could reach by its end date if the assumptions hold, and how
// that changes when leaders change them. Deterministic and transparent on purpose: every number comes from the
// pipeline, the asks and a handful of assumptions anyone can read and change. It gives a range (conservative,
// expected, ambitious), never one number and never a probability of reaching the goal.

export type SimStage = "IDENTIFIED" | "CULTIVATING" | "ASK_READY" | "PRESENTED";
export const SIM_STAGES: SimStage[] = ["PRESENTED", "ASK_READY", "CULTIVATING", "IDENTIFIED"];
export const SIM_STAGE_LABEL: Record<SimStage, string> = { PRESENTED: "Asked, awaiting a decision", ASK_READY: "Ask ready (or an ask being prepared)", CULTIVATING: "Cultivating", IDENTIFIED: "Identified" };

export type Assumptions = {
  /** Share of asks that close, by where the donor stands (the expected case) */
  rate: Record<SimStage, number>;
  /** Months until a gift at each stage is typically committed */
  months: Record<SimStage, number>;
  /** What donors commit, as a share of what's asked */
  realized: number;
};

/** Common rules of thumb in campaign planning. Labelled as such on the page, and replaced by the team's own history once it has some. */
export const RULES_OF_THUMB: Assumptions = {
  rate: { PRESENTED: 0.5, ASK_READY: 0.3, CULTIVATING: 0.12, IDENTIFIED: 0.04 },
  months: { PRESENTED: 3, ASK_READY: 6, CULTIVATING: 12, IDENTIFIED: 24 },
  realized: 0.8,
};

/** The levers leaders move. All zero (or one) is the baseline. */
export type Levers = {
  /** Relative change to every close rate, e.g. 0.1 = 10% better */
  closeRate: number;
  /** Relative change to ask amounts, e.g. 0.25 = asks 25% larger */
  askSize: number;
  /** Multiplier on time to close: 0.75 = a quarter faster, 1.5 = half again slower */
  pace: number;
  /** Major-gift officers added now */
  addOfficers: number;
  /** Share of gifts of $100,000+ that slip past the end date */
  slip: number;
};
export const BASELINE: Levers = { closeRate: 0, askSize: 0, pace: 1, addOfficers: 0, slip: 0 };

export type Item = { id: string; name: string; amount: number; stage: SimStage; closeBy: Date | null };
export type SimInput = {
  goal: number;
  committed: number;
  today: Date;
  end: Date;
  items: Item[];
  /** Committed per officer per year so far in this campaign, used for added officers */
  perOfficerYear: number;
  bands: { min: number; count: number; secured: number }[];
};

export type Case = "low" | "mid" | "high";
export type SimResult = {
  low: number; mid: number; high: number;
  fromPipeline: Record<Case, number>;
  fromNewOfficers: Record<Case, number>;
  /** Cumulative committed at the end of each quarter, for the chart */
  path: { at: Date; low: number; mid: number; high: number }[];
  byStage: { stage: SimStage; count: number; asked: number; expected: number }[];
  bands: { min: number; count: number; secured: number; expected: number }[];
  drivers: { id: string; name: string; expected: number }[];
  counted: number;
  beyondEnd: number;
};

const MONTH = 30.44 * 86_400_000;
const CASE_FACTOR: Record<Case, number> = { low: 0.6, mid: 1, high: 1.4 };
/** New officers ramp for nine months, then raise less than an established officer in their first years. */
const RAMP_MONTHS = 9;
const NEW_OFFICER: Record<Case, number> = { low: 0.4, mid: 0.7, high: 1 };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function simulate(input: SimInput, a: Assumptions, l: Levers): SimResult {
  const { today, end } = input;
  const left = Math.max(0, (end.getTime() - today.getTime()) / MONTH);
  const quarters: Date[] = [];
  for (let m = 3; m < left + 3; m += 3) quarters.push(new Date(Math.min(end.getTime(), today.getTime() + m * MONTH)));
  if (!quarters.length) quarters.push(end);

  const sums = { low: 0, mid: 0, high: 0 }, path = quarters.map((at) => ({ at, low: 0, mid: 0, high: 0 }));
  const stage = new Map<SimStage, { count: number; asked: number; expected: number }>();
  const bandExp = input.bands.map(() => 0);
  const drivers: SimResult["drivers"] = [];
  let counted = 0, beyondEnd = 0;

  for (const it of input.items) {
    const amount = it.amount * (1 + l.askSize) * a.realized;
    // A decision date, when there is one, is when; otherwise the stage's usual time, at the chosen pace.
    const when = it.closeBy && it.closeBy > today ? it.closeBy : new Date(today.getTime() + a.months[it.stage] * l.pace * MONTH);
    const st = stage.get(it.stage) ?? { count: 0, asked: 0, expected: 0 };
    st.count++; st.asked += it.amount;
    stage.set(it.stage, st);
    if (when > end) { beyondEnd++; continue; }
    counted++;
    const slips = amount >= 100_000 ? l.slip : 0;
    const p = (c: Case) => clamp(a.rate[it.stage] * CASE_FACTOR[c] * (1 + l.closeRate), 0, 0.95) * (1 - slips);
    for (const c of ["low", "mid", "high"] as Case[]) {
      const v = amount * p(c);
      sums[c] += v;
      for (const q of path) if (when <= q.at) q[c] += v;
    }
    st.expected += amount * p("mid");
    drivers.push({ id: it.id, name: it.name, expected: amount * p("mid") });
    const b = input.bands.findIndex((x, i) => amount >= x.min && (i === 0 || amount < input.bands[i - 1].min));
    if (b >= 0) bandExp[b] += p("mid");
  }

  // Each added officer starts producing after the ramp, for the months that are left.
  const officerMonths = Math.max(0, left - RAMP_MONTHS);
  const fromNewOfficers = { low: 0, mid: 0, high: 0 };
  for (const c of ["low", "mid", "high"] as Case[]) {
    fromNewOfficers[c] = l.addOfficers * (input.perOfficerYear / 12) * officerMonths * NEW_OFFICER[c];
    for (const q of path) {
      const m = Math.max(0, (q.at.getTime() - today.getTime()) / MONTH - RAMP_MONTHS);
      q[c] += l.addOfficers * (input.perOfficerYear / 12) * m * NEW_OFFICER[c];
    }
  }
  for (const q of path) { q.low += input.committed; q.mid += input.committed; q.high += input.committed; }

  return {
    low: input.committed + sums.low + fromNewOfficers.low,
    mid: input.committed + sums.mid + fromNewOfficers.mid,
    high: input.committed + sums.high + fromNewOfficers.high,
    fromPipeline: sums,
    fromNewOfficers,
    path,
    byStage: SIM_STAGES.map((s) => ({ stage: s, ...(stage.get(s) ?? { count: 0, asked: 0, expected: 0 }) })),
    bands: input.bands.map((b, i) => ({ ...b, expected: Math.round(bandExp[i] * 10) / 10 })),
    drivers: drivers.sort((x, y) => y.expected - x.expected).slice(0, 5),
    counted,
    beyondEnd,
  };
}

/**
 * The team's own history replaces the rule of thumb for asks awaiting a decision once there are enough decided asks
 * to mean something; the other stages scale with it.
 */
export const HISTORY_MIN = 15;
export function assumptionsFrom(history: { decided: number; rate: number | null; realized: number | null }): { a: Assumptions; fromHistory: boolean } {
  if (history.decided < HISTORY_MIN || history.rate === null) return { a: RULES_OF_THUMB, fromHistory: false };
  const k = clamp(history.rate, 0.05, 0.95) / RULES_OF_THUMB.rate.PRESENTED;
  const rate = Object.fromEntries(SIM_STAGES.map((s) => [s, clamp(RULES_OF_THUMB.rate[s] * k, 0.01, 0.95)])) as Assumptions["rate"];
  return { a: { ...RULES_OF_THUMB, rate, realized: clamp(history.realized ?? RULES_OF_THUMB.realized, 0.3, 1.2) }, fromHistory: true };
}

/** Where the donors in the pipeline stand, for the simulator. Open asks speak for their donor; otherwise the stage and ask amount do. */
export function itemsFrom(prospects: { id: string; name: string; stage: string; ask: number }[], asks: { prospectId: string; amount: number; status: string; decisionBy: Date | null }[]) {
  const byDonor = new Map<string, typeof asks>();
  for (const a of asks) if (a.status === "PLANNED" || a.status === "PRESENTED") byDonor.set(a.prospectId, [...(byDonor.get(a.prospectId) ?? []), a]);
  const items: Item[] = [];
  let noAsk = 0, active = 0;
  for (const p of prospects) {
    if (p.stage === "CLOSED") continue;
    active++;
    const open = byDonor.get(p.id);
    if (open?.length) {
      for (const a of open) items.push({ id: p.id, name: p.name, amount: a.amount, stage: a.status === "PRESENTED" ? "PRESENTED" : "ASK_READY", closeBy: a.decisionBy });
      continue;
    }
    if (!(p.ask > 0)) { noAsk++; continue; }
    const stage: SimStage = p.stage === "ASKED" ? "PRESENTED" : (p.stage as SimStage);
    items.push({ id: p.id, name: p.name, amount: p.ask, stage, closeBy: null });
  }
  return { items, noAsk, active };
}
