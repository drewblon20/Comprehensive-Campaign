import { describe, expect, it } from "vitest";
import { evaluate, type Evaluable } from "./evaluate";

const NOW = new Date("2026-12-07T00:00:00Z").getTime();
const ago = (years: number) => new Date(NOW - years * 365.25 * 86_400_000);
const base: Evaluable = { age: null, capacity: null, lifetimeGiving: 0, largestGift: 0, lastGiftDate: null, firstGiftYear: null, giftYears: 0, eventsAttended: 0, alumni: false, volunteer: false, boardOrCommittee: false, lastContact: null };
const get = (e: ReturnType<typeof evaluate>, k: string) => e.tracks.find((t) => t.key === k)!;

describe("evaluate", () => {
  it("a close, wealthy donor marked ready is a major gift now", () => {
    const e = evaluate({ ...base, age: 58, capacity: 500_000, lifetimeGiving: 60_000, largestGift: 20_000, lastGiftDate: ago(0.3), giftYears: 9, eventsAttended: 5, alumni: true, boardOrCommittee: true, lastContact: ago(0.1), stage: "ASK_READY" }, NOW);
    expect(e.primary.key).toBe("major");
    expect(get(e, "major").band).toBe("Strong");
    expect(get(e, "major").ask!.low).toBeGreaterThanOrEqual(25_000);
  });

  it("an older, loyal donor of modest gifts is a planned-giving candidate", () => {
    const e = evaluate({ ...base, age: 78, capacity: 80_000, lifetimeGiving: 9_000, largestGift: 500, lastGiftDate: ago(0.5), giftYears: 22, volunteer: true }, NOW);
    expect(e.primary.key).toBe("planned");
    expect(get(e, "planned").band).toBe("Strong");
    expect(get(e, "planned").ask).toBeNull();
  });

  it("a younger donor giving far below capacity is a future major gift", () => {
    const e = evaluate({ ...base, age: 41, capacity: 400_000, lifetimeGiving: 2_500, largestGift: 1_000, lastGiftDate: ago(0.4), giftYears: 4, eventsAttended: 3, alumni: true }, NOW);
    expect(e.primary.key).toBe("future");
    expect(get(e, "future").score).toBeGreaterThanOrEqual(70);
  });

  it("a small, regular donor is annual giving, with an upgrade ask", () => {
    const e = evaluate({ ...base, age: 45, lifetimeGiving: 1_000, largestGift: 150, lastGiftDate: ago(0.2), giftYears: 8 }, NOW);
    expect(e.primary.key).toBe("annual");
    const a = get(e, "annual");
    expect(a.band).toBe("Strong");
    expect(a.ask!.low).toBeGreaterThan(100);
    expect(get(e, "major").band).toBe("Not yet");
  });

  it("a lapsed donor gets a win-back step", () => {
    const e = evaluate({ ...base, lifetimeGiving: 2_000, largestGift: 500, lastGiftDate: ago(4), giftYears: 5 }, NOW);
    expect(get(e, "annual").next).toMatch(/Win them back/);
    expect(e.flags).toContain("Lapsed");
  });

  it("scores stay between 0 and 100 and every track explains itself", () => {
    const e = evaluate({ ...base, age: 90, capacity: 50_000_000, lifetimeGiving: 9_000_000, largestGift: 5_000_000, lastGiftDate: ago(0), giftYears: 40, eventsAttended: 50, alumni: true, volunteer: true, boardOrCommittee: true, lastContact: ago(0), stage: "ASK_READY", researched: true }, NOW);
    for (const t of e.tracks) {
      expect(t.score).toBeGreaterThanOrEqual(0);
      expect(t.score).toBeLessThanOrEqual(100);
      expect(t.next.length).toBeGreaterThan(10);
    }
  });
});
