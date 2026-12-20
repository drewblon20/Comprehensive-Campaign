import { describe, expect, it } from "vitest";
import { beforeAfter, change, sum, trainingStartFor } from "./before-after";

const d = (s: string) => new Date(s + "T12:00:00Z");

describe("before and after training", () => {
  const start = d("2026-06-01");
  const a = {
    reports: [
      { date: d("2026-04-10"), kind: "VISIT" as const },
      { date: d("2026-05-10"), kind: "CALL" as const },
      { date: d("2026-06-10"), kind: "VISIT" as const },
      { date: d("2026-06-20"), kind: "VISIT" as const },
      { date: d("2026-07-05"), kind: "EMAIL" as const },
    ],
    moves: [
      { at: d("2026-06-15"), from: "ASK_READY" as const, to: "ASKED" as const, ask: 50000 },
      { at: d("2026-07-15"), from: "ASKED" as const, to: "CLOSED" as const, ask: 50000 },
      { at: d("2026-05-01"), from: null, to: "IDENTIFIED" as const, ask: 0 },
    ],
  };

  it("compares equal windows per 30 days", () => {
    const r = beforeAfter(a, start, d("2026-07-31"));
    expect(r.days).toBe(60);
    expect(r.enough).toBe(true);
    expect(r.before.visits).toBe(0.5); // one visit in 60 days
    expect(r.after.visits).toBe(1); // two in 60 days
    expect(r.after.contacts).toBe(1); // email doesn't count
    expect(r.after.asks).toBe(0.5);
    expect(r.after.closedAmount).toBe(25000);
    expect(r.before.forward).toBe(0); // a new prospect isn't a move forward
    expect(r.beforeRecords).toBe(3);
  });

  it("caps windows at six months and flags short ones", () => {
    expect(beforeAfter(a, start, d("2027-06-01")).days).toBe(180);
    expect(beforeAfter(a, start, d("2026-06-20")).enough).toBe(false);
  });

  it("adds, compares and finds the start", () => {
    expect(sum([{ visits: 1, contacts: 2, asks: 0, closed: 0, forward: 1, closedAmount: 10 }, { visits: 0.5, contacts: 1, asks: 1, closed: 0, forward: 0, closedAmount: 5 }]).visits).toBe(1.5);
    expect(change(2, 3)).toBe(50);
    expect(change(0, 3)).toBeNull();
    expect(trainingStartFor(null, [d("2026-03-01"), null, d("2026-02-01")])?.toISOString()).toBe(d("2026-02-01").toISOString());
    expect(trainingStartFor(start, [d("2026-02-01")])).toBe(start);
  });
});
