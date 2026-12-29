import { describe, expect, it } from "vitest";
import { nextMove, personaFromProspect, weekMoves } from "./moves";

const today = new Date("2026-12-07T00:00:00Z");
const ago = (n: number) => new Date(today.getTime() - n * 86_400_000);
const base = { id: "p1", name: "Dana Lee", stage: "CULTIVATING" as const, ask: 250000, lastContact: ago(10), notes: "Loves the nursing program." };

describe("nextMove", () => {
  it("flags quiet relationships", () => {
    expect(nextMove({ ...base, lastContact: ago(90) }, today)).toEqual({ text: "No contact in 90 days: plan a touchpoint", urgent: true });
  });
  it("names the ask when ready", () => {
    expect(nextMove({ ...base, stage: "ASK_READY" }, today).text).toBe("Make the $250,000 ask");
  });
  it("follows up an old ask", () => {
    expect(nextMove({ ...base, stage: "ASKED", lastContact: ago(30) }, today)).toEqual({ text: "Follow up on the ask (30 days)", urgent: true });
  });
});

describe("personaFromProspect", () => {
  it("practices the conversation the officer picks, with the ask only for asks and upgrades", () => {
    const planned = personaFromProspect({ ...base, stage: "CULTIVATING", ask: 400000 }, "planned");
    expect(planned.purpose).toBe("planned");
    expect(planned.askAmount).toBe(0);
    const up = personaFromProspect({ ...base, stage: "CULTIVATING", ask: 400000 }, "upgrade");
    expect(up.askAmount).toBe(400000);
    expect(personaFromProspect({ ...base, stage: "CULTIVATING", ask: 400000 }).purpose).toBe("cultivation");
  });
  it("builds a practice donor from the record", () => {
    const p = personaFromProspect({ ...base, stage: "ASK_READY", lifetimeGiving: 40000, giftYears: 12, alumni: true, priority: "Nursing scholarships", age: 61 });
    expect(p.purpose).toBe("ask");
    expect(p.askAmount).toBe(250000);
    expect(p.givingHistory).toContain("$40,000 given in total over 12 years");
    expect(p.connection).toContain("alumnus");
    expect(p.designation).toBe("Nursing scholarships");
    expect(p.prospectId).toBe("p1");
  });
});

describe("weekMoves", () => {
  it("puts overdue learning and urgent donors first", () => {
    const m = weekMoves({
      today,
      overdue: [{ title: "Making the ask", href: "/learn/x" }],
      assigned: [],
      nextLesson: { title: "Why people give", module: "Foundations", href: "/learn/y" },
      prospects: [{ ...base, id: "a", ask: 10000 }, { ...base, id: "b", stage: "ASK_READY" }],
      lastPractice: null,
      simulator: true,
      nextLive: null,
      question: { title: "Q?", href: "/community/t/1", answers: 0 },
    });
    expect(m[0].kind).toBe("learn");
    expect(m[0].urgent).toBe(true);
    expect(m[1].title).toContain("Make the $250,000 ask");
    expect(m[1].secondary?.href).toBe("/pipeline/b/rehearse");
    expect(m.some((x) => x.kind === "practice")).toBe(true);
    expect(m.some((x) => x.key === "l")).toBe(false); // overdue work comes before new lessons
  });
});
