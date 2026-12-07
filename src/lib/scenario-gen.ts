// Writing new practice scenarios with Claude once someone has finished an area's
// built-in set. Output is checked and the right answer's position is shuffled so
// it isn't always the same letter.
import { z } from "zod";
import type { Scenario } from "./guides";

export const GEN_PER_ROUND = 5;
export const GEN_PER_DAY = 4;

export const SCENARIO_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["scenarios"],
  properties: {
    scenarios: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "situation", "question", "choices", "answer", "why"],
        properties: {
          title: { type: "string" },
          situation: { type: "string" },
          question: { type: "string" },
          choices: { type: "array", items: { type: "string" } },
          answer: { type: "integer" },
          why: { type: "string" },
        },
      },
    },
  },
} as const;

const One = z.object({
  title: z.string().trim().min(3).max(140),
  situation: z.string().trim().min(40).max(1500),
  question: z.string().trim().min(5).max(300),
  choices: z.array(z.string().trim().min(2).max(400)).length(4),
  answer: z.number().int().min(0).max(3),
  why: z.string().trim().min(20).max(1200),
});

export function scenarioSystem(category: string, level: string, avoid: string[]): string {
  return `You write practice scenarios for professional fundraisers (advancement and development staff) in the United States.
Area: ${category}. The learner is ${level}.
Write ${GEN_PER_ROUND} new scenarios for this area. Each one is a realistic situation a fundraiser actually meets, with specific details (a donor's age, giving history, the institution, amounts, timing), a question asking what they should do, four plausible choices and one best answer.
Rules:
- Vary the setting: universities, hospitals, independent schools, arts and culture, human services, faith-based groups and national nonprofits.
- Wrong choices should be tempting mistakes real fundraisers make, not obviously silly.
- Length must not give the answer away: write all four choices with the same level of detail and within about 15% of each other in length. Each wrong choice gives a plausible reason too. Across the set, vary where the best answer falls by length: sometimes the longest, sometimes the shortest, sometimes in between. It does not use more careful or balanced wording than the others.
- The explanation says why the best answer is right and what is wrong with the most tempting alternative, in two to four sentences.
- Follow professional ethics (donor-centered, AFP Code of Ethics, Donor Bill of Rights). Never advise tax or legal specifics beyond pointing to the donor's advisors.
- Plain English, no jargon without explaining it. No real people's names.
- "answer" is the zero-based index of the best choice.
Do not repeat these titles or their situations: ${avoid.slice(0, 60).join(" | ") || "none"}.`;
}

/** True when the right answer stands out by length (over 15% longer than every other choice). */
export function lengthGivesAway(choices: string[], answer: number): boolean {
  const other = Math.max(...choices.filter((_, i) => i !== answer).map((c) => c.length));
  return choices[answer].length > 1.15 * other;
}

/** Validates Claude's output, drops any scenario whose answer is given away by length, and shuffles the choices. */
export function parseGenerated(text: string, category: string, rand: () => number = Math.random): Scenario[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const list = (data as { scenarios?: unknown[] })?.scenarios;
  if (!Array.isArray(list)) return [];
  const out: Scenario[] = [];
  for (const raw of list.slice(0, GEN_PER_ROUND)) {
    const r = One.safeParse(raw);
    if (!r.success || lengthGivesAway(r.data.choices, r.data.answer)) continue;
    const order = [0, 1, 2, 3].sort(() => rand() - 0.5);
    out.push({ category, ...r.data, choices: order.map((i) => r.data.choices[i]), answer: order.indexOf(r.data.answer) });
  }
  return out;
}
