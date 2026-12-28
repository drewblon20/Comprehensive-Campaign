import { describe, expect, it } from "vitest";
import { pastText, planFrom, sessionsLeft, strategistGreeting, strategistPrompt, type StrategistSetup } from "./strategist";
import type { OrgKnowledge } from "./officer";

const k: OrgKnowledge = {
  orgName: "Texas Tech University", tagline: "", caseStatement: "Students first.",
  campaign: { name: "Unmatched", goal: 2e9, raised: 1.5e9, endDate: "December 2027" },
  priorities: [{ name: "Scholarships", goal: 5e8, raised: 3e8 }], stories: [], talkingPoints: "Endowed scholarships start at $50,000.",
};
const setup: StrategistSetup = { strategist: { name: "Dr. Elaine Porter", gender: "woman" }, role: "Annual Giving", focus: "program", situation: "Our day of giving dropped 12%.", person: { name: "Jordan Lee", title: "Director of Annual Giving" } };

describe("strategist", () => {
  const past = [
    { date: "December 2", focus: "Grow or fix a program", summary: "Rebuild the day of giving around class ambassadors.", steps: ["First, recruit ten class ambassadors by January 15.", "Second, secure a $25,000 match.", "Third, send the save-the-date."] },
    { date: "November 4", focus: "My career and growth", summary: "Earlier talk.", steps: [] },
  ];
  it("picks up from earlier sessions when there are some", () => {
    const t = strategistPrompt(setup, k, "", past);
    expect(t).toMatch(/You have met before/);
    expect(t).toMatch(/Most recent session \(December 2, Grow or fix a program\)/);
    expect(t).toMatch(/1\. recruit ten class ambassadors/);
    expect(t).toMatch(/never read them out/);
    expect(pastText(past).indexOf("November 4")).toBeLessThan(pastText(past).indexOf("December 2"));
    expect(strategistGreeting(setup, "Texas Tech", past[0])).toBe("Hi Jordan, good to see you again. Last time we planned for you to recruit ten class ambassadors by January 15. How did that go?");
  });
  it("starts fresh with no earlier sessions", () => {
    const t = strategistPrompt(setup, k, "");
    expect(t).not.toMatch(/met before|earlier sessions/);
    expect(strategistGreeting(setup, "Texas Tech")).toMatch(/Thanks for sending a note/);
  });
  it("brings the institution's knowledge, the office's notes and general industry knowledge", () => {
    const t = strategistPrompt(setup, k, "Giving societies: President's Circle at $1,000 a year.");
    expect(t).toMatch(/Unmatched/);
    expect(t).toMatch(/\$50,000/);
    expect(t).toMatch(/President's Circle/);
    expect(t).toMatch(/donor cycle/i);
    expect(t).toMatch(/day of giving dropped 12%/);
    expect(t).toMatch(/Here's your plan:/);
  });
  it("greets by first name and mentions the note sent ahead", () => {
    expect(strategistGreeting(setup, k.orgName)).toMatch(/^Hi Jordan, I'm Elaine\..*note/);
  });
  it("reads the spoken plan into steps", () => {
    const p = planFrom([
      { role: "you", text: "Can I get my plan?" },
      { role: "donor", text: "Here's your plan: First, call your top twenty lapsed donors by Friday. Second, recruit ten ambassadors for the challenge by the end of the month. Third, add a matching gift to the last six hours. You could say, \"Your gift will be matched today.\"" },
    ]);
    expect(p?.steps.length).toBe(3);
    expect(p?.steps[0]).toMatch(/lapsed donors/);
    expect(p?.line).toMatch(/matched/);
  });
  it("has no plan when the strategist never gave one", () => {
    expect(planFrom([{ role: "donor", text: "Tell me more about that." }])).toBeNull();
  });
  it("counts sessions left by plan", () => {
    expect(sessionsLeft("essentials", 0)).toBe(1);
    expect(sessionsLeft("professional", 1)).toBe(1);
    expect(sessionsLeft("enterprise", 5)).toBe(0);
  });
  it("points people to their supervisor and leadership", () => {
    const p = strategistPrompt(setup, k, "");
    expect(p).toContain("You support their people; you never replace them.");
    expect(p).toContain("who to loop in first");
  });
});

describe("documents shared ahead", () => {
  it("tells the strategist what it has read, and nothing when there are none", async () => {
    const { docsNote } = await import("./strategist");
    expect(docsNote([])).toBe("");
    const n = docsNote(["Engineering wing proposal.pdf"]);
    expect(n).toContain('"Engineering wing proposal.pdf"');
    expect(n).toMatch(/shared a document with you, which you have read/);
    expect(n).toMatch(/confidential/);
    expect(docsNote(["a.pdf", "b.docx"])).toMatch(/2 documents/);
  });
});
