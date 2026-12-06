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
