import { describe, expect, it } from "vitest";
import { classifyArea, freeFrom, keepLiveFree, parseIcs, parseJsonLdEvents, robotsAllows } from "./training-feed";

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
  });
});
