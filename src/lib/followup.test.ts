import { describe, expect, it } from "vitest";
import { dueLabel, followUpIcs, planFollowUps, suggestFollowUp, todoFor, whyNow } from "./followup";
import { weekMoves } from "./moves";

const today = new Date("2026-12-12T00:00:00Z");
const day = (n: number) => new Date(today.getTime() + n * 86_400_000);
const base = { id: "p", name: "Jane Doe", stage: "CULTIVATING" as const, ask: 50000, lastContact: day(-10), followUpOn: null as Date | null, followUpNote: "" };

describe("follow-ups", () => {
  it("buckets by due date and keeps your own note as the step", () => {
    const plan = planFollowUps([
      { ...base, id: "a", followUpOn: day(-3), followUpNote: "Send the proposal" },
      { ...base, id: "b", followUpOn: day(0) },
      { ...base, id: "c", followUpOn: day(4) },
      { ...base, id: "d", followUpOn: day(30) },
      { ...base, id: "e", lastContact: day(-120) },
      { ...base, id: "f" },
      { ...base, id: "g", stage: "CLOSED" },
    ], today);
    expect(plan.overdue.map((t) => t.p.id)).toEqual(["a"]);
    expect(plan.overdue[0].what).toBe("Send the proposal");
    expect(plan.today.map((t) => t.p.id)).toEqual(["b"]);
    expect(plan.week.map((t) => t.p.id)).toEqual(["c"]);
    expect(plan.later).toBe(1);
    expect(plan.attention.map((t) => t.p.id)).toEqual(["e"]);
    expect(plan.unplanned).toBe(2);
  });

  it("labels due dates plainly", () => {
    expect(dueLabel(todoFor({ ...base, followUpOn: day(-2) }, today), day(-2))).toBe("2 days overdue");
    expect(dueLabel(todoFor({ ...base, followUpOn: day(0) }, today), day(0))).toBe("Due today");
    expect(dueLabel(todoFor({ ...base, followUpOn: day(1) }, today), day(1))).toBe("Due tomorrow");
    expect(dueLabel(todoFor({ ...base, followUpOn: day(3) }, today), day(3))).toBe("Due Tuesday");
    expect(dueLabel(todoFor({ ...base, followUpOn: day(20) }, today), day(20))).toBe("Due Jan 1");
  });

  it("explains why, by stage and silence", () => {
    expect(whyNow({ stage: "IDENTIFIED", lastContact: null }, today)).toMatch(/discovery visit/);
    expect(whyNow({ stage: "CULTIVATING", lastContact: day(-90) }, today)).toMatch(/two months/);
    expect(whyNow({ stage: "ASKED", lastContact: day(-30) }, today)).toMatch(/stall/);
    expect(whyNow({ stage: "CLOSED", lastContact: day(-5) }, today)).toMatch(/next, larger gift/);
  });

  it("suggests a sensible next date and builds a calendar file", () => {
    expect(suggestFollowUp("ASK_READY", today).toISOString().slice(0, 10)).toBe("2026-12-19");
    const ics = followUpIcs({ id: "p1", name: "Doe, Jane", followUpOn: day(2), followUpNote: "Call; confirm tour" }, "https://x/pipeline/p1", today);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261214");
    expect(ics).toContain("DTEND;VALUE=DATE:20261215");
    expect(ics).toContain("SUMMARY:Follow up: Doe\\, Jane");
    expect(ics).toContain("Call\\; confirm tour");
  });

  it("puts due follow-ups first in Your week", () => {
    const moves = weekMoves({
      today, overdue: [], assigned: [], nextLesson: null, lastPractice: today, simulator: true, nextLive: null, question: null,
      prospects: [
        { ...base, id: "big", ask: 900000, notes: "", lastContact: day(-100) },
        { ...base, id: "due", ask: 10000, notes: "", followUpOn: day(-1), followUpNote: "Send thank-you note" },
      ],
    });
    expect(moves[0].title).toBe("Jane Doe: Send thank-you note");
    expect(moves[0].detail).toMatch(/^Follow-up 1 day overdue/);
  });
});
