// Personal progress helpers for the My progress page: activity by week and milestones.

const DAY = 86_400_000;

/** Lessons finished and practice meetings in each of the last 8 weeks, oldest first. */
export function weeklyActivity(lessons: Date[], practice: Date[], now: Date) {
  const end = now.getTime();
  return Array.from({ length: 8 }, (_, i) => {
    const hi = end - (7 - i) * 7 * DAY;
    const lo = hi - 7 * DAY;
    const inWeek = (d: Date) => d.getTime() > lo && d.getTime() <= hi;
    const start = new Date(lo + DAY);
    return {
      label: i === 7 ? "This wk" : start.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      lessons: lessons.filter(inWeek).length,
      practice: practice.filter(inWeek).length,
    };
  });
}

export type MilestoneInput = {
  lessons: number;
  /** Knowledge-check accuracy, only once at least 10 questions are answered. */
  accuracy: number | null;
  practices: number;
  bestPractice: number | null;
  liveAttended: number;
  assignmentsDone: boolean;
  activeWeeks: number;
};

/** Milestones in the order people usually reach them. */
export function milestones(m: MilestoneInput) {
  return [
    { label: "First lesson", done: m.lessons >= 1, hint: "finish any Academy lesson" },
    { label: "First practice meeting", done: m.practices >= 1, hint: "meet a practice donor" },
    { label: "10 lessons", done: m.lessons >= 10, hint: `${Math.max(0, 10 - m.lessons)} to go` },
    { label: "Sharp on knowledge checks", done: (m.accuracy ?? 0) >= 85, hint: "85% or better over at least 10 questions" },
    { label: "Five practice meetings", done: m.practices >= 5, hint: `${Math.max(0, 5 - m.practices)} to go` },
    { label: "Practice score of 70", done: (m.bestPractice ?? 0) >= 70, hint: m.bestPractice === null ? "score 70 in a practice meeting" : `your best is ${m.bestPractice}` },
    { label: "Joined a live session", done: m.liveAttended >= 1, hint: "sign up for a session on the Live calendar" },
    { label: "Assignments up to date", done: m.assignmentsDone, hint: "finish everything assigned to you" },
    { label: "Four active weeks", done: m.activeWeeks >= 4, hint: "learn or practise in 4 of the last 8 weeks" },
    { label: "30 lessons", done: m.lessons >= 30, hint: `${Math.max(0, 30 - m.lessons)} to go` },
  ];
}
