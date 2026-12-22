// Skills readiness: one number per person that a manager can act on, built from
// three things the platform already measures — lessons finished, knowledge-check
// accuracy and donor-simulator scores — plus progress on assigned learning.

export type PersonActivity = {
  lessonsDone: number;
  lessonsTotal: number;
  /** Knowledge-check answers right and asked (best attempts). */
  right: number;
  asked: number;
  /** Simulator scores 0–100, oldest first. */
  simScores: number[];
  /** Lessons finished and required in this person's open assignments. */
  assignedDone: number;
  assignedTotal: number;
  overdue: number;
};

export type Readiness = {
  score: number;
  band: "Ready" | "Building" | "Getting started";
  learning: number;
  accuracy: number | null;
  practice: number | null;
  /** Change between the first and the latest three simulator scores. */
  growth: number | null;
};

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function readiness(a: PersonActivity): Readiness {
  // Learning is progress through the 60 core lessons, averaged with assigned modules when there are any.
  const core = (Math.min(a.lessonsDone, 60) / Math.min(60, a.lessonsTotal || 60)) * 100;
  const learning = a.assignedTotal ? ((a.assignedDone / a.assignedTotal) * 100 + core) / 2 : core;
  const accuracy = a.asked ? (a.right / a.asked) * 100 : null;
  const recent = a.simScores.slice(-3);
  const practice = recent.length ? avg(recent) : null;
  const first = a.simScores.slice(0, 3);
  const growth = a.simScores.length >= 4 ? Math.round(avg(recent) - avg(first)) : null;
  // Weights: learning 40, knowledge 25, practice 35. Missing parts count as zero
  // so readiness only rises with real activity.
  const score = clamp(learning * 0.4 + (accuracy ?? 0) * 0.25 + (practice ?? 0) * 0.35 - a.overdue * 5);
  const band = score >= 70 ? "Ready" : score >= 35 ? "Building" : "Getting started";
  return { score, band, learning: clamp(learning), accuracy: accuracy === null ? null : clamp(accuracy), practice: practice === null ? null : clamp(practice), growth };
}

/** Team summary: average readiness, and the average practice score now versus 30 days earlier. */
export function teamTrend(sessions: { score: number; at: Date }[], now: Date) {
  const day = 86_400_000;
  const recent = sessions.filter((s) => now.getTime() - s.at.getTime() <= 30 * day).map((s) => s.score);
  const before = sessions.filter((s) => now.getTime() - s.at.getTime() > 30 * day && now.getTime() - s.at.getTime() <= 60 * day).map((s) => s.score);
  return {
    sessions30: recent.length,
    avg30: recent.length ? Math.round(avg(recent)) : null,
    avgPrior: before.length ? Math.round(avg(before)) : null,
  };
}

export type PointStep = { kind: "overdue" | "lessons" | "assigned" | "practice" | "checks"; text: string; gain: number };

/**
 * The concrete steps that would raise this person's readiness, each sized to close the gap
 * to the next level (Building at 35, Ready at 70; 5 more points once Ready), with the points
 * each adds, worked out from the same formula as the score.
 */
export function nextPoints(a: PersonActivity, practiceOn = true): { steps: PointStep[]; toNext: number | null; nextBand: string | null; goal: number; topTwo: number } {
  const base = readiness(a).score;
  const nextBand = base < 35 ? "Building" : base < 70 ? "Ready" : null;
  const goal = nextBand ? (nextBand === "Building" ? 35 : 70) - base : Math.min(5, 100 - base);
  const gainOf = (b: Partial<PersonActivity>) => readiness({ ...a, ...b }).score - base;
  const steps: PointStep[] = [];
  if (a.overdue) steps.push({ kind: "overdue", text: `Finish ${a.overdue === 1 ? "the overdue assignment" : `the ${a.overdue} overdue assignments`}`, gain: gainOf({ overdue: 0, assignedDone: a.assignedTotal }) });
  if (!a.overdue && a.assignedTotal > a.assignedDone) steps.push({ kind: "assigned", text: "Finish the assigned lessons", gain: gainOf({ assignedDone: a.assignedTotal }) });
  // Lessons: the fewest that close the gap on their own, or all that are left.
  const total = Math.min(60, a.lessonsTotal || 60);
  const left = total - Math.min(a.lessonsDone, total);
  if (left > 0) {
    let n = 1;
    while (n < left && gainOf({ lessonsDone: a.lessonsDone + n }) < goal) n++;
    steps.push({ kind: "lessons", text: n === left ? `Finish the last ${n} core ${n === 1 ? "lesson" : "lessons"}` : `Finish ${n} more core ${n === 1 ? "lesson" : "lessons"}`, gain: gainOf({ lessonsDone: a.lessonsDone + n }) });
  }
  // Practice: three meetings at a target score replace the last three.
  if (practiceOn) {
    const recent = a.simScores.slice(-3);
    const avgNow = recent.length ? recent.reduce((x, y) => x + y, 0) / recent.length : 0;
    let target = Math.max(70, Math.ceil(avgNow / 5) * 5 + 5);
    while (target < 95 && gainOf({ simScores: [...a.simScores, target, target, target] }) < goal) target += 5;
    target = Math.min(95, target);
    steps.push({ kind: "practice", text: recent.length ? `Average ${target} or more in the next 3 practice meetings` : `Have 3 practice meetings scoring around ${target}`, gain: gainOf({ simScores: [...a.simScores, target, target, target] }) });
  }
  // Knowledge checks: the best try counts, so retaking missed ones raises accuracy.
  if (!a.asked) steps.push({ kind: "checks", text: "Take the knowledge checks at the end of lessons (aim for 9 in 10 right)", gain: gainOf({ right: 9, asked: 10 }) });
  else if (a.right / a.asked < 0.95) steps.push({ kind: "checks", text: `Retake missed knowledge checks to reach 95% right (now ${Math.round((a.right / a.asked) * 100)}%)`, gain: gainOf({ right: Math.ceil(a.asked * 0.95) }) });
  const shown = steps.filter((x) => x.gain > 0).sort((x, y) => y.gain - x.gain).slice(0, 4);
  const topTwo = shown.length >= 2 ? Math.min(100 - base, shown[0].gain + shown[1].gain) : shown[0]?.gain ?? 0;
  return { steps: shown, toNext: nextBand ? goal : null, nextBand, goal, topTwo };
}
