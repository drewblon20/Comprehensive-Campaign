import { describe, expect, it } from "vitest";
import { parseGenerated, scenarioSystem } from "./scenario-gen";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const good = {
  title: "The surprise bequest",
  situation: "A 78-year-old donor who has given $500 a year for 20 years tells you after an event that she has put the hospital in her will.",
  question: "What should you do first?",
  choices: [
    "Thank her warmly and ask what inspired the decision",
    "Ask for a copy of the will so the gift can be counted",
    "Ask roughly how much she plans to leave the hospital",
    "Mail her a bequest intention form to sign this week",
  ],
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
  it("drops scenarios whose right answer is much the longest", () => {
    const tell = { ...good, choices: [good.choices[0] + ", then follow up with a handwritten note from the president", "Ask for the will", "Ask the amount", "Send a form"] };
    expect(parseGenerated(JSON.stringify({ scenarios: [tell] }), "X")).toHaveLength(0);
  });
  it("tells the model what to avoid", () => {
    expect(scenarioSystem("Making the ask", "a major gift officer", ["Old title"])).toContain("Old title");
  });
});

describe("built-in questions", () => {
  type Q = { choices: string[]; answer: number };
  const qs: Q[] = [];
  const walk = (o: unknown): void => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === "object") {
      const r = o as Record<string, unknown>;
      if (Array.isArray(r.choices) && typeof r.answer === "number") qs.push(r as unknown as Q);
      Object.values(r).forEach(walk);
    }
  };
  const dir = join(process.cwd(), "prisma/academy");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) walk(JSON.parse(readFileSync(join(dir, f), "utf8")));
  it("don't give the answer away by length", () => {
    const longest = qs.filter((q) => q.choices[q.answer].length === Math.max(...q.choices.map((c) => c.length))).length;
    expect(longest / qs.length).toBeLessThan(0.35);
    const standOut = qs.filter((q) => q.choices[q.answer].length > 1.15 * Math.max(...q.choices.filter((_, i) => i !== q.answer).map((c) => c.length)));
    expect(standOut.map((q) => q.choices[q.answer])).toEqual([]);
    // Where the right answer falls by length (longest, 2nd, 3rd, shortest) is spread out too.
    const ranks = [0, 0, 0, 0];
    for (const q of qs) {
      const lens = q.choices.map((c) => c.length);
      ranks[Math.min([...lens].sort((a, b) => b - a).indexOf(lens[q.answer]), 3)]++;
    }
    for (const r of ranks) expect(r / qs.length).toBeLessThan(0.4);
  });
});
