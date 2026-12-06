import { describe, expect, it } from "vitest";
import { cleanGifts, cleanSources, rate, researchNextStep, type ResearchInput } from "./research";

const base: ResearchInput = { career: "", realEstate: null, properties: 0, stock: null, business: null, foundation: null, publicGifts: [], largestGift: 0, screening: null, sources: [] };

describe("research rating", () => {
  it("is unrated with no signals", () => {
    const r = rate(base);
    expect(r.estimate).toBe(0);
    expect(r.confidence).toBe("None");
    expect(r.letter).toBe("–");
  });

  it("uses career alone only as a weak, low-confidence guess", () => {
    const r = rate({ ...base, career: "public_exec" });
    expect(r.estimate).toBeGreaterThan(0);
    expect(r.confidence).toBe("Low");
  });

  it("ignores career once real evidence exists", () => {
    const r = rate({ ...base, career: "public_exec", realEstate: 1_000_000, properties: 1 });
    expect(r.high).toBe(100_000);
    expect(r.low).toBe(50_000);
  });

  it("combines independent signals and raises confidence with sources", () => {
    const sources = [{ label: "County assessor", url: "https://example.org/a" }, { label: "SEC Form 4", url: "https://example.org/b" }];
    const r = rate({ ...base, realEstate: 3_000_000, properties: 2, stock: 10_000_000, publicGifts: [{ org: "City Museum", amount: 100_000 }], sources });
    expect(r.confidence).toBe("High");
    expect(r.low).toBe(500_000); // stock 5%, real estate 5% = 150K, gifts 3x = 300K
    expect(r.high).toBe(1_000_000);
    expect(r.letter).toBe("C");
  });

  it("caps confidence when sources are missing", () => {
    const r = rate({ ...base, realEstate: 3_000_000, stock: 10_000_000, publicGifts: [{ org: "X", amount: 100_000 }] });
    expect(r.confidence).toBe("Medium");
    expect(r.confidenceWhy).toMatch(/sources/);
  });

  it("recommends a qualification visit for high capacity and low affinity", () => {
    const r = rate({ ...base, stock: 20_000_000, sources: [{ label: "a", url: "https://a.org" }, { label: "b", url: "https://b.org" }] });
    const steps = researchNextStep({ rating: r, affinity: 10, stage: "IDENTIFIED", age: null, career: "", foundation: null });
    expect(steps.some((s) => s.title.includes("qualification"))).toBe(true);
  });

  it("suggests an ask when capacity and affinity are both there, and planned giving for older donors", () => {
    const r = rate({ ...base, largestGift: 50_000 });
    const steps = researchNextStep({ rating: r, affinity: 80, stage: "ASK_READY", age: 74, career: "", foundation: null });
    expect(steps[steps.length - 2].title).toBe("Prepare the ask");
    expect(steps.at(-1)!.title).toMatch(/planned giving/);
  });

  it("cleans untrusted gifts and sources", () => {
    expect(cleanGifts([{ org: "A", amount: "5000" }, { org: "", amount: 1 }, "x"])).toEqual([{ org: "A", amount: 5000, year: null }]);
    expect(cleanSources([{ label: "x", url: "javascript:alert(1)" }, { label: "", url: "https://ok.org/p" }])).toEqual([{ label: "x", url: "" }, { label: "", url: "https://ok.org/p" }]);
  });
});
