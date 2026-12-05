// Automated content: the daily discussion prompt and Sector news, which reads
// public news feeds about nonprofits. Runs from the daily cron job, and also
// lazily when someone opens Community and the news is more than a few hours old.
import { after } from "next/server";
import { db } from "@/lib/db";
import { classify, dayKey, promptFor } from "@/lib/community";
import { parseFeed } from "@/lib/rss";

const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:7d")}&hl=en-US&gl=US&ceid=US:en`;

/** Public feeds read for Sector news. `topic` is used when a headline matches no group. */
export const SOURCES: { name: string; url: string; topic?: string }[] = [
  { name: "Google News: nonprofits", url: gnews("nonprofit fundraising") },
  { name: "Google News: philanthropy", url: gnews("philanthropy donation nonprofit") },
  { name: "Google News: capital campaigns", url: gnews('"capital campaign" OR "comprehensive campaign"'), topic: "campaigns" },
  { name: "Google News: higher education giving", url: gnews("university OR college gift fundraising campaign"), topic: "higher-ed" },
  { name: "Google News: planned giving", url: gnews('bequest OR "planned giving" OR "estate gift" nonprofit'), topic: "planned-giving" },
  { name: "Google News: nonprofit marketing", url: gnews('"nonprofit marketing" OR "nonprofit storytelling"'), topic: "marketing" },
  { name: "Google News: giving days", url: gnews('"giving day" OR "GivingTuesday" OR "annual fund"'), topic: "annual-giving" },
  { name: "Nonprofit Quarterly", url: "https://nonprofitquarterly.org/feed/" },
  { name: "The NonProfit Times", url: "https://thenonprofittimes.com/feed/" },
  { name: "Candid Blog", url: "https://blog.candid.org/feed/" },
  { name: "NonProfit PRO", url: "https://www.nonprofitpro.com/feed/" },
];

const HOUR = 3_600_000;
const KEEP_DAYS = 60;

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type SourceResult = { source: string; found: number; error?: string };

export async function refreshWire(): Promise<{ added: number; sources: SourceResult[] }> {
  const now = Date.now();
  await db.appState.upsert({ where: { key: "wireFetchedAt" }, create: { key: "wireFetchedAt", value: new Date(now).toISOString() }, update: { value: new Date(now).toISOString() } });
  const results = await Promise.all(
    SOURCES.map(async (src) => {
      try {
        const res = await fetch(src.url, {
          headers: { "User-Agent": "TheComprehensiveCampaign/1.0 (+https://comprehensive-campaign.vercel.app)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
          signal: AbortSignal.timeout(10_000),
          cache: "no-store",
        });
        if (!res.ok) return { src, entries: [], error: `HTTP ${res.status}` };
        const xml = (await res.text()).slice(0, 3_000_000);
        return { src, entries: parseFeed(xml, src.name) };
      } catch (e) {
        return { src, entries: [], error: e instanceof Error ? e.name : "failed" };
      }
    }),
  );

  const recent = await db.story.findMany({ where: { publishedAt: { gte: new Date(now - 30 * 24 * HOUR) } }, select: { title: true } });
  const seen = new Set(recent.map((r) => norm(r.title)));
  const rows = [];
  for (const { src, entries } of results) {
    for (const e of entries.slice(0, 40)) {
      const at = e.publishedAt ? Math.min(e.publishedAt.getTime(), now) : now;
      if (at < now - 21 * 24 * HOUR) continue;
      const key = norm(e.title);
      if (seen.has(key)) continue;
      seen.add(key);
      const topic = classify(`${e.title} ${e.summary}`);
      rows.push({ url: e.url, title: e.title, source: e.source || src.name, summary: e.summary, topic: topic === "general" && src.topic ? src.topic : topic, publishedAt: new Date(at) });
    }
  }
  const { count } = rows.length ? await db.story.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
  await db.story.deleteMany({ where: { publishedAt: { lt: new Date(now - KEEP_DAYS * 24 * HOUR) } } });
  return { added: count, sources: results.map((r) => ({ source: r.src.name, found: r.entries.length, ...(r.error ? { error: r.error } : {}) })) };
}

let ensuredFor = "";

/** Makes sure today's prompt (and the past week's) exist. Safe to call often. */
export async function ensurePrompts(now = new Date()) {
  const today = dayKey(now);
  if (ensuredFor === today) return;
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() - i * 24 * HOUR));
  await db.thread.createMany({
    skipDuplicates: true,
    data: days.map((d) => {
      const p = promptFor(d);
      // Posted at 11:00 UTC, or now if that is still ahead today.
      const at = new Date(Math.min(Date.parse(dayKey(d) + "T11:00:00Z"), now.getTime()));
      return { group: p.group, title: p.title, body: p.body, promptDate: dayKey(d), createdAt: at, lastActivityAt: at };
    }),
  });
  ensuredFor = today;
}

/** Refreshes Sector news after the response is sent if it is over 3 hours old. */
export async function refreshWireIfStale() {
  const st = await db.appState.findUnique({ where: { key: "wireFetchedAt" } });
  if (st && Date.now() - Date.parse(st.value) < 3 * HOUR) return;
  // Claim the refresh first so simultaneous visitors don't all fetch.
  const claimed = await db.appState.updateMany({ where: { key: "wireFetchedAt", value: st?.value ?? "" }, data: { value: new Date().toISOString() } });
  if (!st) {
    try {
      await db.appState.create({ data: { key: "wireFetchedAt", value: new Date().toISOString() } });
    } catch {
      return; // someone else just claimed it
    }
  } else if (claimed.count === 0) return;
  after(async () => {
    try {
      await refreshWire();
    } catch (e) {
      console.error("Sector news refresh failed", e);
    }
  });
}
