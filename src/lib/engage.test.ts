import { describe, expect, it } from "vitest";
import { bestFits, fit } from "./engage";

const trip = { id: "o1", title: "Business school trek to San Francisco", kind: "TRIP", date: null, location: "San Francisco, CA", tags: "business, entrepreneurs, startups, alumni", description: "MBA students visit startups and venture firms." };
const alum = { id: "p1", name: "Lee", location: "San Francisco, CA", interests: "startups, venture capital", notes: "", alumni: true, volunteer: false, boardOrCommittee: false };
const far = { id: "p2", name: "Kim", location: "Boston, MA", interests: "music", notes: "", alumni: false, volunteer: false, boardOrCommittee: false };

describe("engage", () => {
  it("explains a strong fit", () => {
    const m = fit(trip, alum);
    expect(m.score).toBeGreaterThanOrEqual(70);
    expect(m.why.join(" ")).toMatch(/startups/);
    expect(m.why).toContain("Lives in San Francisco");
  });
  it("skips people with no fit", () => {
    expect(fit(trip, far).score).toBe(0);
    expect(bestFits([trip], [alum, far]).map((m) => m.personId)).toEqual(["p1"]);
  });
});
