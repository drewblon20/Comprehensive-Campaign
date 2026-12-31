import { describe, expect, it } from "vitest";
import { todayUTC } from "./dates";
describe("today, where the team works", () => {
  it("is still the same day in the evening in the US, though UTC has turned over", () => {
    const evening = new Date("2026-12-31T01:40:00Z"); // 7:40pm Central, Dec 30
    expect(todayUTC(evening).toISOString().slice(0, 10)).toBe("2026-12-30");
    expect(todayUTC(evening, "America/New_York").toISOString().slice(0, 10)).toBe("2026-12-30");
    expect(todayUTC(evening, "UTC").toISOString().slice(0, 10)).toBe("2026-12-31");
    expect(todayUTC(new Date("2026-12-31T15:00:00Z")).toISOString().slice(0, 10)).toBe("2026-12-31");
  });
});
