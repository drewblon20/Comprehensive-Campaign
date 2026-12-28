import { describe, expect, it } from "vitest";
import { materialsCategory, toShare } from "./materials";
import type { Line } from "./simulator";

const you = (text: string): Line => ({ role: "you", text });
const donor = (text: string): Line => ({ role: "donor", text });

describe("using materials", () => {
  it("only scores when the screen was shared", () => {
    expect(materialsCategory([you("Hello")], null)).toBeNull();
    expect(toShare(null)).toBeNull();
    expect(toShare({ count: 0 })).toBeNull();
    expect(toShare({ count: 2, firstMin: 4.5 })).toEqual({ count: 2, firstMin: 4.5 });
  });
  it("rewards introducing it after discovery, asking for a reaction and tying it to the donor", () => {
    const lines = [you("What first drew you to engineering?"), donor("My husband."), you("How would you like to honor him?"), donor("Something lasting."),
      you("Let me share the rendering of the new engineering wing."), you("You mentioned your husband loved the labs; this is where students would work. What do you think?")];
    const c = materialsCategory(lines, { count: 1, firstMin: 5 })!;
    expect(c.score).toBe(10);
    expect(c.note).toContain("first at about minute 5");
  });
  it("coaches a share that came early, unexplained and without a question", () => {
    const c = materialsCategory([you("Hi, thanks for meeting."), you("Okay.")], { count: 1, firstMin: 0.5 })!;
    expect(c.score).toBe(1);
    expect(c.note).toMatch(/Say what you're showing/);
    expect(c.note).toMatch(/What stands out to you/);
  });
});
