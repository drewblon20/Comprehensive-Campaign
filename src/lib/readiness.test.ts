import { describe, expect, it } from "vitest";
import { readiness, teamTrend } from "./readiness";

const base = { lessonsDone: 0, lessonsTotal: 180, right: 0, asked: 0, simScores: [], assignedDone: 0, assignedTotal: 0, overdue: 0 };

describe("readiness", () => {
  it("is zero with no activity", () => {
    const r = readiness(base);
    expect(r.score).toBe(0);
    expect(r.band).toBe("Getting started");
    expect(r.accuracy).toBeNull();
    expect(r.practice).toBeNull();
  });
  it("rewards learning, accuracy and practice", () => {
    const r = readiness({ ...base, lessonsDone: 60, right: 90, asked: 100, simScores: [40, 50, 60, 80, 85, 90] });
    expect(r.learning).toBe(100);
    expect(r.accuracy).toBe(90);
    expect(r.practice).toBe(85);
    expect(r.growth).toBe(35);
    expect(r.band).toBe("Ready");
  });
  it("uses assignments when there are some, and docks overdue work", () => {
    const on = readiness({ ...base, lessonsDone: 30, assignedDone: 3, assignedTotal: 12 });
    expect(on.learning).toBe(38); // (25 + 50) / 2
    const late = readiness({ ...base, lessonsDone: 30, assignedDone: 3, assignedTotal: 12, overdue: 1 });
    expect(late.score).toBe(on.score - 5);
  });
});

describe("teamTrend", () => {
  it("compares the last 30 days with the 30 before", () => {
    const now = new Date("2026-12-07T00:00:00Z");
    const d = (n: number) => new Date(now.getTime() - n * 86_400_000);
    const t = teamTrend([{ score: 80, at: d(2) }, { score: 70, at: d(10) }, { score: 50, at: d(40) }, { score: 10, at: d(90) }], now);
    expect(t).toEqual({ sessions30: 2, avg30: 75, avgPrior: 50 });
  });
});
