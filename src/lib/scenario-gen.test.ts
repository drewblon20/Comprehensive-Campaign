import { describe, expect, it } from "vitest";
import { parseGenerated, scenarioSystem } from "./scenario-gen";

const good = {
  title: "The surprise bequest",
  situation: "A 78-year-old donor who has given $500 a year for 20 years tells you after an event that she has put the hospital in her will.",
  question: "What should you do first?",
  choices: ["Thank her warmly and ask what inspired the decision", "Ask for a copy of the will", "Ask how much it is", "Send her a pledge form"],
  answer: 0,
  why: "Thanking and asking about her motivation honors the gift and opens the relationship. Asking for the amount or paperwork first feels transactional.",
};

describe("parseGenerated", () => {
  it("keeps valid scenarios and shuffles the answer with the choices", () => {
    const [s] = parseGenerated(JSON.stringify({ scenarios: [good] }), "Planned giving", () => 0.9);
    expect(s.category).toBe("Planned giving");
    expect(s.choices[s.answer]).toBe(good.choices[0]);
    expect([...s.choices].sort()).toEqual([...good.choices].sort());
  });
  it("drops malformed scenarios and bad JSON", () => {
    expect(parseGenerated(JSON.stringify({ scenarios: [{ ...good, choices: ["a", "b"] }, { ...good, answer: 7 }] }), "X")).toHaveLength(0);
    expect(parseGenerated("not json", "X")).toHaveLength(0);
  });
  it("tells the model what to avoid", () => {
    expect(scenarioSystem("Making the ask", "a major gift officer", ["Old title"])).toContain("Old title");
  });
});
