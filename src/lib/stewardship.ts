// Stewardship after a gift, and the portfolio queues that keep donors from slipping. Pure, so every rule is tested.

export type PlanStep = { title: string; days: number };

/** A common standard for gifts of note. Each organization can replace it with its own. */
export const DEFAULT_PLAN: PlanStep[] = [
  { title: "Thank-you call", days: 2 },
  { title: "Personal thank-you note", days: 7 },
  { title: "Confirm the receipt and acknowledgement went out", days: 10 },
  { title: "Impact report: what the gift is doing", days: 90 },
  { title: "Six-month update", days: 180 },
  { title: "One-year anniversary thank-you", days: 365 },
  { title: "Renewal or next-gift conversation", days: 330 },
];

/** Gifts older than this when they reach us get no plan: stewarding a gift from years ago is a different job. */
export const PLAN_WINDOW_DAYS = 45;

const DAY = 86_400_000;

/** The organization's plan, or the default when it hasn't set one. */
export function planOf(json: unknown): PlanStep[] {
  const steps = Array.isArray(json) ? json.filter((x): x is PlanStep => !!x && typeof x.title === "string" && Number.isFinite(x.days)) : [];
  return steps.length ? steps : DEFAULT_PLAN;
}

/** "2 | Thank-you call" lines, as typed in Settings. */
export function parsePlan(text: string): PlanStep[] | { error: string } {
  const steps: PlanStep[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(\d{1,4})\s*[|,:-]\s*(.{3,120})$/.exec(line);
    if (!m) return { error: `Line ${i + 1}: write the number of days after the gift, a bar, then the step, e.g. "2 | Thank-you call".` };
    steps.push({ days: Number(m[1]), title: m[2].trim() });
  }
  if (steps.length > 20) return { error: "Keep the plan to 20 steps or fewer." };
  const titles = new Set(steps.map((s) => s.title.toLowerCase()));
  if (titles.size !== steps.length) return { error: "Each step needs a different name." };
  return steps.sort((a, b) => a.days - b.days);
}
export const planText = (plan: PlanStep[]) => [...plan].sort((a, b) => a.days - b.days).map((s) => `${s.days} | ${s.title}`).join("\n");

/** The steps a gift should get, with due dates, or none if it's too small or too old. */
export function tasksForGift(g: { amount: number; date: Date; giftCount: number }, plan: PlanStep[], min: number, today: Date): { title: string; dueOn: Date }[] {
  if (g.giftCount !== 1 || g.amount < min || g.date > today) return [];
  if ((today.getTime() - g.date.getTime()) / DAY > PLAN_WINDOW_DAYS) return [];
  return plan.map((s) => ({ title: s.title, dueOn: new Date(g.date.getTime() + s.days * DAY) }));
}

export type DueState = "late" | "today" | "week" | "later";
export function dueState(dueOn: Date, today: Date): DueState {
  const d = Math.round((dueOn.getTime() - today.getTime()) / DAY);
  return d < 0 ? "late" : d === 0 ? "today" : d <= 7 ? "week" : "later";
}

// ---------- portfolio queues ----------

export const QUEUES = [
  ["overdue", "Overdue follow-ups", "A follow-up date has passed."],
  ["askready", "Ask-ready, no contact in 90 days", "Ready to be asked, but nobody has been in touch for three months."],
  ["decision", "Ask decisions due", "An ask is waiting on a decision due within two weeks, or already late."],
  ["quiet", "Quiet 6+ months", "Assigned and still active, but no contact in six months or more."],
  ["lapsed", "Lapsed givers", "Gave before, but nothing in the last 12 months (up to three years)."],
  ["unassigned", "Unassigned major prospects", "Capacity or ask of $25,000 or more, with no officer."],
] as const;
export type Queue = (typeof QUEUES)[number][0];

type Q = { stage: string; ownerId: string | null; lastContact: Date | null; followUpOn: Date | null; lastGiftDate: Date | null; ask: number; capacity: number | null };

export function inQueue(q: Queue, p: Q, today: Date, decisionDue = false): boolean {
  const since = (d: Date | null) => (d ? (today.getTime() - d.getTime()) / DAY : Infinity);
  const active = p.stage !== "CLOSED";
  switch (q) {
    case "overdue": return !!p.followUpOn && p.followUpOn < today;
    case "askready": return p.stage === "ASK_READY" && since(p.lastContact) > 90;
    case "decision": return decisionDue;
    case "quiet": return active && !!p.ownerId && since(p.lastContact) > 182;
    case "lapsed": { const g = since(p.lastGiftDate); return g > 365 && g <= 3 * 365; }
    case "unassigned": return !p.ownerId && active && Math.max(p.ask, p.capacity ?? 0) >= 25_000;
  }
}
