// Automated content: the daily discussion prompt and Sector news, which reads
// public news feeds about nonprofits. Runs from the daily cron job, and also
// lazily when someone opens Community and the news is more than a few hours old.
import { after } from "next/server";
import { db } from "@/lib/db";
import { classify, dayKey, isPolicy, isQuestionDay, promptFor } from "@/lib/community";
import { parseFeed } from "@/lib/rss";
import { fetchPreview } from "@/lib/og";
import { isFundraisingStory } from "@/lib/news-filter";

const gnews = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:7d")}&hl=en-US&gl=US&ceid=US:en`;
const bing = (q: string) => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&qft=interval%3d%228%22`;

/** Public feeds read for Sector news. `topic` is used when a headline matches no group. */
export const SOURCES: { name: string; url: string; topic?: string }[] = [
  { name: "Bing News: nonprofits", url: bing("nonprofit fundraising") },
  { name: "Bing News: philanthropy", url: bing("philanthropy donation nonprofit") },
  { name: "Bing News: capital campaigns", url: bing('"capital campaign" nonprofit'), topic: "campaigns" },
  { name: "Bing News: higher education giving", url: bing("university gift fundraising campaign"), topic: "higher-ed" },
  { name: "Bing News: hospital philanthropy", url: bing('hospital foundation gift OR donation philanthropy'), topic: "health" },
  { name: "Bing News: health system campaigns", url: bing('"health system" OR "medical center" campaign donors'), topic: "health" },
  { name: "Bing News: capital campaign buildings", url: bing('"capital campaign" building OR renovation OR expansion'), topic: "campaigns" },
  { name: "Bing News: independent schools", url: bing('"independent school" OR "private school" gift OR campaign OR donors'), topic: "k12" },
  { name: "Bing News: education foundations", url: bing('"education foundation" school district donors'), topic: "k12" },
  { name: "Bing News: arts philanthropy", url: bing('museum OR symphony OR theater gift donation campaign'), topic: "arts" },
  { name: "Bing News: human services giving", url: bing('"food bank" OR "united way" OR shelter donors giving'), topic: "human-services" },
  { name: "Bing News: faith-based giving", url: bing('church OR diocese OR "catholic charities" capital campaign donation'), topic: "faith" },
  { name: "Bing News: conservation philanthropy", url: bing('"land trust" OR conservancy gift donation conservation'), topic: "environment" },
  { name: "Bing News: major gifts", url: bing('"largest gift" OR "record gift" OR "million gift" nonprofit'), topic: "major-gifts" },
  { name: "Bing News: foundation grants", url: bing('foundation announces grants nonprofits'), topic: "grants" },
  { name: "Bing News: board giving", url: bing('nonprofit board trustees fundraising'), topic: "boards" },
  { name: "Bing News: planned giving", url: bing("bequest nonprofit estate gift"), topic: "planned-giving" },
  { name: "Bing News: nonprofit marketing", url: bing("nonprofit marketing"), topic: "marketing" },
  { name: "Bing News: giving days", url: bing("giving day nonprofit donors"), topic: "annual-giving" },
  { name: "Bing News: charitable tax policy", url: bing('"charitable deduction" OR "charitable giving" tax law'), topic: "policy" },
  { name: "Bing News: IRS and tax-exempt organizations", url: bing('IRS "tax-exempt" nonprofit organizations'), topic: "policy" },
  { name: "Bing News: endowment tax", url: bing('"endowment tax" university'), topic: "policy" },
  { name: "Bing News: CASE", url: bing('"Council for Advancement and Support of Education"'), topic: "policy" },
  { name: "Bing News: giving research", url: bing('"Giving USA" OR "Fundraising Effectiveness Project" OR "voluntary support of education"'), topic: "policy" },
  { name: "Google News: major gifts", url: gnews('"million gift" OR "largest gift" OR "record gift"'), topic: "major-gifts" },
  { name: "Google News: university gifts", url: gnews('university OR college "gift" donor endowment'), topic: "higher-ed" },
  { name: "Google News: capital campaigns", url: gnews('"capital campaign"'), topic: "campaigns" },
  { name: "Google News: comprehensive campaigns", url: gnews('"comprehensive campaign" OR "fundraising campaign" university OR hospital'), topic: "campaigns" },
  { name: "Google News: hospital philanthropy", url: gnews('hospital foundation donation OR gift OR philanthropy'), topic: "health" },
  { name: "Google News: school foundations", url: gnews('"education foundation" OR "independent school" donation OR gift OR campaign'), topic: "k12" },
  { name: "Google News: arts philanthropy", url: gnews('museum OR orchestra OR theatre donation OR gift OR "capital campaign"'), topic: "arts" },
  { name: "Google News: planned giving", url: gnews('bequest OR "estate gift" OR "planned gift" charity'), topic: "planned-giving" },
  { name: "Google News: philanthropy", url: gnews("philanthropy nonprofit donors") },
  { name: "Google News: fundraising", url: gnews("nonprofit fundraising donors") },
  { name: "Google News: giving trends", url: gnews('"charitable giving" OR "Giving USA" OR "donor retention"'), topic: "policy" },
  { name: "Google News: foundation grants", url: gnews('foundation announces grants nonprofits'), topic: "grants" },
  { name: "Google News: year-end giving", url: gnews('"year-end giving" OR "GivingTuesday" OR "giving day"'), topic: "annual-giving" },
  { name: "Google News: human services giving", url: gnews('"food bank" OR shelter OR "united way" donation OR fundraiser'), topic: "human-services" },
  { name: "Google News: conservation philanthropy", url: gnews('"land trust" OR conservancy donation OR gift'), topic: "environment" },
  { name: "Nonprofit Quarterly", url: "https://nonprofitquarterly.org/feed/" },
  { name: "The NonProfit Times", url: "https://thenonprofittimes.com/feed/" },
  { name: "NonProfit PRO", url: "https://www.nonprofitpro.com/feed/" },
  { name: "Stanford Social Innovation Review", url: "https://ssir.org/site/rss_2.0" },
  { name: "Inside Higher Ed", url: "https://www.insidehighered.com/rss.xml", topic: "higher-ed" },
  { name: "Chronicle of Philanthropy", url: "https://www.philanthropy.com/feed" },
];

const HOUR = 3_600_000;
const KEEP_DAYS = 60;

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type SourceResult = { source: string; found: number; error?: string };

export async function refreshWire(): Promise<{ added: number; images: number; sources: SourceResult[] }> {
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
      if (!isFundraisingStory({ title: e.title, summary: e.summary, source: e.source || src.name })) continue;
      seen.add(key);
      const topic = classify(`${e.title} ${e.summary}`);
      rows.push({ url: e.url, title: e.title, source: e.source || src.name, summary: e.summary, imageUrl: e.imageUrl, topic: src.topic === "policy" || isPolicy(e.title) ? "policy" : topic === "general" && src.topic ? src.topic : topic, publishedAt: new Date(at) });
    }
  }
  const { count } = rows.length ? await db.story.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
  await db.story.deleteMany({ where: { publishedAt: { lt: new Date(now - KEEP_DAYS * 24 * HOUR) } } });
  await pruneOffTopic();
  const images = await fillImages(40);
  return {
    images, added: count, sources: results.map((r) => ({ source: r.src.name, found: r.entries.length, ...(r.error ? { error: r.error } : {}) })) };
}

/** Removes stored stories that the current relevance rules would not let in. */
export async function pruneOffTopic(): Promise<number> {
  const all = await db.story.findMany({ where: { commentCount: 0 }, select: { id: true, title: true, summary: true, source: true } });
  const ids = all.filter((s) => !isFundraisingStory(s)).map((s) => s.id);
  if (ids.length) await db.story.deleteMany({ where: { id: { in: ids } } });
  return ids.length;
}

/** Looks up the article picture for recent stories whose feed had none. */
export async function fillImages(limit: number): Promise<number> {
  const missing = await db.story.findMany({ where: { imageUrl: "" }, orderBy: { publishedAt: "desc" }, take: limit, select: { id: true, url: true } });
  let found = 0;
  for (let i = 0; i < missing.length; i += 8) {
    await Promise.all(
      missing.slice(i, i + 8).map(async (st) => {
        // Google News links open through a script, so there is no article picture to read.
        const p = /^https:\/\/news\.google\.com\//.test(st.url) ? null : await fetchPreview(st.url);
        // "-" marks "looked, nothing found" so it isn't fetched again.
        await db.story.update({ where: { id: st.id }, data: { imageUrl: p?.image || "-" } });
        if (p?.image) found++;
      }),
    );
  }
  return found;
}

let ensuredFor = "";

/** Makes sure today's prompt (and the past week's) exist. Safe to call often. */
export async function ensurePrompts(now = new Date()) {
  const today = dayKey(now);
  if (ensuredFor === today) return;
  // Questions go up on Mondays, Tuesdays and Thursdays only.
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() - i * 24 * HOUR)).filter(isQuestionDay);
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
