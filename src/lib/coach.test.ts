import { describe, expect, it } from "vitest";
import { checkDrill, coachCards, DRILLS, oneSentenceAsk, skillScores } from "./coach";

describe("coach", () => {
  it("quotes hedged lines to stop saying", () => {
    const c = coachCards([{ feedback: { strengths: ["Warm opening"], improve: ["Pause after the ask"], betterLine: "Would you consider $250,000?" }, transcript: [{ role: "you", text: "So, um, maybe something around $250,000?" }, { role: "donor", text: "Hmm." }] }]);
    expect(c.keep).toEqual(["Warm opening"]);
    expect(c.stop[0]).toContain("maybe something");
    expect(c.tries[0]).toBe("Would you consider $250,000?");
  });
  it("writes the ask in one sentence", () => {
    expect(oneSentenceAsk({ name: "Margaret Hale", ask: 250000, priority: "Scholarships" })).toContain("Margaret, would you consider a gift of $250,000 over five years to scholarships?");
    expect(oneSentenceAsk({ name: "The Chen Family", ask: 1500000 })).toContain("Chen family, would you consider a gift of $1.5 million");
  });
  it("finds the weakest skill", () => {
    const s = skillScores([{ categories: [{ name: "Handling objections", score: 4 }, { name: "Discovery questions", score: 8 }] }, { categories: [{ name: "Handling objections", score: 6 }] }]);
    expect(s[0]).toMatchObject({ skill: "Handling objections", score: 50, n: 2 });
  });
  it("checks a drill answer", () => {
    const d = DRILLS["Purpose achieved"];
    expect(checkDrill(d, "Would you consider a gift of $250,000 to the scholarship fund?").score).toBeGreaterThanOrEqual(90);
    expect(checkDrill(d, "Um, maybe you could think about helping out?").score).toBeLessThan(50);
  });
});
