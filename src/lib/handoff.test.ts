import { describe, expect, it } from "vitest";
import { historyText, officerSpans, plainBrief, portfolioText, spanLabel, type DonorFacts, type HistoryReport } from "./handoff";
import { strategistGreeting, strategistPrompt, type StrategistSetup } from "./strategist";
import type { OrgKnowledge } from "./officer";

const d = (s: string) => new Date(s + "T00:00:00Z");
const facts: DonorFacts = { name: "Margaret Ellis", stage: "Cultivation", ask: 250000, owner: "Sam Rivera", lastContact: d("2025-11-02"), lifetimeGiving: 48000, largestGift: 10000, interests: "engineering scholarships", notes: "", followUpNote: "" };
const reports: HistoryReport[] = [
  { date: d("2023-03-10"), kind: "VISIT", summary: "First visit. Loves engineering; her late husband was an alumnus.", nextStep: "Invite to the engineering open house", author: "Jordan Lee" },
  { date: d("2023-09-01"), kind: "CALL", summary: "Came to the open house.", nextStep: "", author: "Jordan Lee" },
  { date: d("2025-02-14"), kind: "VISIT", summary: "Discussed a $250,000 scholarship endowment; wants to see a draft gift agreement.", nextStep: "Send draft agreement by March", author: "Alex Kim" },
  { date: d("2025-12-01"), kind: "HANDOFF", summary: "Relationship handed from Alex Kim to Sam Rivera.", nextStep: "", author: "Pat Admin" },
];

describe("handoff", () => {
  it("lists every officer who worked with the donor, oldest first, not counting handoff notes", () => {
    const s = officerSpans(reports);
    expect(s.map((x) => x.name)).toEqual(["Jordan Lee", "Alex Kim"]);
    expect(spanLabel(s[0])).toBe("Jordan Lee (2023, 2 entries)");
  });
  it("gives the strategist the whole history across officers", () => {
    const t = historyText(facts, reports);
    expect(t).toMatch(/Jordan Lee \(2023, 2 entries\); Alex Kim \(2025, 1 entry\)/);
    expect(t.indexOf("2023-03-10")).toBeLessThan(t.indexOf("2025-02-14"));
    expect(t).toMatch(/Next step: Send draft agreement by March/);
  });
  it("keeps the newest history when it is long", () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ date: new Date(Date.UTC(2020, 0, 1 + i)), kind: "NOTE", summary: "x".repeat(100) + i, nextStep: "", author: "A" }));
    const t = historyText(facts, many, 2000);
    expect(t).toMatch(/older entries left out/);
    expect(t).toMatch(/x299/);
  });
  it("writes a plain brief without AI that names the open next steps", () => {
    const b = plainBrief(facts, reports);
    expect(b.story).toMatch(/Jordan Lee.*then Alex Kim/);
    expect(b.promises[0]).toMatch(/Send draft agreement by March \(Alex Kim/);
    expect(b.nextStep).toBe("Send draft agreement by March");
  });
  it("summarizes a portfolio for the onboarding session", () => {
    const t = portfolioText([{ facts, reports, brief: null }]);
    expect(t).toMatch(/Margaret Ellis: Cultivation, ask \$250,000/);
    expect(t).toMatch(/Earlier officers: Jordan Lee/);
  });
});

describe("strategist with donors", () => {
  const k: OrgKnowledge = { orgName: "Texas Tech University", tagline: "", caseStatement: "", campaign: null as never, priorities: [], stories: [], talkingPoints: "" };
  const base: StrategistSetup = { strategist: { name: "Thomas Bennett", gender: "man" }, role: "Major Gifts", focus: "donor", situation: "", person: { name: "Sam Rivera", title: "" } };
  it("reads one donor's record when a donor is chosen", () => {
    const o = { ...base, prospectId: "p1", prospectName: "Margaret Ellis" };
    const t = strategistPrompt(o, k, "", [], { donor: historyText(facts, reports) });
    expect(t).toMatch(/This session is about one donor, Margaret Ellis/);
    expect(t).toMatch(/Alex Kim/);
    expect(strategistGreeting(o, "Texas Tech")).toMatch(/I've read the file on Margaret Ellis/);
  });
  it("runs an onboarding briefing over the portfolio", () => {
    const o = { ...base, focus: "onboard" };
    const t = strategistPrompt(o, k, "", [], { portfolio: portfolioText([{ facts, reports, brief: null }]) });
    expect(t).toMatch(/onboarding briefing/);
    expect(t).toMatch(/Margaret Ellis/);
    expect(strategistGreeting(o, "Texas Tech")).toMatch(/gone through the files on your donors/);
  });
});
