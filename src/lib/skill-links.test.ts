import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { SKILL_LESSON, SKILL_MODULE, SKILL_VIDEO } from "./practice-insights";
import { SKILLS } from "./coach";
import videos from "../data/academy-videos.json";

const mod = (n: number) => JSON.parse(readFileSync(`prisma/academy/module-${String(n).padStart(2, "0")}.json`, "utf8")) as { lessons: { title: string }[] };

describe("debrief links for each practice skill", () => {
  it("points every skill at a lesson and video that exist", () => {
    for (const s of SKILLS) {
      const [m, title] = SKILL_LESSON[s];
      expect(mod(m).lessons.map((l) => l.title), s).toContain(title);
      expect(SKILL_MODULE[s], s).toBe(m);
      expect((videos as { no: number }[]).some((v) => v.no === SKILL_VIDEO[s]), s).toBe(true);
    }
  });
  it("doesn't send the next step to the objections lesson", () => {
    expect(SKILL_LESSON["Clear next step"][1]).toBe("Moves management");
  });
});
