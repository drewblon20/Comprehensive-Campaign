import { describe, expect, it } from "vitest";
import { suggest } from "./officer-match";

const people = [
  { userId: "u1", name: "Andrew Blon", email: "ablon@tech.edu" },
  { userId: "u2", name: "Dana M. Ortiz", email: "dana@tech.edu" },
  { userId: "u3", name: "Sam Lee", email: "slee@tech.edu" },
  { userId: "u4", name: "Sara Lee", email: "sara.lee@tech.edu" },
];

describe("matching CRM users to people here", () => {
  it("prefers a work email, then the same name, then a close name", () => {
    const s = suggest([
      { id: "a", name: "Andy Blon", email: "ABLON@tech.edu" },
      { id: "b", name: "Dana M. Ortiz" },
      { id: "c", name: "Dana Ortiz Jr." },
    ], people);
    expect(s.get("a")).toEqual({ userId: "u1", why: "email" });
    expect(s.get("b")).toEqual({ userId: "u2", why: "name" });
    expect(s.get("c")).toEqual({ userId: "u2", why: "close" });
  });
  it("makes no guess when two people fit, or nobody does", () => {
    const s = suggest([{ id: "d", name: "S. Lee" }, { id: "e", name: "Integration User" }, { id: "f", name: "Pat Kim" }], people);
    expect(s.size).toBe(0);
  });
});
