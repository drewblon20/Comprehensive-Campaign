import { describe, expect, it } from "vitest";
import { active, officerStats, prevQuarterStart, quarterStart } from "./contribution";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("officer contribution", () => {
  const today = d("2026-12-30");
  const rows = officerStats({
    members: [{ userId: "u1", name: "Sam Lee", title: "Major gifts" }, { userId: "u2", name: "Ana Diaz", title: "" }, { userId: "u3", name: "Zoe Park", title: "" }],
    prospects: [
      { id: "p1", ownerId: "u1", stage: "ASKED", ask: 50000, lastContact: d("2026-12-01") },
      { id: "p2", ownerId: "u1", stage: "CULTIVATING", ask: 10000, lastContact: d("2025-01-01") },
      { id: "p3", ownerId: "u1", stage: "CLOSED", ask: 5000, lastContact: null },
      { id: "p4", ownerId: "u2", stage: "IDENTIFIED", ask: 1000, lastContact: null },
    ],
    gifts: [
      { prospectId: "p1", amount: 30000, giftCount: 1, date: d("2026-06-01") },
      { prospectId: "p3", amount: 5000, giftCount: 1, date: d("2026-02-01") },
      { prospectId: "p3", amount: 9000, giftCount: 1, date: d("2023-01-01") }, // before the campaign
      { prospectId: "p4", amount: 400, giftCount: 8, date: d("2026-11-01") },
      { prospectId: null, amount: 99999, giftCount: 1, date: d("2026-05-01") },
    ],
    asks: [{ userId: "u1" }, { userId: "u1" }, { userId: null }],
    reports: [
      { authorId: "u1", kind: "VISIT", date: d("2026-10-15") },
      { authorId: "u1", kind: "VISIT", date: d("2026-08-02") },
      { authorId: "u1", kind: "CALL", date: d("2026-12-20") },
      { authorId: "u1", kind: "NOTE", date: d("2026-12-21") },
      { authorId: "u2", kind: "VISIT", date: d("2026-03-01") },
    ],
    start: d("2025-07-01"),
    today,
  });
  const sam = rows.find((r) => r.userId === "u1")!, ana = rows.find((r) => r.userId === "u2")!;

  it("credits gifts in the campaign to the donor's officer", () => {
    expect(sam.raised).toBe(35000);
    expect(sam.gifts).toBe(2);
    expect(sam.majorGifts).toBe(1);
    expect(ana.raised).toBe(400);
    expect(ana.gifts).toBe(8);
    expect(ana.majorGifts).toBe(0);
  });
  it("counts the portfolio, open pipeline and donors gone quiet", () => {
    expect(sam.donors).toBe(3);
    expect(sam.openPipeline).toBe(60000);
    expect(sam.quiet).toBe(1);
    expect(ana.quiet).toBe(1);
  });
  it("counts asks, visits by quarter and recent contacts", () => {
    expect(sam.asks).toBe(2);
    expect(sam.visitsQ).toBe(1);
    expect(sam.visitsPrevQ).toBe(1);
    expect(sam.contacts90).toBe(2);
    expect(ana.visitsQ + ana.visitsPrevQ).toBe(0);
  });
  it("lists people by name and leaves out those with nothing to show", () => {
    expect(rows.map((r) => r.name)).toEqual(["Ana Diaz", "Sam Lee", "Zoe Park"]);
    expect(rows.filter(active).map((r) => r.name)).toEqual(["Ana Diaz", "Sam Lee"]);
  });
  it("knows its quarters", () => {
    expect(quarterStart(today).toISOString().slice(0, 10)).toBe("2026-10-01");
    expect(prevQuarterStart(d("2026-02-10")).toISOString().slice(0, 10)).toBe("2025-10-01");
  });
});
