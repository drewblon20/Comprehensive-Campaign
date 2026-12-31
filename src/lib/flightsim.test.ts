import { describe, expect, it } from "vitest";
import { assumptionsFrom, BASELINE, itemsFrom, RULES_OF_THUMB, simulate, type SimInput } from "./flightsim";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const base: SimInput = {
  goal: 10_000_000, committed: 4_000_000, today: d("2027-01-01"), end: d("2029-01-01"), perOfficerYear: 1_200_000,
  bands: [{ min: 1_000_000, count: 2, secured: 1 }, { min: 100_000, count: 10, secured: 3 }],
  items: [
    { id: "a", name: "A", amount: 1_000_000, stage: "PRESENTED", closeBy: d("2027-03-01") },
    { id: "b", name: "B", amount: 200_000, stage: "CULTIVATING", closeBy: null },
    { id: "c", name: "C", amount: 500_000, stage: "IDENTIFIED", closeBy: null },
  ],
};

describe("campaign flight simulator", () => {
  it("adds expected value from the pipeline to what's committed, as a range", () => {
    const r = simulate(base, RULES_OF_THUMB, BASELINE);
    // A: 1M x 0.8 realized x 0.5 = 400k; B: 200k x 0.8 x 0.12 = 19.2k; C: 500k x 0.8 x 0.04 = 16k (24 months: just inside)
    expect(Math.round(r.fromPipeline.mid)).toBe(435_200);
    expect(r.mid).toBeCloseTo(4_435_200, 0);
    expect(r.low).toBeLessThan(r.mid);
    expect(r.high).toBeGreaterThan(r.mid);
    expect(r.drivers[0].name).toBe("A");
    expect(r.counted).toBe(3);
  });
  it("leaves out what can't close before the end date", () => {
    const r = simulate({ ...base, end: d("2028-01-01") }, RULES_OF_THUMB, BASELINE);
    // 12 months left: cultivating (12 months) and identified (24) can't close in time; the ask decided in March can.
    expect(r.beyondEnd).toBe(2);
    expect(r.counted).toBe(1);
  });
  it("responds to each lever in the direction it should", () => {
    const mid = simulate(base, RULES_OF_THUMB, BASELINE).mid;
    expect(simulate(base, RULES_OF_THUMB, { ...BASELINE, closeRate: 0.2 }).mid).toBeGreaterThan(mid);
    expect(simulate(base, RULES_OF_THUMB, { ...BASELINE, askSize: 0.25 }).mid).toBeGreaterThan(mid);
    expect(simulate(base, RULES_OF_THUMB, { ...BASELINE, pace: 1.5 }).mid).toBeLessThan(mid);
    expect(simulate(base, RULES_OF_THUMB, { ...BASELINE, slip: 0.5 }).mid).toBeLessThan(mid);
    const one = simulate(base, RULES_OF_THUMB, { ...BASELINE, addOfficers: 1 });
    // 24 months left, 9 to ramp: 15 months x 100k x 0.7
    const left = (base.end.getTime() - base.today.getTime()) / (30.44 * 86_400_000);
    expect(one.fromNewOfficers.mid).toBeCloseTo(100_000 * (left - 9) * 0.7, 0);
    expect(one.mid).toBeGreaterThan(mid);
  });
  it("builds a path that ends at the range and never goes down", () => {
    const r = simulate(base, RULES_OF_THUMB, { ...BASELINE, addOfficers: 1 });
    const last = r.path[r.path.length - 1];
    expect(last.mid).toBeCloseTo(r.mid, 0);
    for (let i = 1; i < r.path.length; i++) expect(r.path[i].mid).toBeGreaterThanOrEqual(r.path[i - 1].mid);
    expect(r.path[0].mid).toBeGreaterThan(base.committed);
  });
  it("uses the team's own history once there's enough of it", () => {
    expect(assumptionsFrom({ decided: 5, rate: 0.9, realized: 1 }).fromHistory).toBe(false);
    const h = assumptionsFrom({ decided: 20, rate: 0.25, realized: 0.9 });
    expect(h.fromHistory).toBe(true);
    expect(h.a.rate.PRESENTED).toBeCloseTo(0.25);
    expect(h.a.rate.IDENTIFIED).toBeCloseTo(0.02);
    expect(h.a.realized).toBe(0.9);
  });
  it("lets open asks speak for their donor and counts donors with no ask", () => {
    const r = itemsFrom(
      [{ id: "p1", name: "P1", stage: "CULTIVATING", ask: 50_000 }, { id: "p2", name: "P2", stage: "ASKED", ask: 0 }, { id: "p3", name: "P3", stage: "IDENTIFIED", ask: 0 }, { id: "p4", name: "P4", stage: "CLOSED", ask: 9 }],
      [{ prospectId: "p1", amount: 250_000, status: "PRESENTED", decisionBy: null }, { prospectId: "p2", amount: 1, status: "DECLINED", decisionBy: null }],
    );
    expect(r.items).toEqual([{ id: "p1", name: "P1", amount: 250_000, stage: "PRESENTED", closeBy: null }]);
    expect(r.noAsk).toBe(2);
    expect(r.active).toBe(3);
  });
});
