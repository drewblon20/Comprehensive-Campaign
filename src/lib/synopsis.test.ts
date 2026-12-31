import { describe, expect, it } from "vitest";
import { headline, plainSynopsis, synopsisKey, topicsOf } from "./synopsis";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const r = (date: string, kind: string, summary: string, author = "", nextStep = "") => ({ date: d(date), kind, summary, nextStep, author });

describe("report headlines", () => {
  it("keeps a CRM subject line and says there is more", () => {
    expect(headline("Visit: coffee downtown\n\nTalked about engineering scholarships.")).toEqual({ head: "Visit: coffee downtown", more: true });
  });
  it("uses the first sentence of a long note", () => {
    const h = headline("Talked about engineering scholarships and how the fund has grown since the match. Asked how endowed funds are invested and what the payout rate is. Wants a report.");
    expect(h.head).toBe("Talked about engineering scholarships and how the fund has grown since the match.");
    expect(h.more).toBe(true);
  });
  it("shows a short note whole, with nothing more to open", () => {
    expect(headline("Thank-you call.")).toEqual({ head: "Thank-you call.", more: false });
  });
  it("cuts a single very long sentence at a word", () => {
    const h = headline("word ".repeat(60));
    expect(h.head.length).toBeLessThanOrEqual(110);
    expect(h.head.endsWith("…")).toBe(true);
  });
});

describe("relationship synopsis", () => {
  const reports = [
    r("2002-03-15", "VISIT", "Coffee downtown. Talked about veterans services.", "Dana Ortiz"),
    r("2010-05-01", "CALL", "Thank-you call for the scholarship gift.", "Dana Ortiz"),
    r("2019-09-10", "VISIT", "Campus tour. Interested in engineering scholarships.", "Sam Lee"),
    r("2026-01-20", "EMAIL", "Sent the scholarship impact report.", "", "Invite to the spring reception"),
  ];
  const f = { name: "Avery Whitfield", lifetimeGiving: 1450, largestGift: 95, giftYears: 10, lastGiftDate: d("2026-01-05"), followUpNote: "" };

  it("covers every year and every officer", () => {
    const s = plainSynopsis(f, reports, d("2026-12-30"));
    expect(s).toContain("4 recorded contacts from 2002 to 2026: 2 visits, 1 call and 1 email.");
    expect(s).toContain("2 officers over the years: Dana Ortiz from March 2002, then Sam Lee from September 2019.");
    expect(s).toContain("1 contact came from the CRM without an officer named.");
    expect(s).toContain("Has given $1,450 in all across 10 years, largest gift $95, most recently in January 2026.");
    expect(s).toContain("Conversations keep coming back to scholarships");
    expect(s).toContain("Latest conversations: Jan 20, 2026 (email): Sent the scholarship impact report; Sep 10, 2019, Sam Lee (visit): Campus tour.");
    expect(s).toContain("First recorded contact: Mar 15, 2002 with Dana Ortiz, visit: Coffee downtown.");
    expect(s).toContain("The longest quiet stretch was 9 years, May 2010 to September 2019.");
    expect(s).toContain("Last face-to-face visit: Sep 10, 2019.");
    expect(s).toContain("What comes up: scholarships (3 reports)");
    expect(s).toContain('From the reports: "Interested in engineering scholarships." (September 2019).');
    expect(s.split("\n\n").length).toBe(5);
    expect(s).toContain("No contact in 11 months.");
    expect(s).toContain("Open next step: Invite to the spring reception.");
  });
  it("is honest about an empty record", () => {
    expect(plainSynopsis({ ...f, lifetimeGiving: 0 }, [], d("2026-12-30"))).toBe("No contacts with Avery are recorded yet. No gifts recorded.");
  });
  it("counts each theme once per report, most frequent first", () => {
    expect(topicsOf([{ summary: "scholarship scholarship", nextStep: "" }, { summary: "Football game, scholarship", nextStep: "" }])).toEqual(["scholarships", "athletics"]);
  });
  it("changes its key when the record changes", () => {
    const a = synopsisKey(reports, 1450);
    expect(synopsisKey(reports, 1450)).toBe(a);
    expect(synopsisKey([...reports, r("2026-12-30", "CALL", "New call")], 1450)).not.toBe(a);
    expect(synopsisKey(reports, 1500)).not.toBe(a);
  });
});
