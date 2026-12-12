import { describe, expect, it } from "vitest";
import { coverage, insight, profile, type CompSim } from "./competency";

const fb = (d: number, l: number, p: number, i: number, o: number, r: number, n: number) => ({ categories: [
  { name: "Rapport and opening", score: r }, { name: "Discovery questions", score: d }, { name: "Listening and reflecting", score: l },
  { name: "Connecting to impact", score: i }, { name: "Purpose achieved", score: p }, { name: "Handling objections", score: o }, { name: "Clear next step", score: n } ] });
const sim = (userId: string, purpose: string, score: number, f: unknown, day: number): CompSim => ({ userId, purpose, score, feedback: f, createdAt: new Date(2026, 10, day) });

describe("competency", () => {
  const a = [sim("a", "ask", 50, fb(9, 9, 4, 5, 8, 9, 9), 1), sim("a", "discovery", 60, fb(9, 9, 6, 5, 8, 9, 9), 2), sim("a", "stewardship", 70, fb(8, 8, 6, 5, 8, 9, 9), 3), sim("a", "ask", 80, fb(9, 9, 5, 5, 8, 9, 9), 4)];
  const b = [sim("b", "ask", 40, fb(3, 3, 9, 9, 3, 6, 6), 1), sim("b", "discovery", 45, fb(2, 3, 8, 8, 3, 6, 6), 2)];
  it("scores competencies on a 1-5 scale", () => {
    const p = profile(a);
    expect(p.discovery).toBeGreaterThan(4.3);
    expect(p.asking).toBeLessThan(3.3);
    expect(p.improvement).toBe(20);
    expect(p.meetings).toBe(4);
  });
  it("needs two rated meetings", () => {
    expect(profile([a[0]]).discovery).toBeNull();
  });
  it("tells team-wide gaps from individual ones", () => {
    const officers = [{ userId: "a", name: "Ana", p: profile(a) }, { userId: "b", name: "Ben", p: profile(b) }, { userId: "c", name: "Cy", p: profile(a.map((x) => ({ ...x, userId: "c" }))) }];
    const team = profile([...a, ...b, ...a.map((x) => ({ ...x, userId: "c" }))]);
    const ins = insight(team, officers);
    expect(ins.coach.some((c) => c.name === "Ben" && c.key === "discovery")).toBe(true);
    expect(ins.lines.join(" ")).toMatch(/strongest/);
  });
  it("counts meeting types", () => {
    expect(coverage(a, [["ask", "Ask"], ["planned", "Planned"]])).toEqual([{ key: "ask", label: "Ask", n: 2 }, { key: "planned", label: "Planned", n: 0 }]);
  });
});
