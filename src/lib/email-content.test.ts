import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { donorCard, donorEventAfterCard, donorEventSoonCard, liveSessionCard, whenET } from "./email-content";
import { todoFor } from "./followup";

const today = new Date("2026-12-14T00:00:00Z");
const base = "https://x.test";
const p = { id: "p1", name: "Ada Park", stage: "CULTIVATING" as const, ask: 50000, lastContact: new Date("2026-11-04T00:00:00Z"), followUpOn: today, followUpNote: "Call about the lab tour" };

describe("donorCard", () => {
  it("gives what, why, stage, last contact, note, interests and invitations", () => {
    const c = donorCard(todoFor(p, today), {
      lastReport: { date: new Date("2026-11-04T00:00:00Z"), summary: "Met for coffee. ".repeat(30) },
      interests: "engineering scholarships",
      upcoming: [{ title: "Lab open house", date: new Date("2026-12-20T00:00:00Z") }, { title: "Old dinner", date: new Date("2026-12-01T00:00:00Z") }],
    }, today, base);
    const rows = Object.fromEntries(c.rows);
    expect(c.title).toBe("Ada Park · Due today");
    expect(rows["What to do"]).toBe("Call about the lab tour");
    expect(rows["Why now"]).toMatch(/touch/);
    expect(rows["Where they stand"]).toBe("Cultivating, $50,000 ask");
    expect(rows["Last contact"]).toBe("Nov 4 (40 days ago)");
    expect(rows["Last note (Nov 4)"].length).toBeLessThanOrEqual(240);
    expect(rows["Last note (Nov 4)"].endsWith("…")).toBe(true);
    expect(rows["Cares about"]).toBe("engineering scholarships");
    expect(rows["Invited to"]).toBe("Lab open house (Dec 20)");
    expect(c.link?.url).toBe("https://x.test/pipeline/p1");
  });
  it("says when nothing is logged and leaves out empty facts", () => {
    const c = donorCard(todoFor({ ...p, lastContact: null }, today), {}, today, base);
    expect(Object.fromEntries(c.rows)["Last contact"]).toBe("None logged yet");
    expect(c.rows.map((r) => r[0])).not.toContain("Cares about");
  });
});

describe("donor event cards", () => {
  const e = { id: "o1", title: "Spring Gala", date: new Date("2026-12-16T00:00:00Z"), location: "Main Hall", guests: [{ id: "p1", name: "Ada Park" }, { id: "p2", name: "Ben Ruiz" }] };
  it("before: names the guests and links to the donors list", () => {
    const c = donorEventSoonCard(e, base);
    expect(c.title).toBe("Spring Gala · Wednesday, Dec 16");
    expect(Object.fromEntries(c.rows)["Your invited donors"]).toBe("Ada Park, Ben Ruiz");
    expect(c.link?.url).toBe("https://x.test/pipeline");
  });
  it("after: one guest links straight to their record", () => {
    const c = donorEventAfterCard({ ...e, guests: [e.guests[0]] }, base);
    expect(Object.fromEntries(c.rows)["Still marked invited"]).toBe("Ada Park");
    expect(c.link?.url).toBe("https://x.test/pipeline/p1");
  });
});

describe("live sessions", () => {
  it("shows Eastern time, length and presenters, with a calendar link", () => {
    expect(whenET(new Date("2026-12-17T19:00:00Z"))).toBe("Thu, Dec 17, 2:00 PM ET");
    const c = liveSessionCard({ id: "e1", title: "Planned giving 101", startsAt: new Date("2026-12-17T19:00:00Z"), durationMinutes: 60, presenters: "Jo Lee, VP\nSam Ito, Director", format: "PANEL", videoUrl: "" }, base);
    const rows = Object.fromEntries(c.rows);
    expect(rows["Length"]).toBe("60 minutes · Panel");
    expect(rows["Presenters"]).toBe("Jo Lee, VP; Sam Ito, Director");
    expect(c.link?.url).toBe("https://x.test/api/event-ics/e1");
  });
});
