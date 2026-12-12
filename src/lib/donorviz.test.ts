import { describe, expect, it } from "vitest";
import { contactRhythm, givingByYear, roomToGrow } from "./donorviz";
import { waysToGive } from "./waystogive";
import { fit, starterPriority, STARTER_OPPORTUNITIES } from "./engage";

const today = new Date("2026-12-12T00:00:00Z");
const d = (s: string) => new Date(s + "T00:00:00Z");

describe("giving by year", () => {
  it("totals by year and spots growth", () => {
    const g = givingByYear([{ date: d("2020-03-01"), amount: 1000 }, { date: d("2021-03-01"), amount: 1000 }, { date: d("2023-03-01"), amount: 2500 }, { date: d("2024-05-01"), amount: 2500 }, { date: d("2025-05-01"), amount: 5000 }, { date: d("2025-09-01"), amount: 500 }], today);
    expect(g.bars).toHaveLength(10);
    expect(g.bars.find((b) => b.year === 2025)).toEqual({ year: 2025, total: 5500, gifts: 2 });
    expect(g.tone).toBe("up");
  });
  it("flags a lapsed donor", () => {
    expect(givingByYear([{ date: d("2022-01-01"), amount: 500 }], today).tone).toBe("lapsed");
    expect(givingByYear([], today).tone).toBe("none");
  });
});

describe("contact rhythm", () => {
  it("counts touches by month, ignores notes and finds the longest silence", () => {
    const r = contactRhythm([{ date: d("2026-01-10"), kind: "VISIT" }, { date: d("2026-02-02"), kind: "CALL" }, { date: d("2026-02-20"), kind: "NOTE" }, { date: d("2026-07-01"), kind: "EMAIL" }, { date: d("2026-11-30"), kind: "VISIT" }], today);
    expect(r.months).toHaveLength(12);
    expect(r.months[0].label).toBe("Jan");
    expect(r.total).toBe(4);
    expect(r.gap).toEqual({ from: 2, to: 5 }); // Mar–Jun
    expect(r.takeaway).toMatch(/4-month silence Mar–Jun/);
  });
  it("handles no contact at all", () => {
    expect(contactRhythm([], today).takeaway).toMatch(/No logged contact/);
  });
});

describe("room to grow", () => {
  it("reads the gap between giving and capacity", () => {
    expect(roomToGrow({ capacity: 250000, largest: 25000, ask: 100000, lifetime: 80000, source: "x" })!.takeaway).toMatch(/10% of estimated capacity/);
    expect(roomToGrow({ capacity: 50000, largest: 5000, ask: 200000, lifetime: 9000, source: "x" })!.takeaway).toMatch(/above estimated capacity/);
    expect(roomToGrow({ capacity: null, largest: 1, ask: 1, lifetime: 1, source: "x" })).toBeNull();
  });
});

describe("ways to give", () => {
  const base = { stage: "CULTIVATING" as const, age: null, lifetimeGiving: 2000, largestGift: 500, giftYears: 2, capacity: null, ask: 0, employer: "" };
  it("suggests an IRA gift and a bequest for an older loyal donor", () => {
    const keys = waysToGive({ ...base, age: 74, giftYears: 12, lifetimeGiving: 30000 }).map((w) => w.key);
    expect(keys.slice(0, 2)).toEqual(["ira-qcd", "bequest"]);
  });
  it("suggests a matching gift when there's an employer, and a simple first gift otherwise", () => {
    expect(waysToGive({ ...base, employer: "Acme Corp" }).map((w) => w.key)).toContain("matching-gift");
    expect(waysToGive(base).map((w) => w.key)).toEqual(["credit-card-and-online"]);
  });
  it("suggests a pledge when the ask far exceeds past gifts", () => {
    expect(waysToGive({ ...base, ask: 100000, largestGift: 5000, capacity: 500000 }).map((w) => w.key)).toContain("multi-year-pledge");
  });
});

describe("stage- and capacity-aware matching", () => {
  const person = { id: "p", name: "Jane", location: "Boston, MA", interests: "scholarships", notes: "", alumni: true, volunteer: false, boardOrCommittee: false };
  const tour = { id: "t", title: "Campus tour", kind: "TOUR", date: null, location: "", tags: "campus", description: "" };
  const gift = { id: "g", title: "Endowed scholarship", kind: "GIFT", date: null, location: "", tags: "scholarships", description: "", amount: 100000, priorityId: "endow" };
  it("boosts involvement that suits the stage", () => {
    expect(fit(tour, { ...person, stage: "IDENTIFIED" }).why).toContain("Right for where they are (first contact)");
    expect(fit(tour, { ...person, stage: "CULTIVATING" }).score).toBe(0);
  });
  it("only offers giving opportunities that fit stage and capacity", () => {
    expect(fit(gift, { ...person, stage: "IDENTIFIED", capacity: 500000 }).score).toBe(0);
    expect(fit(gift, { ...person, stage: "CULTIVATING", capacity: 20000 }).score).toBe(0);
    const m = fit(gift, { ...person, stage: "ASK_READY", capacity: 250000, priorityId: "endow", priorityName: "Endowment" });
    expect(m.score).toBeGreaterThanOrEqual(90);
    expect(m.why[0]).toBe("Supports Endowment");
  });
  it("starter list maps to the campaign's priorities", () => {
    expect(STARTER_OPPORTUNITIES.length).toBeGreaterThanOrEqual(15);
    const pr = [{ id: "a", name: "Annual fund" }, { id: "c", name: "Capital project" }, { id: "e", name: "Endowment" }];
    expect([starterPriority("annual", pr), starterPriority("capital", pr), starterPriority("endow", pr)]).toEqual(["a", "c", "e"]);
  });
});
