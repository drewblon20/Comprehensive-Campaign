import { describe, expect, it } from "vitest";
import { newCall, scoreCall, type Said } from "./coldcall";
import { dedupeLines } from "./tavus";

const seq = (n: number) => () => ((n = (n * 9301 + 49297) % 233280) / 233280);
const { persona, call } = newCall({ answerer: "donor", situation: "thank", mood: "warm", difficulty: "realistic" }, "Riverside University", seq(7));
const first = persona.name.split(" ")[0];
const Y = (text: string): Said => ({ role: "you", text });
const D = (text: string): Said => ({ role: "donor", text });

const good: Said[] = [
  D(`Hello, this is ${first}.`),
  Y(`Hi ${first}, this is Isabel Reyes from Riverside University. Is now a good time for a quick minute?`),
  D("Sure, I have a minute."),
  Y("Thank you. The reason I'm calling is to thank you for your scholarship gift last spring. Your student, Maya, just finished her first semester on the dean's list."),
  D("Oh, that's wonderful to hear."),
  Y("What made you decide to support scholarships in the first place?"),
  D("I was a first-generation student myself. Someone helped me."),
  Y("That means a lot. How did that help shape where you are today?"),
  D("It changed everything, honestly."),
  Y("I'd love to hear more of that story in person, and share what's next for the program. Would you be open to a coffee next Tuesday or Wednesday?"),
  D("I'm pretty busy, maybe just send me something."),
  Y("I understand, and I'll send a short note. It would only be twenty minutes, near your office. Would Wednesday at 10 work?"),
  D("Okay, Wednesday at 10 works."),
  Y(`Great, so Wednesday at 10 near your office. I'll send a calendar note today. Thank you, ${first}.`),
];
const weak: Said[] = [
  D(`Hello, this is ${first}.`),
  Y("Hi, um, so, I'm just calling about, um, the university and, like, giving and stuff. We have a lot of needs right now and the campaign is really big."),
  D("I see."),
  Y("So yeah, we'd love it if you could give again this year, we have so many great programs and things going on."),
  D("I'm not really interested right now."),
  Y("Okay, no problem, bye."),
];

describe("practice call scoring check", () => {
  it("separates a strong call from a weak one", () => {
    const g = scoreCall(good, persona, call, 150);
    const w = scoreCall(weak, persona, call, 60);


    const dup = good.flatMap((l) => [l, l, l]);
    const gd = scoreCall(dup, persona, call, 150);
    const gc = scoreCall(dedupeLines(dup), persona, call, 150);

    expect(g.score).toBeGreaterThan(70);
    expect(w.score).toBeLessThan(20);
    expect(w.categories.find((c) => c.name === "Handling brush-offs")?.score).toBe(0);
    expect(gc.score).toBe(g.score);
  });
});

import { ruleFeedback, type Persona as P } from "./simulator";
describe("meeting debrief quotes", () => {
  it("skips a speech-recognition fragment and small talk", () => {
    const persona = { name: "Dana Whitfield", purpose: "ask", interests: "scholarships", objections: "" } as unknown as P;
    const fb = ruleFeedback(persona, [
      { role: "you", text: "Speak." },
      { role: "you", text: "Hi Dana, thank you so much for making time today." },
      { role: "donor", text: "Of course." },
      { role: "you", text: "They're good. How are you?" },
      { role: "donor", text: "Good, thanks." },
    ] as never);
    const rapport = fb.categories.find((c) => c.name === "Rapport and opening")!;
    expect(rapport.note).toContain("Hi Dana");
    expect(fb.categories.find((c) => c.name === "Discovery questions")!.note).not.toContain("How are you");
  });
});
