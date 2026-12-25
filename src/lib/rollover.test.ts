import { describe, expect, it } from "vitest";
import { carried, hadAllOfLastMonth, monthStart, rolloverCap, withRollover } from "./rollover";

describe("video rollover", () => {
  it("40 minutes with 20 or more unused gives 60", () => {
    expect(withRollover(40, 20)).toBe(60);
    expect(withRollover(40, 0)).toBe(60);
  });
  it("carries only what was unused", () => {
    expect(withRollover(40, 30)).toBe(50);
    expect(withRollover(40, 40)).toBe(40);
    expect(withRollover(40, 55)).toBe(40);
  });
  it("rounds up to whole sessions: 1 becomes at most 2", () => {
    expect(withRollover(1, 0)).toBe(2);
    expect(withRollover(1, 1)).toBe(1);
    expect(withRollover(2, 0)).toBe(3);
    expect(withRollover(4, 0)).toBe(6);
    expect(withRollover(4, 3)).toBe(5);
  });
  it("rounds odd minutes up", () => {
    expect(rolloverCap(25)).toBe(38);
    expect(withRollover(25, 0)).toBe(38);
  });
  it("nothing for a zero allowance", () => {
    expect(carried(0, 0)).toBe(0);
    expect(withRollover(0, 0)).toBe(0);
  });
  it("months count back across a year", () => {
    const jan = new Date(Date.UTC(2027, 0, 15));
    expect(monthStart(0, jan).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(monthStart(1, jan).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
  it("joining partway through last month carries nothing", () => {
    const now = new Date(Date.UTC(2027, 1, 10));
    expect(hadAllOfLastMonth(new Date(Date.UTC(2026, 11, 20)), now)).toBe(true);
    expect(hadAllOfLastMonth(new Date(Date.UTC(2027, 0, 1)), now)).toBe(true);
    expect(hadAllOfLastMonth(new Date(Date.UTC(2027, 0, 5)), now)).toBe(false);
  });
});
