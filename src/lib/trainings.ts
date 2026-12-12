// Collects free live trainings from the sources the CC super admin lists. Everything found
// waits for approval; only approved trainings reach the Live calendar of partner schools.
// We link to the host's own page and never copy their content.
import { db } from "@/lib/db";
import { explainError, icsLinks, keepLiveFree, parseEventPageText, parseIcs, parseJsonLdEvents, robotsAllows, type FoundTraining } from "@/lib/training-feed";

const UA = "TheComprehensiveCampaign/1.0 (+https://comprehensive-campaign.vercel.app)";

export const DEFAULT_SOURCES: { name: string; url: string }[] = [
  { name: "CASE", url: "https://www.case.org/conferences-training" },
  { name: "AFP Global webinars", url: "https://afpglobal.org/professional-development/webinars" },
  { name: "Apra", url: "https://www.aprahome.org/events" },
  { name: "ADRP webinars", url: "https://www.adrp.net/webinars" },
  { name: "Candid Learning", url: "https://learning.candid.org/training/" },
  { name: "Iowa Nonprofit Resource Center (University of Iowa)", url: "https://inrc.law.uiowa.edu/event-categories/fundraising" },
  { name: "Nonprofit Learning Lab", url: "https://nonprofitlearninglab.org/webinars" },
  { name: "PG Calc webinars", url: "https://pgcalc.com/education/webinars" },
  { name: "Bloomerang", url: "https://bloomerang.com/resources/webinars/" },
  { name: "Bonterra", url: "https://www.bonterratech.com/events-webinars" },
  { name: "Donorbox webinars", url: "https://donorbox.org/webinars" },
];

/** Earlier default addresses that turned out to be wrong or paid-only; removed automatically. */
const RETIRED_SOURCES = [
  "https://afpglobal.org/events",
  "https://www.adrp.net/events",
  "https://charitablegiftplanners.org/events",
  "https://www.philanthropy.com/events",
  "https://bloomerang.co/webinars/",
  "https://bloomerang.com/webinars/",
];

async function get(url: string): Promise<string> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,text/calendar,*/*" }, signal: AbortSignal.timeout(9_000), redirect: "follow" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.text()).slice(0, 3_000_000);
}

const robotsCache = new Map<string, string>();
async function allowed(url: string): Promise<boolean> {
  const u = new URL(url);
  if (!robotsCache.has(u.origin)) robotsCache.set(u.origin, await get(`${u.origin}/robots.txt`).catch(() => ""));
  return robotsAllows(robotsCache.get(u.origin)!, u.pathname);
}

/** Event pages linked from a listing on the same site (when the listing itself has no event data). */
export function eventLinks(html: string, pageUrl: string, limit = 15): string[] {
  const base = new URL(pageUrl);
  const out = new Set<string>();
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    let u: URL;
    try { u = new URL(m[1], base); } catch { continue; }
    if (u.host !== base.host || u.toString() === base.toString()) continue;
    if (!/(event|webinar|training|session|workshop|course)s?\//i.test(u.pathname) || !/[a-z0-9-]{8,}/i.test(u.pathname.split("/").filter(Boolean).pop() ?? "")) continue;
    out.add(u.toString());
    if (out.size >= limit) break;
  }
  return [...out];
}

/** Reads one source: an .ics feed, a page with event data, its calendar feed, or a listing of event pages. */
export async function readSource(src: { name: string; url: string }): Promise<FoundTraining[]> {
  if (!(await allowed(src.url))) throw new Error("The site's robots.txt asks automated readers not to visit this page.");
  const body = await get(src.url);
  if (/BEGIN:VCALENDAR/.test(body.slice(0, 2000))) return parseIcs(body, src.url, src.name);
  let found = parseJsonLdEvents(body, src.url, src.name);
  if (found.length) return found;
  for (const feed of icsLinks(body, src.url)) {
    if (!(await allowed(feed))) continue;
    const ics = await get(feed).catch(() => "");
    if (/BEGIN:VCALENDAR/.test(ics.slice(0, 2000))) found = found.concat(parseIcs(ics, src.url, src.name));
  }
  if (found.length) return found;
  // Follow the listing's links to each event's own page, a few at a time.
  const links = eventLinks(body, src.url, 20);
  for (let i = 0; i < links.length; i += 5) {
    const pages = await Promise.all(links.slice(i, i + 5).map(async (link) => ((await allowed(link)) ? [link, await get(link).catch(() => "")] as const : [link, ""] as const)));
    for (const [link, page] of pages) {
      if (!page) continue;
      const ld = parseJsonLdEvents(page, link, src.name);
      if (ld.length) { found = found.concat(ld); continue; }
      const t = parseEventPageText(page, link, src.name);
      if (t) found.push(t);
    }
  }
  return found;
}

/** Adds default sources the admin hasn't been offered yet. One they remove isn't added back. */
export async function ensureDefaultSources() {
  const row = await db.setting.findUnique({ where: { key: "trainingSourcesOffered" } });
  const offered = new Set((row?.value ?? "").split("\n").filter(Boolean));
  const fresh = DEFAULT_SOURCES.filter((d) => !offered.has(d.url));
  await db.trainingSource.deleteMany({ where: { url: { in: RETIRED_SOURCES } } });
  if (!fresh.length) return;
  await db.trainingSource.createMany({ data: fresh, skipDuplicates: true });
  const value = [...offered, ...fresh.map((d) => d.url)].join("\n");
  await db.setting.upsert({ where: { key: "trainingSourcesOffered" }, create: { key: "trainingSourcesOffered", value }, update: { value } });
}

/** Checks every active source and files new trainings as pending. Run daily and on demand. */
export async function refreshTrainings(): Promise<{ checked: number; added: number; errors: number }> {
  await ensureDefaultSources();
  const sources = await db.trainingSource.findMany({ where: { active: true } });
  let added = 0;
  let errors = 0;
  await Promise.all(sources.map(async (src) => {
    try {
      const list = keepLiveFree(await readSource(src));
      let n = 0;
      for (const t of list) {
        const exists = await db.externalTraining.findUnique({ where: { url_startsAt: { url: t.url, startsAt: t.startsAt } }, select: { id: true } });
        if (exists) continue;
        await db.externalTraining.create({
          data: { title: t.title, host: t.host, description: t.description, startsAt: t.startsAt, durationMinutes: t.durationMinutes, url: t.url, free: t.free, area: t.area, sourceId: src.id },
        });
        n++;
      }
      added += n;
      await db.trainingSource.update({ where: { id: src.id }, data: { lastCheckedAt: new Date(), lastFound: list.length, lastError: list.length ? "" : "No upcoming free live sessions found on this page." } });
    } catch (e) {
      errors++;
      await db.trainingSource.update({ where: { id: src.id }, data: { lastCheckedAt: new Date(), lastFound: 0, lastError: explainError(String((e as Error).message ?? e)).slice(0, 300) } });
    }
  }));
  return { checked: sources.length, added, errors };
}

/** Approved trainings still ahead (or under way), for the Live calendar. */
export function upcomingApproved(limit = 60) {
  return db.externalTraining.findMany({
    where: { status: "APPROVED", startsAt: { gte: new Date(Date.now() - 3 * 3600_000) } },
    orderBy: { startsAt: "asc" },
    take: limit,
  });
}
