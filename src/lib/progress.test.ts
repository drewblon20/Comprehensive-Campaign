import { describe, expect, it } from "vitest";
import { milestones, weeklyActivity } from "./progress";

const now = new Date("2026-12-15T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);

describe("weeklyActivity", () => {
  it("puts activity in the right week, oldest first", () => {
    const w = weeklyActivity([daysAgo(1), daysAgo(2), daysAgo(10)], [daysAgo(50), daysAgo(3)], now);
    expect(w).toHaveLength(8);
    expect(w[7]).toMatchObject({ label: "This wk", lessons: 2, practice: 1 });
    expect(w[6].lessons).toBe(1);
    expect(w.reduce((n, x) => n + x.practice, 0)).toBe(2);
  });
  it("ignores anything older than 8 weeks", () => {
    const w = weeklyActivity([daysAgo(60)], [], now);
    expect(w.every((x) => x.lessons === 0)).toBe(true);
  });
});

describe("milestones", () => {
  const base = { lessons: 0, accuracy: null, practices: 0, bestPractice: null, liveAttended: 0, assignmentsDone: false, activeWeeks: 0 };
  it("starts with nothing earned", () => {
    expect(milestones(base).filter((b) => b.done)).toHaveLength(0);
  });
  it("earns milestones from real activity", () => {
    const b = milestones({ ...base, lessons: 12, accuracy: 90, practices: 5, bestPractice: 72, liveAttended: 1, assignmentsDone: true, activeWeeks: 4 });
    expect(b.filter((x) => !x.done).map((x) => x.label)).toEqual(["30 lessons"]);
    expect(b.find((x) => x.label === "30 lessons")!.hint).toBe("18 to go");
  });
});
