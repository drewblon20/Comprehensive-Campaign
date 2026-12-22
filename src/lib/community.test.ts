import { describe, expect, it } from "vitest";
import { parseFeed, plainText } from "./rss";
import { DESK, mixWithDesk } from "./desk";
import { classify, currentQuestionDay, dayKey, GROUP_BY_SLUG, isQuestionDay, PROMPTS, promptFor, questionShownOn } from "./community";

const rss = `<?xml version="1.0"?><rss><channel><title>Nonprofit Daily</title>
<item><title><![CDATA[Food bank opens new warehouse &amp; kitchen]]></title><link>https://example.org/a</link>
<description>&lt;p&gt;The &lt;b&gt;Riverside&lt;/b&gt; food bank doubled its space this week, thanks to 400 donors and a capital campaign.&lt;/p&gt;</description>
<pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>No link here</title></item>
<item><title>Bad scheme</title><link>javascript:alert(1)</link></item>
</channel></rss>`;

const google = `<rss><channel><title>"nonprofit" - Google News</title>
<item><title>University announces record $50 million gift - Campus Times</title><link>https://news.google.com/rss/articles/abc?oc=5</link>
<description>&lt;a href="x"&gt;University announces record $50 million gift&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font&gt;Campus Times&lt;/font&gt;</description>
<pubDate>Wed, 02 Dec 2026 08:00:00 GMT</pubDate><source url="https://campustimes.example">Campus Times</source></item></channel></rss>`;

const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Giving Blog</title>
<entry><title>Five bequest conversations</title><link rel="alternate" href="https://blog.example/bequests"/><link rel="self" href="https://blog.example/self"/>
<updated>2026-11-30T12:00:00Z</updated><summary>How to talk about leaving a gift in a will without making it awkward for anyone.</summary></entry></feed>`;

describe("parseFeed", () => {
  it("reads RSS items, decodes entities and strips HTML", () => {
    const [a, ...rest] = parseFeed(rss);
    expect(rest).toHaveLength(0); // items without a valid http(s) link are skipped
    expect(a.title).toBe("Food bank opens new warehouse & kitchen");
    expect(a.url).toBe("https://example.org/a");
    expect(a.summary).toContain("The Riverside food bank doubled");
    expect(a.summary).not.toContain("<");
    expect(a.source).toBe("Nonprofit Daily");
    expect(a.publishedAt?.toISOString()).toBe("2026-12-01T10:00:00.000Z");
  });
  it("handles Google News: publisher from <source>, no duplicate summary", () => {
    const [g] = parseFeed(google);
    expect(g.title).toBe("University announces record $50 million gift");
    expect(g.source).toBe("Campus Times");
    expect(g.summary).toBe("");
  });
  it("reads Atom entries using the alternate link", () => {
    const [e] = parseFeed(atom);
    expect(e.url).toBe("https://blog.example/bequests");
    expect(e.source).toBe("Giving Blog");
    expect(e.publishedAt?.getUTCDate()).toBe(30);
  });
  it("handles Bing News: publisher address instead of the click tracker", () => {
    const xml = `<rss><channel><title>nonprofit - Bing News</title><item><title>Shelter raises $2 million in giving day</title>
<link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=x&amp;url=https%3a%2f%2fwww.citypaper.example%2fshelter-giving-day&amp;c=1</link>
<description>A local shelter beat its goal during this year's giving day with help from 900 donors and a matching gift.</description>
<pubDate>Thu, 03 Dec 2026 15:00:00 GMT</pubDate><News:Source>City Paper</News:Source></item></channel></rss>`;
    const [e] = parseFeed(xml);
    expect(e.url).toBe("https://www.citypaper.example/shelter-giving-day");
    expect(e.source).toBe("City Paper");
  });
  it("removes scripts from text", () => {
    expect(plainText("Hi<script>alert(1)</script> there")).toBe("Hi there");
  });
});

describe("mixWithDesk", () => {
  it("puts one of our posts after every six stories", () => {
    const out = mixWithDesk(Array.from({ length: 14 }, (_, i) => i), 3);
    expect(out).toHaveLength(16);
    expect(out.map((o) => o.kind).join(",")).toBe([..."ssssssd", ..."ssssssd", "s", "s"].map((c) => (c === "s" ? "story" : "desk")).join(","));
    const desks = out.filter((o) => o.kind === "desk");
    expect(desks[0]).not.toEqual(desks[1]);
  });
  it("rotates the posts by day", () => {
    const a = mixWithDesk([1, 2, 3, 4, 5, 6], 1)[6];
    const b = mixWithDesk([1, 2, 3, 4, 5, 6], 2)[6];
    expect(a).not.toEqual(b);
    expect(DESK.length).toBeGreaterThan(10);
  });
});

describe("community", () => {
  it("sorts headlines into groups", () => {
    expect(classify("Retired teacher leaves $2 million bequest to library")).toBe("planned-giving");
    expect(classify("College launches $300 million comprehensive campaign")).toBe("campaigns");
    expect(classify("State University alumni break participation record")).toBe("higher-ed");
    expect(classify("City council approves new parking rules")).toBe("general");
  });
  it("posts a question on Mondays, Tuesdays and Thursdays only, the same one all day, in order", () => {
    const mon = new Date("2026-12-21T01:00:00Z"), tue = new Date("2026-12-22T09:00:00Z"), thu = new Date("2026-12-24T09:00:00Z");
    expect([mon, tue, thu].every(isQuestionDay)).toBe(true);
    expect(["2026-12-23", "2026-12-25", "2026-12-26", "2026-12-27"].some((k) => isQuestionDay(new Date(k + "T12:00:00Z")))).toBe(false);
    expect(promptFor(mon)).toBe(promptFor(new Date("2026-12-21T23:59:00Z")));
    const i = (d: Date) => PROMPTS.indexOf(promptFor(d));
    expect((i(tue) - i(mon) + PROMPTS.length) % PROMPTS.length).toBe(1);
    expect((i(thu) - i(tue) + PROMPTS.length) % PROMPTS.length).toBe(1);
    expect((i(new Date("2026-12-28T09:00:00Z")) - i(thu) + PROMPTS.length) % PROMPTS.length).toBe(1);
    expect(currentQuestionDay(new Date("2026-12-23T15:00:00Z"))).toBe("2026-12-22");
    expect(currentQuestionDay(new Date("2026-12-27T15:00:00Z"))).toBe("2026-12-24");
    expect(questionShownOn(new Date("2026-12-26T15:00:00Z"))).toBe(false);
    expect(questionShownOn(new Date("2026-12-25T15:00:00Z"))).toBe(true);
    const d = new Date("2026-12-05T01:00:00Z");
    expect(dayKey(d)).toBe("2026-12-05");
    for (const p of PROMPTS) expect(GROUP_BY_SLUG[p.group]).toBeDefined();
    expect(new Set(PROMPTS.map((p) => p.group)).size).toBe(10);
  });
});
