import { describe, expect, it } from "vitest";
import { PRESETS, ruleFeedback, type Line } from "./simulator";

const p = PRESETS[0].p;

describe("simulator scoring", () => {
  it("scores zero when the professional said nothing", () => {
    const fb = ruleFeedback(p, [{ role: "donor", text: "Hello, nice to meet you. What did you want to talk about?" }]);
    expect(fb.score).toBe(0);
    expect(fb.categories.every((c) => c.score === 0)).toBe(true);
  });
  it("scores zero for an empty transcript", () => {
    expect(ruleFeedback(p, []).score).toBe(0);
  });
  it("scales down a very short meeting", () => {
    const one: Line[] = [{ role: "you", text: "Hi Dana." }, { role: "donor", text: "Hello there, good to see you again after all this time." }];
    expect(ruleFeedback(p, one).score).toBeLessThan(10);
  });
  it("has a range of ready-made donors with unique keys", () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(PRESETS.map((x) => x.key)).size).toBe(PRESETS.length);
    expect(new Set(PRESETS.map((x) => x.p.purpose)).size).toBeGreaterThanOrEqual(6);
  });
});
