import { describe, expect, it } from "vitest";
import { crmIdOf, fromAction, fromConstituent, fromGift, fromRelationship, givingFrom, toAction } from "./skyapi";

const names = { funds: new Map([["f1", "Business analytics lab"]]), campaigns: new Map([["c1", "Fisher Forward"]]), appeals: new Map([["a1", "Spring phonathon"]]) };
const donor = new Map([["280", { crmId: "OSU-20101", name: "Priya Okafor" }]]);

describe("Raiser's Edge records coming in", () => {
  it("uses the lookup ID staff know, or the system ID", () => {
    expect(crmIdOf({ id: "280", lookup_id: "OSU-20101" })).toBe("OSU-20101");
    expect(crmIdOf({ id: "280", lookup_id: " " })).toBe("280");
  });
  it("turns a constituent into a donor, keeping the system ID", () => {
    const p = fromConstituent({ id: "280", lookup_id: "OSU-20101", name: "Priya Okafor", address: { city: "Pittsburgh", state: "PA" }, birthdate: { y: 1962, m: 6, d: 1 } }, new Date("2026-12-30"));
    expect(p).toMatchObject({ recordId: "280", externalId: "OSU-20101", name: "Priya Okafor", location: "Pittsburgh, PA", age: 64, lifetimeGiving: 0 });
  });
  it("builds a name from first and last, and skips the deceased", () => {
    expect(fromConstituent({ id: "1", first: "Ann", last: "Lee" })?.name).toBe("Ann Lee");
    expect(fromConstituent({ id: "2", name: "Sam Roe", deceased: true })).toBeNull();
    expect(fromConstituent({ id: "3" })).toBeNull();
  });
  it("reads a gift with its fund, campaign and appeal names", () => {
    const g = fromGift({ id: "g9", lookup_id: "G-9", constituent_id: "280", type: "Donation", date: "2026-11-25T00:00:00", amount: { value: 10000 }, gift_splits: [{ fund_id: "f1", campaign_id: "c1", appeal_id: "a1" }] }, donor, names);
    expect(g).toMatchObject({ externalId: "G-9", constituentId: "OSU-20101", donorName: "Priya Okafor", amount: 10000, pledge: false, fund: "Business analytics lab", campaign: "Fisher Forward", appeal: "Spring phonathon" });
    expect(g?.date.toISOString().slice(0, 10)).toBe("2026-11-25");
  });
  it("marks promises as pledges and skips gifts it can't place", () => {
    const base = { id: "g1", constituent_id: "280", date: "2026-01-02T00:00:00", amount: { value: 500 } };
    expect(fromGift({ ...base, type: "Pledge" }, donor, names)?.pledge).toBe(true);
    expect(fromGift({ ...base, type: "RecurringGift" }, donor, names)?.pledge).toBe(true);
    expect(fromGift({ ...base, type: "PledgePayment" }, donor, names)?.pledge).toBe(false);
    expect(fromGift({ ...base, constituent_id: "999" }, donor, names)).toBeNull();
    expect(fromGift({ ...base, amount: { value: 0 } }, donor, names)).toBeNull();
    expect(fromGift({ ...base, gift_status: "Rejected" }, donor, names)).toBeNull();
  });
  it("turns an action into a contact report", () => {
    const r = fromAction({ id: "a5", category: "Meeting", type: "Visit", date: "2026-08-26T00:00:00", summary: "Lunch in Pittsburgh", description: "Talked about the analytics lab." }, "OSU-20101");
    expect(r).toMatchObject({ externalId: "a5", constituentId: "OSU-20101", kind: "VISIT", summary: "Lunch in Pittsburgh\n\nTalked about the analytics lab." });
    expect(fromAction({ id: "a6", category: "Phone Call", date: "2026-08-26", summary: "Call" }, "x")?.kind).toBe("CALL");
    expect(fromAction({ id: "a7", category: "Task/Other", date: "2026-08-26" }, "x")).toBeNull();
  });
  it("keeps relationships between donors we hold", () => {
    const ids = new Map([["280", "OSU-20101"], ["281", "OSU-20102"]]);
    expect(fromRelationship({ constituent_id: "280", relation_id: "281", type: "Spouse" }, ids)).toEqual({ fromId: "OSU-20101", toId: "OSU-20102", label: "Spouse" });
    expect(fromRelationship({ constituent_id: "280", relation_id: "999", type: "Friend" }, ids)).toBeNull();
  });
  it("works out giving from money received, not pledges", () => {
    const d = (s: string) => new Date(s);
    expect(givingFrom([
      { amount: 2000, date: d("1999-08-15"), kind: "CASH" }, { amount: 1000, date: d("2015-08-19"), kind: "CASH" },
      { amount: 10000, date: d("2026-11-25"), kind: "CASH" }, { amount: 50000, date: d("2026-12-01"), kind: "PLEDGE" },
    ])).toEqual({ lifetimeGiving: 13000, largestGift: 10000, lastGiftDate: d("2026-11-25"), firstGiftYear: 1999, giftYears: 3 });
    expect(givingFrom([]).lifetimeGiving).toBe(0);
  });
});

describe("contact reports going back", () => {
  it("becomes a completed action with the right category", () => {
    const a = toAction({ id: "r1", date: new Date("2026-12-29"), kind: "VISIT", summary: "Lunch.", nextStep: "Send the fund overview", authorName: "Casey Tester" }, "280");
    expect(a).toMatchObject({ constituent_id: "280", category: "Meeting", date: "2026-12-29T00:00:00", summary: "Lunch.", completed: true });
    expect(a.description).toContain("Next step: Send the fund overview");
    expect(a.description).toContain("Logged by Casey Tester");
    expect(toAction({ id: "r2", date: new Date("2026-12-29"), kind: "CALL", summary: "x", nextStep: "", authorName: "" }, "280").category).toBe("Phone Call");
  });
  it("keeps the summary within Raiser's Edge's 255 characters", () => {
    const long = "word ".repeat(120);
    const a = toAction({ id: "r3", date: new Date("2026-12-29"), kind: "NOTE", summary: long, nextStep: "", authorName: "" }, "280");
    expect(a.summary.length).toBeLessThanOrEqual(255);
    expect(a.summary.endsWith("...")).toBe(true);
    expect(a.category).toBe("Task/Other");
  });
});
