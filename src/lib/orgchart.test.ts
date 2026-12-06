import { describe, expect, it } from "vitest";
import { buildChart, makesCycle, type ChartPerson } from "./orgchart";

const P = (id: string, tier: number, team: string, reportsToId: string | null = null, staff = true): ChartPerson => ({ id, userId: id, name: id, title: "", team, tier, staff, reportsToId });

describe("org chart", () => {
  it("connects everyone under one root", () => {
    const { roots, others } = buildChart([P("vp", 8, "Leadership"), P("dir", 6, "Major Gifts", "vp"), P("mgo", 4, "Major Gifts"), P("ag", 3, "Annual Giving"), P("board", 1, "", null, false)]);
    expect(roots).toHaveLength(1);
    expect(roots[0].p.id).toBe("vp");
    const dir = roots[0].children.find((c) => c.p.id === "dir")!;
    expect(dir.inferred).toBe(false);
    expect(dir.children[0].p.id).toBe("mgo");
    expect(dir.children[0].inferred).toBe(true);
    expect(roots[0].children.some((c) => c.p.id === "ag")).toBe(true);
    expect(others.map((o) => o.id)).toEqual(["board"]);
  });
  it("ignores loops", () => {
    const people = [P("a", 8, "x", "b"), P("b", 6, "x", "a")];
    expect(makesCycle(people, "a", "b")).toBe(true);
    const { roots } = buildChart(people);
    expect(roots).toHaveLength(1);
    expect(roots[0].children).toHaveLength(1);
  });
});
