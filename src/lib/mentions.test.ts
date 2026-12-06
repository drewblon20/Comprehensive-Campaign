import { describe, expect, it } from "vitest";
import { findMentions, nameParts } from "./mentions";

const people = [
  { id: "a", name: "Margaret Hale" },
  { id: "b", name: "The Chen Family" },
  { id: "c", name: "David Smith" },
  { id: "d", name: "Anna Smith" },
  { id: "e", name: "Dr. Ruth A. Park" },
];

describe("mentions", () => {
  it("parses names", () => {
    expect(nameParts("Dr. Ruth A. Park").last).toBe("Park");
    expect(nameParts("The Chen Family")).toMatchObject({ last: "Chen", family: true });
  });
  it("finds full names and unique family names, never itself", () => {
    const f = findMentions("Lunch went well. The Chens said Margaret Hale got them into scholarship giving. Ruth Park joined.", "b", people);
    expect(f.map((x) => x.targetId).sort()).toEqual(["a", "e"]);
    const g = findMentions("Met with the Chen family and Mrs. Hale.", "x", people);
    expect(g.map((x) => x.targetId).sort()).toEqual(["a", "b"]);
    expect(g.find((x) => x.targetId === "a")!.snippet).toContain("Mrs. Hale");
  });
  it("doesn't guess between people who share a last name", () => {
    expect(findMentions("Saw Mr. Smith at the game.", "x", people)).toEqual([]);
    expect(findMentions("Anna Smith sends her best.", "x", people).map((x) => x.targetId)).toEqual(["d"]);
  });
});

import { safeNext } from "./safe-next";
describe("safeNext", () => {
  it("allows same-site paths only", () => {
    expect(safeNext("/settings?welcome=1")).toBe("/settings?welcome=1");
    expect(safeNext("//evil.example")).toBe("/dashboard");
    expect(safeNext("/\\evil.example")).toBe("/dashboard");
    expect(safeNext("https://evil.example")).toBe("/dashboard");
    expect(safeNext(null)).toBe("/dashboard");
  });
});
