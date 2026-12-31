import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN, dueState, inQueue, parsePlan, planOf, planText, tasksForGift } from "./stewardship";
import { askHistory, decisionState, statusChange, statusFromSfStage } from "./asks";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const today = d("2026-12-31");

describe("stewardship plans", () => {
  it("gives a recent gift of note every step, dated from the gift", () => {
    const t = tasksForGift({ amount: 5000, date: d("2026-12-20"), giftCount: 1 }, DEFAULT_PLAN, 1000, today);
    expect(t).toHaveLength(DEFAULT_PLAN.length);
    expect(t[0]).toEqual({ title: "Thank-you call", dueOn: d("2026-12-22") });
  });
  it("skips small, grouped, future and old gifts", () => {
    expect(tasksForGift({ amount: 500, date: d("2026-12-20"), giftCount: 1 }, DEFAULT_PLAN, 1000, today)).toEqual([]);
    expect(tasksForGift({ amount: 50000, date: d("2026-12-20"), giftCount: 40 }, DEFAULT_PLAN, 1000, today)).toEqual([]);
    expect(tasksForGift({ amount: 5000, date: d("2027-01-05"), giftCount: 1 }, DEFAULT_PLAN, 1000, today)).toEqual([]);
    expect(tasksForGift({ amount: 5000, date: d("2026-10-01"), giftCount: 1 }, DEFAULT_PLAN, 1000, today)).toEqual([]);
  });
  it("reads an organization's own plan and round-trips it", () => {
    const p = parsePlan("7 | Handwritten note\n\n2 | Call from the dean");
    expect(p).toEqual([{ days: 2, title: "Call from the dean" }, { days: 7, title: "Handwritten note" }]);
    expect(planText(p as never)).toBe("2 | Call from the dean\n7 | Handwritten note");
    expect(parsePlan("Call them soon")).toHaveProperty("error");
    expect(parsePlan("2 | Call\n3 | call")).toHaveProperty("error");
    expect(planOf([])).toBe(DEFAULT_PLAN);
  });
  it("knows what's late", () => {
    expect(dueState(d("2026-12-30"), today)).toBe("late");
    expect(dueState(today, today)).toBe("today");
    expect(dueState(d("2027-01-05"), today)).toBe("week");
  });
});

describe("portfolio queues", () => {
  const p = { stage: "CULTIVATING", ownerId: "u1", lastContact: d("2026-12-01"), followUpOn: null, lastGiftDate: null, ask: 10000, capacity: null };
  it("finds overdue, quiet and ask-ready donors", () => {
    expect(inQueue("overdue", { ...p, followUpOn: d("2026-12-30") }, today)).toBe(true);
    expect(inQueue("overdue", { ...p, followUpOn: today }, today)).toBe(false);
    expect(inQueue("quiet", { ...p, lastContact: d("2026-05-01") }, today)).toBe(true);
    expect(inQueue("quiet", { ...p, lastContact: d("2026-05-01"), stage: "CLOSED" }, today)).toBe(false);
    expect(inQueue("askready", { ...p, stage: "ASK_READY", lastContact: d("2026-08-01") }, today)).toBe(true);
    expect(inQueue("askready", { ...p, stage: "ASK_READY" }, today)).toBe(false);
  });
  it("finds lapsed givers and unassigned major prospects", () => {
    expect(inQueue("lapsed", { ...p, lastGiftDate: d("2025-06-01") }, today)).toBe(true);
    expect(inQueue("lapsed", { ...p, lastGiftDate: d("2026-06-01") }, today)).toBe(false);
    expect(inQueue("lapsed", { ...p, lastGiftDate: d("2019-06-01") }, today)).toBe(false);
    expect(inQueue("unassigned", { ...p, ownerId: null, capacity: 100000 }, today)).toBe(true);
    expect(inQueue("unassigned", { ...p, ownerId: null }, today)).toBe(false);
  });
});

describe("asks", () => {
  it("sets the dates a status change implies", () => {
    expect(statusChange("PRESENTED", { presentedOn: null, decidedOn: null }, today)).toEqual({ status: "PRESENTED", presentedOn: today, decidedOn: null });
    expect(statusChange("ACCEPTED", { presentedOn: d("2026-11-01"), decidedOn: null }, today)).toEqual({ status: "ACCEPTED", decidedOn: today });
    expect(statusChange("PLANNED", { presentedOn: d("2026-11-01"), decidedOn: today }, today)).toEqual({ status: "PLANNED", presentedOn: null, decidedOn: null });
  });
  it("flags decisions that are due or late, only for asks awaiting one", () => {
    expect(decisionState({ status: "PRESENTED", decisionBy: d("2026-12-20") }, today)).toBe("late");
    expect(decisionState({ status: "PRESENTED", decisionBy: d("2027-01-10") }, today)).toBe("soon");
    expect(decisionState({ status: "PRESENTED", decisionBy: d("2027-03-10") }, today)).toBe("");
    expect(decisionState({ status: "PLANNED", decisionBy: d("2026-12-20") }, today)).toBe("");
  });
  it("reads Salesforce stages", () => {
    expect(statusFromSfStage("Proposal/Price Quote", false, false)).toBe("PRESENTED");
    expect(statusFromSfStage("Cultivation", false, false)).toBe("PLANNED");
    expect(statusFromSfStage("Closed Won", true, true)).toBe("ACCEPTED");
    expect(statusFromSfStage("Closed Lost", true, false)).toBe("DECLINED");
  });
  it("summarizes how decided asks went", () => {
    expect(askHistory([{ status: "ACCEPTED", amount: 100, committed: 80 }, { status: "DECLINED", amount: 50, committed: null }, { status: "PRESENTED", amount: 10, committed: null }])).toEqual({ decided: 2, accepted: 1, rate: 0.5, realized: 0.8 });
  });
});
