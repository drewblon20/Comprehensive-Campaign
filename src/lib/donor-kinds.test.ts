import { describe, expect, it } from "vitest";
import { donorLabel, donorSystemPrompt, kindCategory, practiceReply, practiceTurn, PRESETS, ruleFeedback, speakerName, splitCouple, teamReview, type Line, type Persona } from "./simulator";

const preset = (k: string) => PRESETS.find((x) => x.key === k)!.p;
const couple: Persona = { kind: "couple", partner: { name: "Linda Haynes", gender: "woman", age: 67, occupation: "Retired school principal", interests: "Teachers, literacy, rural schools near where she grew up", view: "I'm not an alumna, and the medical school only ever talks to Robert. I want any gift to reflect both of us" }, name: "Robert Haynes", gender: "man", age: 69, location: "Naples, FL", occupation: "Retired orthopedic surgeon", connection: "Alumnus, medical school; Linda is not an alumna", givingHistory: "$5,000 a year to the medical school, unrestricted", largestGift: 10000, capacity: "$1M–$2M", interactions: "Wealth screening flagged him; responded to a call from the dean's office", interests: "Sports medicine, rural health, golf, his grandchildren", family: "Married 42 years to Linda; three children, six grandchildren", objections: "Won't decide anything without Linda; dislikes being rushed", purpose: "discovery", askAmount: 0, designation: "", personality: "reserved", difficulty: "realistic" };
const fdn = preset("foundation");
const corp = preset("corporate");

describe("donor types", () => {
  it("labels couples and funders", () => {
    expect(donorLabel(couple)).toBe("Robert and Linda Haynes");
    expect(donorLabel(fdn)).toBe("Teresa Alvarez (The Alder Family Foundation)");
    expect(donorLabel(PRESETS[0].p)).toBe("Dana Whitfield");
  });

  it("gives each type its own instructions", () => {
    expect(donorSystemPrompt(couple)).toMatch(/you play BOTH spouses/);
    expect(donorSystemPrompt(couple)).toMatch(/Linda Haynes/);
    expect(donorSystemPrompt(corp)).toMatch(/You speak for a company/);
    expect(donorSystemPrompt(corp)).toMatch(/Harbor & Pine Bank/);
    expect(donorSystemPrompt(fdn)).toMatch(/letter of inquiry/i);
    expect(donorSystemPrompt(PRESETS[0].p)).not.toMatch(/spouse|You speak for/);
  });

  it("splits a couple's reply by speaker", () => {
    const l = splitCouple(couple, "Robert: We like the idea. Linda: I'd want to hear more first.");
    expect(l).toEqual([
      { role: "donor", text: "We like the idea.", by: "Robert Haynes" },
      { role: "donor", text: "I'd want to hear more first.", by: "Linda Haynes" },
    ]);
    expect(splitCouple(couple, "Sounds good.")).toEqual([{ role: "donor", text: "Sounds good.", by: "Robert Haynes" }]);
  });

  it("lets the second spouse speak when asked, and speak up when ignored", () => {
    const toLinda = practiceTurn(couple, [], "Linda, what do you care about most?");
    expect(toLinda).toHaveLength(1);
    expect(toLinda[0].by).toBe("Linda Haynes");
    expect(toLinda[0].text).toMatch(/teachers/i);
    let h: Line[] = [];
    for (const said of ["Thank you for having me.", "How did you first get involved with the medical school?", "What do you enjoy most about retirement?", "What has your giving meant to you?"]) {
      h = [...h, { role: "you", text: said }, ...practiceTurn(couple, h, said)];
    }
    expect(h.some((l) => l.by === "Linda Haynes" && /Nobody has asked me/.test(l.text))).toBe(true);
  });

  it("has a funder steer an ask to its process instead of committing", () => {
    const h: Line[] = [
      { role: "you", text: "What are the foundation's priorities this year?" }, { role: "donor", text: "x" },
      { role: "you", text: "How do you measure success for your grantees?" }, { role: "donor", text: "y" },
      { role: "you", text: "It sounds like sustainability matters a lot to your board." }, { role: "donor", text: "z" },
    ];
    const r = practiceReply(fdn, h, "Would you consider a grant of $300,000 over three years?");
    expect(r).toMatch(/can't commit today|can't promise/i);
    expect(r).toMatch(/board approves|letter of inquiry/i);
    expect(practiceReply(fdn, h, "What is your process for deciding on grants, and when does the board meet?")).toMatch(/board approves grants in March/);
  });

  it("scores the extra area for couples and funders", () => {
    const c = kindCategory(couple, [{ role: "you", text: "Linda, what matters most to you?" }, { role: "you", text: "What would the two of you want this to say about your family?" }]);
    expect(c?.name).toBe("Engaging both partners");
    expect(c!.score).toBeGreaterThanOrEqual(4);
    const f = kindCategory(fdn, [{ role: "you", text: "What are your priorities?" }, { role: "you", text: "What does your proposal process look like?" }]);
    expect(f).toMatchObject({ name: "Their priorities and process", score: 5 });
    expect(kindCategory(PRESETS[0].p, [])).toBeNull();
  });

  it("reviews two professionals as a team", () => {
    const lines: Line[] = [
      { role: "you", by: "Sam Ortiz", text: "Thank you both for having us. What first drew you to the school?" },
      { role: "donor", text: "a" },
      { role: "you", by: "Ana Diaz", text: "It sounds like the lab meant a lot. As Sam mentioned, it's being rebuilt." },
      { role: "donor", text: "b" },
      { role: "you", by: "Sam Ortiz", text: "Would you consider a gift of $50,000 to name a station?" },
    ];
    const t = teamReview(lines)!;
    expect(t.people.map((x) => x.name)).toEqual(["Sam Ortiz", "Ana Diaz"]);
    expect(t.asker).toBe("Sam Ortiz");
    expect(t.handoffs).toBe(2);
    expect(t.notes.join(" ")).toMatch(/Sam made the ask/);
    expect(teamReview(lines.map((l) => ({ ...l, by: "Sam Ortiz" })))).toBeNull();
    const fb = ruleFeedback(PRESETS[0].p, lines);
    expect(fb.team?.people).toHaveLength(2);
    expect(fb.categories.some((c) => c.name === "Teamwork")).toBe(true);
  });

  it("names speakers", () => {
    expect(speakerName({ role: "you", by: "Sam Ortiz" }, "Dana", "Sam Ortiz")).toBe("You");
    expect(speakerName({ role: "you", by: "Ana Diaz" }, "Dana", "Sam Ortiz")).toBe("Ana");
    expect(speakerName({ role: "donor", by: "Linda Haynes" }, "Robert Haynes", "Sam")).toBe("Linda");
    expect(speakerName({ role: "donor" }, "Robert Haynes", "Sam")).toBe("Robert");
  });
});

describe("spouse's view in their own words", () => {
  it("turns a third-person note into first person", async () => {
    const { firstPerson } = await import("./simulator");
    expect(firstPerson("wants any gift to be something they both feel part of")).toBe("I want any gift to be something we both feel part of.");
    expect(firstPerson("Not an alumna; feels left out of their visits")).toBe("I'm not an alumna. I feel left out of our visits.");
    expect(firstPerson("I'm worried about retirement.")).toBe("I'm worried about retirement.");
  });
});
