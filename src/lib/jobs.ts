// Jobs board: advancement and nonprofit openings gathered from public job
// feeds once a day. Only the title, employer, location, a short excerpt and
// the link are kept; people apply on the employer's or job board's site.
import { db } from "@/lib/db";
import { parseFeed } from "@/lib/rss";

/** Job feeds tried each day. Feeds that fail are reported by the daily job and can be dropped. */
export const JOB_SOURCES: { name: string; url: string }[] = [
  { name: "Chronicle Careers", url: "https://jobs.chronicle.com/jobsrss/?keywords=development+advancement" },
  { name: "Chronicle of Philanthropy Jobs", url: "https://jobs.philanthropy.com/jobsrss/?keywords=development" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=advancement" },
  { name: "Inside Higher Ed Careers", url: "https://careers.insidehighered.com/jobsrss/?keywords=development+officer" },
  { name: "HigherEdJobs", url: "https://www.higheredjobs.com/rss/categoryFeed.cfm?catID=60" },
  { name: "Philanthropy News Digest", url: "https://philanthropynewsdigest.org/feeds/jobs" },
  { name: "CASE Jobs", url: "https://jobs.case.org/jobs/?display=rss" },
  { name: "AFP Career Center", url: "https://careers.afpglobal.org/jobs/?display=rss" },
];

/** Advancement areas, matched against the job title. */
export const JOB_AREAS: { key: string; label: string; re: RegExp }[] = [
  { key: "leadership", label: "Leadership (VP, AVP, chief)", re: /\b(vice president|vice chancellor|chief (advancement|development)|\bvp\b|\bavp\b|\bsvp\b|executive director of (development|advancement))/i },
  { key: "principal", label: "Principal gifts", re: /principal gift/i },
  { key: "planned", label: "Gift planning", re: /(planned|gift planning|estate)/i },
  { key: "cfr", label: "Corporate and foundation relations", re: /(foundation relations|corporate (and|&) foundation|\bcfr\b|grant|corporate relations)/i },
  { key: "annual", label: "Annual giving", re: /(annual (giving|fund)|leadership giving|digital giving|giving day)/i },
  { key: "alumni", label: "Alumni relations", re: /alumni/i },
  { key: "services", label: "Advancement services and research", re: /(prospect (research|development|management)|advancement services|gift (processing|records)|database|data analyst|crm)/i },
  { key: "stewardship", label: "Donor relations and stewardship", re: /(steward|donor relations)/i },
  { key: "major", label: "Major gifts and development", re: /(major gift|development officer|director of development|gift officer|fundrais|advancement officer|philanthropy)/i },
];

export function jobArea(title: string): string {
  return JOB_AREAS.find((a) => a.re.test(title))?.key ?? "other";
}

const RELEVANT = /(develop|advancement|fundrais|gift|donor|philanthrop|alumni|annual (giving|fund)|foundation relations|grant|steward|prospect|campaign|external relations|giving)/i;

/** "Director of Development, Acme University" or "Acme University: Director..." */
function split(title: string): { title: string; employer: string } {
  const m = /^(.*?)\s+(?:[-–—|]|at)\s+(.+)$/.exec(title);
  return m && m[1].length > 6 ? { title: m[1].trim(), employer: m[2].trim() } : { title, employer: "" };
}

function locationFrom(text: string): string {
  const m = /(?:location|located in)[:\s]+([A-Z][A-Za-z .'-]+,\s*(?:[A-Z]{2}|[A-Z][a-z]+))/.exec(text) ?? /\b([A-Z][a-z]+(?: [A-Z][a-z]+)?,\s*(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY))\b/.exec(text);
  if (/\bremote\b/i.test(text) && !m) return "Remote";
  return m ? m[1].trim() : "";
}

export async function refreshJobs(): Promise<{ added: number; sources: { source: string; found: number; error?: string }[] }> {
  const now = Date.now();
  const results = await Promise.all(
    JOB_SOURCES.map(async (src) => {
      try {
        const res = await fetch(src.url, {
          headers: { "User-Agent": "TheComprehensiveCampaign/1.0 (+https://comprehensive-campaign.vercel.app)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
          signal: AbortSignal.timeout(10_000),
          cache: "no-store",
        });
        if (!res.ok) return { src, entries: [], error: `HTTP ${res.status}` };
        const type = res.headers.get("content-type") ?? "";
        const xml = (await res.text()).slice(0, 3_000_000);
        if (!/xml|rss|atom/i.test(type) && !/^\s*<\?xml|<rss|<feed/i.test(xml)) return { src, entries: [], error: "not a feed" };
        return { src, entries: parseFeed(xml, src.name) };
      } catch (e) {
        return { src, entries: [], error: e instanceof Error ? e.name : "failed" };
      }
    }),
  );
  const rows = [];
  for (const { src, entries } of results) {
    for (const e of entries.slice(0, 80)) {
      const at = e.publishedAt ? Math.min(e.publishedAt.getTime(), now) : now;
      if (at < now - 45 * 86_400_000) continue;
      if (!RELEVANT.test(e.title) && !RELEVANT.test(e.summary)) continue;
      const t = split(e.title);
      rows.push({ url: e.url, title: t.title.slice(0, 200), employer: t.employer.slice(0, 120), location: locationFrom(`${e.title} ${e.summary}`).slice(0, 80), area: jobArea(t.title), source: src.name, summary: e.summary.slice(0, 280), postedAt: new Date(at) });
    }
  }
  const { count } = rows.length ? await db.job.createMany({ data: rows, skipDuplicates: true }) : { count: 0 };
  await db.job.deleteMany({ where: { postedById: null, postedAt: { lt: new Date(now - 60 * 86_400_000) } } });
  return { added: count, sources: results.map((r) => ({ source: `${r.src.name} (${new URL(r.src.url).hostname})`, found: r.entries.length, ...(r.error ? { error: r.error } : {}) })) };
}
