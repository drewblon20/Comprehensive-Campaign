import { describe, expect, it } from "vitest";
import { tierFromTitle, tierMismatch } from "./hierarchy";

describe("tierFromTitle", () => {
  it.each([
    ["VP of Advancement", 8],
    ["Vice President for Advancement", 8],
    ["Vice Chancellor for Institutional Advancement", 8],
    ["Associate Vice President, Principal Gifts", 7],
    ["Senior Associate Vice President", 7],
    ["Assistant Vice President, Annual Giving", 6],
    ["Senior Director of Development", 5],
    ["Executive Director of Development", 5],
    ["Director of Major Gifts", 4],
    ["Associate Director of Development", 3],
    ["Assistant Director of Annual Giving", 2],
    ["Major Gift Officer", 3],
    ["Senior Development Officer", 3],
    ["Development Officer", 2],
    ["Advancement Coordinator", 1],
    ["Prospect Research Analyst", 1],
  ])("%s is tier %i", (title, n) => expect(tierFromTitle(title)).toBe(n));

  it("returns null when the title says nothing clear", () => {
    expect(tierFromTitle("")).toBeNull();
    expect(tierFromTitle("Campaign lead")).toBeNull();
  });
});

describe("tierMismatch", () => {
  it("flags a VP on tier 3", () => expect(tierMismatch("VP of Advancement", 3)).toMatch(/usually means tier 8.*set to 3/));
  it("allows a one-tier difference", () => expect(tierMismatch("Senior Director of Development", 4)).toBeNull());
  it("is quiet when the title matches", () => expect(tierMismatch("Major Gift Officer", 3)).toBeNull());
  it("is quiet for unclear titles", () => expect(tierMismatch("Campaign lead", 1)).toBeNull());
});
