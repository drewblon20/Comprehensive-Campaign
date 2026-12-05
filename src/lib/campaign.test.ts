import { describe, expect, it } from "vitest";
import { giftBands, insights, niceAmount, totals, byPriority, bySource, type GiftInput, type ProspectInput } from "./campaign";
import { monthlyPrice, seatsAllowed } from "./plans";
import { money } from "./format";
import { parseDateInput } from "./dates";

const d = (s: string) => parseDateInput(s)!;
const gift = (donorName: string, amount: number, extra: Partial<GiftInput> = {}): GiftInput => ({
  donorName,
  amount,
  kind: "CASH",
  source: "Direct ask",
  priorityId: null,
  giftCount: 1,
  ...extra,
});

describe("niceAmount", () => {
  it("rounds to amounts a campaign would print", () => {
    expect(niceAmount(750_000)).toBe(750_000);
    expect(niceAmount(375_000)).toBe(375_000);
    expect(niceAmount(12_500)).toBe(12_500);
    expect(niceAmount(0)).toBe(0);
  });
});

describe("giftBands", () => {
  it("builds the standard chart for a $5M goal", () => {
    const b = giftBands(5_000_000, [], []);
    expect(b.map((x) => x.min)).toEqual([750_000, 375_000, 200_000, 100_000, 50_000, 25_000, 12_500]);
    expect(b.map((x) => x.count)).toEqual([1, 2, 4, 8, 12, 20, 40]);
  });

  it("places donors by their combined total and ignores grouped rows", () => {
    const gifts = [
      gift("Ellison", 500_000),
      gift("ellison ", 300_000, { kind: "PLEDGE" }),
      gift("Giving Day", 400_000, { giftCount: 412 }),
      gift("Kim", 120_000),
    ];
    const b = giftBands(5_000_000, gifts, []);
    expect(b[0].secured).toBe(1);
    expect(b[1].secured).toBe(0);
    expect(b[3].secured).toBe(1);
  });

  it("counts open prospects only", () => {
    const p: ProspectInput[] = [
      { name: "A", ask: 100_000, stage: "CULTIVATING", lastContact: null },
      { name: "B", ask: 100_000, stage: "CLOSED", lastContact: null },
    ];
    expect(giftBands(5_000_000, [], p)[3].prospects).toBe(1);
  });
});

describe("totals and insights", () => {
  const gifts = [gift("A", 2_000_000, { kind: "PLEDGE", priorityId: "cap" }), gift("B", 500_000, { source: "Podcast" })];
  const t = totals(5_000_000, d("2025-07-01"), d("2028-06-30"), d("2026-12-05"), gifts);

  it("splits cash and pledges", () => {
    expect(t.committed).toBe(2_500_000);
    expect(t.cash).toBe(500_000);
    expect(t.pledged).toBe(2_000_000);
    expect(t.pctOfGoal).toBe(50);
    expect(t.daysLeft).toBe(573);
  });

  it("flags stale prospects and pace", () => {
    const prospects: ProspectInput[] = [
      { name: "Old", ask: 50_000, stage: "CULTIVATING", lastContact: d("2026-06-01") },
      { name: "Fresh", ask: 50_000, stage: "ASKED", lastContact: d("2026-12-01") },
    ];
    const pr = byPriority([{ id: "cap", name: "Capital", goal: 3_000_000 }], gifts);
    const ins = insights({ totals: t, bands: giftBands(5_000_000, gifts, prospects), prospects, priorities: pr, gifts, today: d("2026-12-05") });
    expect(ins[0].title).toBe("Ahead of pace");
    expect(ins.find((i) => i.title.includes("gone quiet"))?.body).toContain("Old");
    expect(ins.find((i) => i.title.includes("gone quiet"))?.body).not.toContain("Fresh");
    expect(ins.some((i) => i.title === "The podcast is working")).toBe(true);
  });

  it("ranks sources", () => {
    expect(bySource(gifts)[0]).toEqual({ source: "Direct ask", amount: 2_000_000 });
  });
});

describe("pricing", () => {
  it("charges extra staff seats above the included number", () => {
    expect(monthlyPrice("STARTER", 2)).toBe(0);
    expect(monthlyPrice("PRO", 5)).toBe(99);
    expect(monthlyPrice("PRO", 8)).toBe(144);
    expect(monthlyPrice("CAMPAIGN", 20)).toBe(309);
    expect(monthlyPrice("PRO", 8, true)).toBe(120);
  });

  it("limits Starter to 2 staff seats", () => {
    expect(seatsAllowed("STARTER", 2)).toBe(true);
    expect(seatsAllowed("STARTER", 3)).toBe(false);
    expect(seatsAllowed("PRO", 300)).toBe(true);
  });
});

describe("formatting", () => {
  it("never drops significant zeros", () => {
    expect(money(10_000_000)).toBe("$10M");
    expect(money(2_790_000)).toBe("$2.79M");
    expect(money(10_000)).toBe("$10K");
    expect(money(950)).toBe("$950");
  });

  it("rejects impossible dates", () => {
    expect(parseDateInput("2026-02-30")).toBeNull();
    expect(parseDateInput("nope")).toBeNull();
  });
});
