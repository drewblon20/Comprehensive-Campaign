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

import { personPractice, skillAverages, SKILL_MODULE } from "./practice-insights";

describe("practice insights", () => {
  const fb = (a: number, b: number) => ({ categories: [{ name: "Discovery questions", score: a }, { name: "Clear next step", score: b }] });
  const now = new Date("2026-12-11T12:00:00Z");
  const sims = [
    { userId: "u", score: 40, feedback: fb(2, 8), createdAt: new Date("2026-12-01"), video: true },
    { userId: "u", score: 60, feedback: fb(4, 9), createdAt: new Date("2026-10-01"), video: false },
  ];
  it("averages skills weakest first", () => {
    expect(skillAverages(sims).map((x) => [x.name, x.avg])).toEqual([["Discovery questions", 3], ["Clear next step", 8.5]]);
  });
  it("summarises a person's practice", () => {
    const p = personPractice(sims, now);
    expect(p).toMatchObject({ meetings30: 1, video30: 1, avg: 50, weakest: "Discovery questions" });
  });
  it("maps every rubric area to a module", () => {
    const names = ruleFeedback(p, [{ role: "you", text: "Hello there, thank you for meeting." }]).categories.map((c) => c.name);
    for (const n of names) expect(SKILL_MODULE[n]).toBeGreaterThan(0);
  });
});
