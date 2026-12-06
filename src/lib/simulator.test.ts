import { describe, expect, it } from "vitest";
import { capacityCeiling, meetingOver, parseAmount, practiceReply, PRESETS, type Line } from "./simulator";

const dana = PRESETS[0].p;
const talk = (msgs: string[]) => {
  const lines: Line[] = [];
  for (const m of msgs) {
    const r = practiceReply(dana, lines, m);
    lines.push({ role: "you", text: m }, { role: "donor", text: r });
  }
  return lines;
};

describe("practice donor", () => {
  it("reads amounts", () => {
    expect(parseAmount("good give me 10MM")).toBe(10_000_000);
    expect(parseAmount("$25,000 over five years")).toBe(25_000);
    expect(parseAmount("100k")).toBe(100_000);
    expect(parseAmount("in 2019")).toBeNull();
    expect(capacityCeiling(dana)).toBe(250_000);
  });
  it("pushes back on the messages from the screenshot and leaves when sworn at", () => {
    const l = talk(["hi", "good give me 10MM", "can you give me a large donation now", "what", "fuck you"]);
    const d = l.filter((x) => x.role === "donor").map((x) => x.text);
    for (const t of d) expect(t.trim().length).toBeGreaterThan(10);
    expect(d[1]).toMatch(/10 million|not a conversation|wrong idea|not realistic/i);
    expect(d[2]).toMatch(/give you|check|that's not how|barely/i);
    expect(d[3]).toMatch(/^I said:/);
    expect(meetingOver(l)).toBe(true);
    expect(new Set(d).size).toBe(d.length);
    if (process.env.SHOW) console.log(l.map((x) => x.role + ": " + x.text).join("\n"));
  });
  it("opens up to good questions and answers a well-timed ask", () => {
    const l = talk([
      "Thank you so much for meeting with me, and for 18 years of support.",
      "What first connected you to the business school?",
      "It sounds like that time shaped you. What do you care most about now?",
      "Would you consider a gift of $100,000 to endow a scholarship for first-generation business students?",
    ]);
    const d = l.filter((x) => x.role === "donor").map((x) => x.text);
    expect(d[1]).toMatch(/class of 1993/i);
    expect(d[3]).toMatch(/think about it|inclined to say yes|more than I've ever/i);
    expect(meetingOver(l)).toBe(false);
    if (process.env.SHOW) console.log(l.map((x) => x.role + ": " + x.text).join("\n"));
  });
});
