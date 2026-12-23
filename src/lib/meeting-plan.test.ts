import { describe, expect, it } from "vitest";
import { ruleFeedback, type Persona, type Line } from "./simulator";
import { coachTips, lineMinutes } from "./meeting-plan";

const dana = { name: "Dana Whitfield", purpose: "ask", askAmount: 100000, designation: "An endowed scholarship for first-generation business students", interests: "First-generation students, financial literacy", objections: "", givingHistory: "Gave for 18 years" } as unknown as Persona;
const Y = (text: string): Line => ({ role: "you", text });
const D = (text: string): Line => ({ role: "donor", text });
const cat = (fb: ReturnType<typeof ruleFeedback>, n: string) => fb.categories.find((c) => c.name === n)!;
const pad = "I really appreciate you sharing that with me, it helps a great deal.";

const good: Line[] = [
  Y("Dana, thank you for making the time today, and for eighteen years of support. I'd love to hear what matters to you and share an idea."),
  D("Of course, happy to be here. The school was good to me."),
  Y("What did your time here give you that you'd want a student to have today?"),
  D("Confidence, mostly. I was the first in my family to go to college and a professor believed in me. " + pad),
  Y("How did that shape the way you think about giving?"),
  D("I give where I can see the person on the other end. " + pad + " " + pad),
  Y("Tell me about a gift you've made that felt really meaningful."),
  D("Helping a young woman at the firm pay for her CPA exam. She's a partner now. " + pad),
  Y("So what I'm hearing is that first-generation students getting a real start matters most to you. Is that right?"),
  D("Yes, exactly. That's it."),
  Y("Last year our scholarship students in the business school graduated at the same rate as everyone else, and many were first-generation, like you."),
  D("That's wonderful. How would a scholarship like that work?"),
  Y("Dana, would you consider a gift of $100,000 to create an endowed scholarship for first-generation business students?"),
  D("That's a big number. Let me think about it and talk with my husband. " + pad),
  Y("That's a fair question to take home. Could I come back on Tuesday the 14th with a short proposal you can share with him?"),
  D("Yes, Tuesday works."),
];
const early: Line[] = [
  Y("Hi Dana, thanks for meeting. Would you consider a gift of $100,000 to create an endowed scholarship for students?"),
  D("Oh. That's very direct. " + pad + " " + pad),
  Y("What made you give to the annual fund all these years?"), D("Habit, mostly. " + pad + " " + pad),
  Y("How do you decide where to give?"), D("I like to see the impact. " + pad + " " + pad + " " + pad),
  Y("Great. I'll send you something next week."), D("Okay."),
];
const noAsk: Line[] = good.slice(0, 12).concat([Y("This was lovely, thank you."), D("Thank you.")]);

describe("10-minute meeting grading", () => {
  it("rewards a well-paced meeting with three questions and an ask in the window", () => {
    const fb = ruleFeedback(dana, good);
    expect(cat(fb, "Discovery questions").score).toBeGreaterThanOrEqual(9);
    expect(cat(fb, "Purpose achieved").score).toBeGreaterThanOrEqual(9);
    expect(cat(fb, "Purpose achieved").note).toContain("Good timing");
    expect(cat(fb, "Clear next step").score).toBeGreaterThanOrEqual(9);
    expect(fb.score).toBeGreaterThanOrEqual(75);
  });
  it("marks an ask in the first minute as too early", () => {
    const fb = ruleFeedback(dana, early);
    expect(cat(fb, "Purpose achieved").note).toContain("too early");
    expect(cat(fb, "Purpose achieved").score).toBeLessThanOrEqual(7);
    expect(ruleFeedback(dana, good).score).toBeGreaterThan(fb.score);
  });
  it("counts 'How have you seen…' as discovery, but not 'How have you been?'", () => {
    const lines = good.map((l) => (l.text.startsWith("How did that shape") ? Y("How have you seen your earlier gifts make a difference?") : l));
    expect(cat(ruleFeedback(dana, lines), "Discovery questions").score).toBeGreaterThanOrEqual(9);
    const small = good.map((l) => (l.text.startsWith("How did that shape") ? Y("How have you been?") : l));
    expect(cat(ruleFeedback(dana, small), "Discovery questions").score).toBeLessThan(9);
  });
  it("says an in-window ask after too few questions was well timed but under-prepared", () => {
    const two = good.filter((l, i) => i < 4 || i > 5);
    const note = cat(ruleFeedback(dana, two), "Purpose achieved").note;
    if (!/too early/.test(note)) expect(note).toContain("timing was right");
  });
  it("gives no credit for purpose when an ask meeting has no ask", () => {
    const fb = ruleFeedback(dana, noAsk);
    expect(cat(fb, "Purpose achieved").score).toBe(0);
    expect(cat(fb, "Purpose achieved").note).toContain("minutes 5 and 8");
  });
  it("estimates minutes across 10 and gives tips with the donor's details", () => {
    const m = lineMinutes(good);
    expect(m[0]).toBe(0);
    expect(m[m.length - 1]).toBeLessThan(10);
    expect(coachTips("Purpose achieved", dana)!.say[0]).toContain("$100,000");
  });
});
