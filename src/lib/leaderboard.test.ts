import { describe, expect, it } from "vitest";
import { EMPTY, points, rank } from "./leaderboard";

describe("leaderboard", () => {
  it("caps practice and lessons", () => {
    expect(points({ ...EMPTY, practice: 50, lessons: 100 })).toBe(10 * 2 + 15);
    expect(points({ ...EMPTY, asks: 1, closed: 1 })).toBe(15);
  });
  it("shares ranks on ties", () => {
    const r = rank([{ n: "a", tally: { ...EMPTY, asks: 1 } }, { n: "b", tally: { ...EMPTY, asks: 2 } }, { n: "c", tally: { ...EMPTY, asks: 1 } }]);
    expect(r.map((x) => [x.n, x.rank])).toEqual([["b", 1], ["a", 2], ["c", 2]]);
  });
});
