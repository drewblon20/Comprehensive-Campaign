import { describe, expect, it } from "vitest";
import { classifyArea, explainError, freeFrom, icsLinks, keepLiveFree, parseEventPageText, parseIcs, parseJsonLdEvents, robotsAllows } from "./training-feed";

const now = new Date("2026-12-12T12:00:00Z");
const page = `<html><script type="application/ld+json">{"@context":"https://schema.org","@graph":[
 {"@type":"Event","name":"Free webinar: Bequest conversations that work","startDate":"2027-01-14T18:00:00Z","endDate":"2027-01-14T19:00:00Z",
  "eventAttendanceMode":"https://schema.org/OnlineEventAttendanceMode","url":"/events/bequests","description":"<p>Learn how to talk about estate gifts.</p>",
  "organizer":{"@type":"Organization","name":"Gift Planners Group"},"offers":{"price":"0"}},
 {"@type":"Event","name":"Annual Conference","startDate":"2027-03-01","endDate":"2027-03-04","eventAttendanceMode":"https://schema.org/OfflineEventAttendanceMode"},
 {"@type":"Event","name":"Paid masterclass on major gifts","startDate":"2027-01-20T17:00:00Z","offers":[{"price":"199"}]}
]}</script><script type="application/ld+json">{ not json</script></html>`;

describe("training feed", () => {
  it("reads schema.org events from JSON-LD", () => {
    const ev = parseJsonLdEvents(page, "https://example.org/events", "Example");
    expect(ev).toHaveLength(3);
    expect(ev[0]).toMatchObject({ title: "Free webinar: Bequest conversations that work", host: "Gift Planners Group", url: "https://example.org/events/bequests", durationMinutes: 60, free: true, online: true, area: "Planned giving" });
  });
  it("keeps only upcoming, online, not-paid, single-session events", () => {
    const kept = keepLiveFree(parseJsonLdEvents(page, "https://example.org/events", "Example"), now);
    expect(kept.map((x) => x.title)).toEqual(["Free webinar: Bequest conversations that work"]);
  });
  it("reads iCalendar feeds", () => {
    const ics = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Stewardship that keeps donors\\, a free webinar\r\nDTSTART:20270110T170000Z\r\nDTEND:20270110T180000Z\r\nURL:https://example.org/s\r\nDESCRIPTION:Zoom session on donor relations and impact reports\r\nEND:VEVENT\r\nEND:VCALENDAR";
    const ev = parseIcs(ics, "https://example.org/feed.ics", "Example");
    expect(ev[0]).toMatchObject({ title: "Stewardship that keeps donors, a free webinar", durationMinutes: 60, free: true, online: true, area: "Donor relations and stewardship" });
  });
  it("classifies areas and prices", () => {
    expect(classifyArea("Giving day and annual fund appeals")).toBe("Annual giving");
    expect(freeFrom("Members $49, nonmembers $99")).toBe(false);
    expect(freeFrom("Join us")).toBeNull();
  });
  it("respects robots.txt", () => {
    const r = "User-agent: *\nDisallow: /events/private\nAllow: /events\nUser-agent: BadBot\nDisallow: /";
    expect(robotsAllows(r, "/events")).toBe(true);
    expect(robotsAllows(r, "/events/private/x")).toBe(false);
    expect(robotsAllows("User-agent: *\nDisallow: /", "/events")).toBe(false);
    // Wildcard rules common on Drupal and WordPress sites must not block the whole site.
    const d = "User-agent: *\nDisallow: /*?\nDisallow: /*.pdf$\nDisallow: /admin/\nDisallow: /search";
    expect(robotsAllows(d, "/events")).toBe(true);
    expect(robotsAllows(d, "/professional-development/webinars")).toBe(true);
    expect(robotsAllows(d, "/events?page=2")).toBe(false);
    expect(robotsAllows(d, "/files/a.pdf")).toBe(false);
    expect(robotsAllows("User-agent: Googlebot\nUser-agent: *\nDisallow: /private", "/private/x")).toBe(false);
  });
  it("reads an event page that has no event data, from its visible text", () => {
    const html = `<html><head><meta property="og:title" content="Laying the Groundwork: Before You Launch a Capital Campaign | Learning Lab">
      <meta name="description" content="Campaign readiness, feasibility and the case for support."></head>
      <body><nav>Posted December 1, 2026</nav><h1>Laying the Groundwork</h1>
      <p>Free webinar on Zoom. Monday, January 25, 2027 | 2:00 p.m. – 3:00 p.m. ET</p></body></html>`;
    const t = parseEventPageText(html, "https://example.org/webinars/laying-the-groundwork", "Learning Lab", now)!;
    expect(t.title).toBe("Laying the Groundwork: Before You Launch a Capital Campaign");
    expect(t.startsAt.toISOString()).toBe("2027-01-25T19:00:00.000Z");
    expect(t).toMatchObject({ durationMinutes: 60, free: true, online: true, area: "Leadership and campaigns" });
    // Central time, summer (daylight saving)
    const c = parseEventPageText("<h1>Planned giving basics webinar</h1><p>June 3, 2027 at 11:30 AM CT</p>", "https://x.org/e/1", "X", now)!;
    expect(c.startsAt.toISOString()).toBe("2027-06-03T16:30:00.000Z");
    // Past dates and dates without a time are ignored
    expect(parseEventPageText("<h1>Old session title here</h1><p>March 3, 2026 at 1 PM ET. Deadline January 9, 2027.</p>", "https://x.org/e/2", "X", now)).toBeNull();
  });
  it("finds calendar feeds and explains errors", () => {
    expect(icsLinks(`<a href="webcal://ex.org/events/?ical=1">Sub</a><a href="/cal/events.ics">ics</a><a href="/about">x</a>`, "https://ex.org/events")).toEqual(["https://ex.org/events/?ical=1", "https://ex.org/cal/events.ics"]);
    expect(explainError("HTTP 404")).toMatch(/moved/);
    expect(explainError("HTTP 403")).toMatch(/by hand/);
    expect(explainError("The operation was aborted due to timeout")).toMatch(/too long/);
  });
});
