import { describe, expect, it } from "vitest";
import { agreement } from "./review";

describe("coach agreement", () => {
  it("measures the gap, the share within 10 points and the lean", () => {
    const a = agreement([{ ai: 80, human: 70 }, { ai: 60, human: 65 }, { ai: null, human: 50 }, { ai: 90, human: 60 }])!;
    expect(a.n).toBe(3);
    expect(a.gap).toBe(15);
    expect(a.within10).toBe(67);
    expect(a.bias).toBe(12);
    expect(agreement([])).toBeNull();
  });
});
