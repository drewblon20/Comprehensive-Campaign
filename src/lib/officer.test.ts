import { describe, expect, it } from "vitest";
import { knowledgeGaps, knowledgeText, officerGreeting, officerName, officerPrompt, officerReview, openQuestionIn, type OrgKnowledge } from "./officer";
import { PRESETS, type Line } from "./simulator";

const k: OrgKnowledge = {
  orgName: "Lakeshore State University",
  tagline: "Opening doors for the next generation",
  caseStatement: "Half of our students are the first in their families to attend college. ".repeat(4),
  campaign: { name: "Forward Together", goal: 50_000_000, raised: 31_000_000, endDate: "June 2028" },
  priorities: [{ name: "First-Generation Scholarships", goal: 20_000_000, raised: 12_500_000 }, { name: "Nursing Simulation Center", goal: 8_000_000, raised: 3_000_000 }],
  stories: [{ title: "Maria's first semester", body: "A scholarship let Maria quit her second job.", quote: "I could finally study.", who: "Maria, Class of 2027" }],
  talkingPoints: "Endowed scholarships start at $50,000 and can be pledged over five years.",
};
const dana = PRESETS[0].p;

describe("switch seats: the AI officer", () => {
  it("lists what the officer is missing", () => {
    expect(knowledgeGaps(k)).toEqual([]);
    expect(knowledgeGaps({ ...k, caseStatement: "", stories: [], talkingPoints: "" })).toEqual(["a case for support (why this campaign, why now)", "talking points (gift levels, naming minimums, ways to give)"]);
  });

  it("gives the officer the organization's facts and nothing private about the donor", () => {
    const t = officerPrompt({ ...dana, designation: "First-Generation Scholarships" }, k, "Claire Bennett");
    expect(t).toMatch(/You are Claire Bennett, a senior development officer at Lakeshore State University/);
    expect(t).toMatch(/Forward Together\. Goal \$50 million; \$31 million raised so far \(62%\)/);
    expect(t).toMatch(/First-Generation Scholarships: goal \$20 million, \$12.5 million raised/);
    expect(t).toMatch(/Maria's first semester/);
    expect(t).toMatch(/Endowed scholarships start at \$50,000/);
    expect(t).toMatch(/Use ONLY these facts/);
    expect(t).toMatch(/Dana, would you consider a gift of \$100,000/);
    // The donor's private finances and concerns are for the officer to discover.
    expect(t).not.toContain(dana.capacity);
    expect(t).not.toContain(dana.objections);
    expect(knowledgeText({ ...k, campaign: null, priorities: [] })).not.toMatch(/Campaign:/);
  });

  it("doesn't ask for money when the goal is discovery", () => {
    const t = officerPrompt({ ...dana, purpose: "discovery" }, k, "Michael Grant");
    expect(t).toMatch(/Do not ask for money/);
    expect(t).toMatch(/No ask for money in this meeting/);
  });

  it("names and greets", () => {
    expect(officerName("woman", () => 0).gender).toBe("woman");
    expect(officerName("", () => 0.9).gender).toBe("man");
    expect(officerGreeting(dana, "Claire Bennett", k.orgName)).toBe("Hi Dana, I'm Claire from Lakeshore State University. Thank you so much for making time to see me today.");
  });

  it("labels what each officer line did", () => {
    const lines: Line[] = [
      { role: "donor", text: "Hi Dana, thank you so much for making time today." },
      { role: "you", text: "Happy to. I've always loved the business school." },
      { role: "donor", text: "What first drew you to the business school?" },
      { role: "you", text: "Honestly I'm worried the endowment is already huge." },
      { role: "donor", text: "That's a fair question. It sounds like you want to know your gift matters. First-Generation Scholarships are only 62% funded." },
      { role: "you", text: "That helps." },
      { role: "donor", text: "Dana, would you consider a gift of $100,000 to endow a first-generation scholarship?" },
      { role: "you", text: "Let me think about it." },
      { role: "donor", text: "Of course. Could I call you next Tuesday, and I'll send a one-page summary?" },
    ];
    const r = officerReview(dana, k, lines);
    const tags = (i: number) => r.lines.find((x) => x.i === i)!.tags.map((t) => t.tag);
    expect(tags(0)).toContain("Opened with thanks");
    expect(tags(2)).toContain("Open question");
    expect(tags(4)).toEqual(expect.arrayContaining(["Acknowledged the concern first", "Reflected back", "Connected to impact"]));
    expect(tags(6)).toEqual(expect.arrayContaining(["Specific ask", "Asked, then stopped", "Used your name"]));
    expect(tags(8)).toContain("Secured a next step");
    expect(r.questionsBeforeAsk).toBe(1);
    expect(r.moments[0]).toMatch(/first open question/);
  });
});

describe("open question quote", () => {
  it("quotes the question, not the start of the line", () => {
    expect(openQuestionIn("Ha, that's a first question! It might be the video, right? But I'm real, I promise. What first drew you to the foundation?")).toBe("What first drew you to the foundation?");
    expect(openQuestionIn("Thanks for coming. Tell me about your family.")).toBe("Tell me about your family.");
  });
});

describe("officer knowledge from the organization's own courses", () => {
  const bare: OrgKnowledge = { orgName: "Texas Tech University", tagline: "", caseStatement: "", campaign: null, priorities: [], stories: [], talkingPoints: "" };
  const withCourses: OrgKnowledge = {
    ...bare,
    background: [{ course: "ON&ON in plain words", points: Array.from({ length: 10 }, (_, i) => `Point ${i + 1}`) }],
  };
  it("writes the course takeaways into what the officer knows", () => {
    const t = knowledgeText(withCourses);
    expect(t).toContain("What your institution teaches its own staff");
    expect(t).toContain("ON&ON in plain words:\n- Point 1");
  });
  it("doesn't ask for a campaign or priorities when the courses cover them", () => {
    expect(knowledgeGaps(bare)).toContain("a campaign with a goal");
    expect(knowledgeGaps(withCourses)).not.toContain("a campaign with a goal");
    expect(knowledgeGaps(withCourses)).not.toContain("campaign priorities");
  });
});
