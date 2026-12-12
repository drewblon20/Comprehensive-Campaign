// Reads free live trainings from public event listings, without site-specific scrapers:
// the schema.org Event data many events pages publish for search engines (JSON-LD),
// and iCalendar (.ics) feeds. Pure functions here; the fetching is in trainings.ts.

export type FoundTraining = {
  title: string;
  host: string;
  description: string;
  startsAt: Date;
  durationMinutes: number | null;
  url: string;
  free: boolean | null;
  area: string;
  online: boolean | null;
};

export const AREAS = [
  ["Major and principal gifts", /\b(major gift|principal gift|leadership gift|solicitation|the ask|asking for|portfolio|moves management|gift officer)/i],
  ["Planned giving", /\b(planned gi|gift planning|bequest|estate|legacy|charitable (remainder|lead|gift annuit)|\bcga\b|ira (rollover|charitable)|qcd|qualified charitable)/i],
  ["Annual giving", /\b(annual (fund|giving)|giving day|phonathon|year-end|appeal|direct mail|peer-to-peer|crowdfund|digital fundrais|monthly (giving|donor))/i],
  ["Alumni relations", /\b(alumni|reunion|affinity|volunteer engagement|young alumni)/i],
  ["Donor relations and stewardship", /\b(steward|donor relations|donor retention|thank|impact report|recognition|endowment report)/i],
  ["Prospect research and analytics", /\b(prospect research|prospect development|wealth screen|analytics|data|crm|predictive|capacity rating|apra)/i],
  ["Corporate and foundation relations", /\b(corporate|foundation relations|grant|grantwriting|grant writing|sponsorship|funder)/i],
  ["Leadership and campaigns", /\b(campaign|leadership|board|chief development|executive director|strategic plan|feasibility|ai in fundraising|artificial intelligence)/i],
] as const;

/** The fundraising area a training is mostly about, from its title and description. */
export function classifyArea(text: string): string {
  let best = "";
  let hits = 0;
  for (const [name, re] of AREAS) {
    const n = (text.match(new RegExp(re.source, "gi")) ?? []).length;
    if (n > hits) { best = name; hits = n; }
  }
  return best;
}

const FREE_RE = /\b(free|no cost|complimentary|no charge)\b/i;
const PAID_RE = /\$\s?\d|\bmember price|\bregistration fee|\bnon-?member\b.*\$|\bcost:\s*\$/i;

/** true if the listing says it's free, false if it shows a price, null if it doesn't say. */
export function freeFrom(text: string, offers?: unknown): boolean | null {
  const list = (Array.isArray(offers) ? offers : offers ? [offers] : []) as { price?: unknown; isAccessibleForFree?: unknown }[];
  if (list.length) {
    const prices = list.map((o) => Number(String(o?.price ?? "").replace(/[^0-9.]/g, ""))).filter((n) => !Number.isNaN(n));
    if (prices.length && prices.every((n) => n === 0)) return true;
    if (prices.some((n) => n > 0)) return false;
  }
  if (FREE_RE.test(text)) return true;
  if (PAID_RE.test(text)) return false;
  return null;
}

const strip = (s: unknown) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"').replace(/\s+/g, " ").trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);

function absolute(u: string, base: string): string {
  try { return new URL(u, base).toString(); } catch { return ""; }
}

/** ISO 8601 duration ("PT1H30M") to minutes. */
function isoMinutes(d: unknown): number | null {
  const m = String(d ?? "").match(/^P(?:T)?(?:(\d+)H)?(?:(\d+)M)?$/i);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) || null : null;
}

/** Every schema.org Event in a page's JSON-LD blocks (including inside @graph and lists). */
export function parseJsonLdEvents(html: string, pageUrl: string, fallbackHost: string): FoundTraining[] {
  const out: FoundTraining[] = [];
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    const o = node as Record<string, unknown>;
    if (Array.isArray(o["@graph"])) visit(o["@graph"]);
    if (Array.isArray(o.itemListElement)) visit((o.itemListElement as Record<string, unknown>[]).map((x) => x?.item ?? x));
    const type = ([] as unknown[]).concat(o["@type"] ?? []).map(String);
    if (!type.some((t) => /Event$/.test(t))) return;
    const start = new Date(String(o.startDate ?? ""));
    if (Number.isNaN(start.getTime())) return;
    const end = o.endDate ? new Date(String(o.endDate)) : null;
    const title = strip(o.name);
    if (!title) return;
    const description = clip(strip(o.description), 400);
    const org = ([] as unknown[]).concat(o.organizer ?? [])[0] as Record<string, unknown> | undefined;
    const mode = String(o.eventAttendanceMode ?? "");
    const loc = JSON.stringify(o.location ?? "");
    out.push({
      title: clip(title, 200),
      host: clip(strip(org?.name) || fallbackHost, 120),
      description,
      startsAt: start,
      durationMinutes: end && !Number.isNaN(end.getTime()) && end > start ? Math.round((end.getTime() - start.getTime()) / 60_000) : isoMinutes(o.duration),
      url: absolute(String(o.url ?? ""), pageUrl) || pageUrl,
      free: o.isAccessibleForFree === true || o.isAccessibleForFree === "true" ? true : freeFrom(`${title} ${description}`, o.offers),
      area: classifyArea(`${title} ${description}`),
      online: /Online/i.test(mode) || /VirtualLocation/i.test(loc) ? true : /Offline/i.test(mode) ? false : /Mixed/i.test(mode) ? true : null,
    });
  };
  for (const b of blocks) {
    try { visit(JSON.parse(b.trim())); } catch { /* a malformed block on someone else's page; skip it */ }
  }
  return out;
}

/** iCalendar date-time to a Date (UTC "Z" forms and floating times, read as US Eastern-agnostic UTC). */
function icsDate(v: string): Date | null {
  const m = v.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)));
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Events in an iCalendar feed. */
export function parseIcs(text: string, feedUrl: string, host: string): FoundTraining[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const out: FoundTraining[] = [];
  for (const block of unfolded.split("BEGIN:VEVENT").slice(1)) {
    const body = block.split("END:VEVENT")[0];
    const field = (k: string) => { const m = body.match(new RegExp(`^${k}(?:;[^:\\n]*)?:(.*)$`, "m")); return m ? m[1].trim().replace(/\\n/g, " ").replace(/\\,/g, ",").replace(/\\;/g, ";") : ""; };
    const start = icsDate(field("DTSTART"));
    const title = strip(field("SUMMARY"));
    if (!start || !title) continue;
    const end = icsDate(field("DTEND"));
    const description = clip(strip(field("DESCRIPTION")), 400);
    const loc = field("LOCATION");
    out.push({
      title: clip(title, 200),
      host,
      description,
      startsAt: start,
      durationMinutes: end && end > start ? Math.round((end.getTime() - start.getTime()) / 60_000) : null,
      url: absolute(field("URL"), feedUrl) || feedUrl,
      free: freeFrom(`${title} ${description}`),
      area: classifyArea(`${title} ${description}`),
      online: /zoom|teams|webinar|online|virtual|webex/i.test(`${loc} ${title} ${description}`) ? true : null,
    });
  }
  return out;
}

/** Keeps upcoming, live (online) sessions in the next 120 days that aren't clearly paid, one per url and start time. */
export function keepLiveFree(list: FoundTraining[], now = new Date()): FoundTraining[] {
  const until = now.getTime() + 120 * 86_400_000;
  const seen = new Set<string>();
  return list.filter((t) => {
    const at = t.startsAt.getTime();
    if (at < now.getTime() || at > until) return false;
    if (t.free === false || t.online === false) return false;
    if (t.durationMinutes !== null && t.durationMinutes > 8 * 60) return false; // multi-day conferences aren't live streams
    const k = `${t.url}|${at}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** A robots.txt path rule ("/events", "/*?", "/*.pdf$") as a test on a path. */
function ruleMatches(rule: string, path: string): boolean {
  const anchored = rule.endsWith("$");
  const body = (anchored ? rule.slice(0, -1) : rule).split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : "")).test(path);
}

/** robots.txt: true when the rules for all crawlers allow this path (most specific rule wins; Allow wins ties). */
export function robotsAllows(robots: string, path: string): boolean {
  let applies = false;
  let lastWasAgent = false;
  let allowed = true;
  let longest = -1;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase();
    const v = line.slice(i + 1).trim();
    if (k === "user-agent") {
      // Consecutive User-agent lines share one group.
      applies = (lastWasAgent && applies) || v === "*";
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!applies || (k !== "allow" && k !== "disallow") || !v) continue;
    if (!ruleMatches(v, path)) continue;
    const len = v.length;
    const allow = k === "allow";
    if (len > longest || (len === longest && allow)) { longest = len; allowed = allow; }
  }
  return allowed;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const ZONES: Record<string, string> = {
  ET: "America/New_York", EST: "America/New_York", EDT: "America/New_York", EASTERN: "America/New_York",
  CT: "America/Chicago", CST: "America/Chicago", CDT: "America/Chicago", CENTRAL: "America/Chicago",
  MT: "America/Denver", MST: "America/Denver", MDT: "America/Denver", MOUNTAIN: "America/Denver",
  PT: "America/Los_Angeles", PST: "America/Los_Angeles", PDT: "America/Los_Angeles", PACIFIC: "America/Los_Angeles",
};

/** A wall-clock time in an IANA zone to a UTC Date (handles daylight saving). */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, zone: string): Date {
  const guess = new Date(Date.UTC(y, mo, d, h, mi));
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess);
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const seen = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"));
  return new Date(guess.getTime() + (guess.getTime() - seen));
}

const meta = (html: string, prop: string) =>
  html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, "i"))?.[1] ??
  html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, "i"))?.[1] ?? "";

/**
 * For a single event's own page that publishes no event data: the title, and the first
 * future date written on the page ("January 14, 2027 at 1:00 PM ET"). Everything read
 * this way still goes to the admin for review.
 */
export function parseEventPageText(html: string, pageUrl: string, host: string, now = new Date()): FoundTraining | null {
  const title = strip(meta(html, "og:title") || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/\s*[|–-]\s*[^|–-]{2,40}$/, "");
  if (title.length < 6) return null;
  const body = strip(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, " "));
  const dateRe = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d\d)\b(.{0,80})/gi;
  for (const m of body.matchAll(dateRe)) {
    const mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    const after = m[4];
    const t = after.match(/(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?:\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?)?(?:\s*\(?\b(ET|EST|EDT|CT|CST|CDT|MT|MST|MDT|PT|PST|PDT|Eastern|Central|Mountain|Pacific)\b)?/i);
    if (!t) continue; // a date without a time is usually a posted or deadline date
    const h12 = (n: number, ap: string) => (n % 12) + (/p/i.test(ap) ? 12 : 0);
    const h = h12(Number(t[1]), t[3]);
    const zone = ZONES[(t[7] ?? "ET").toUpperCase()] ?? "America/New_York";
    const start = zonedToUtc(Number(m[3]), mo, Number(m[2]), h, Number(t[2] ?? 0), zone);
    if (start <= now) continue;
    let minutes: number | null = null;
    if (t[4]) {
      const eh = h12(Number(t[4]), t[6] ?? t[3]);
      const diff = eh * 60 + Number(t[5] ?? 0) - (h * 60 + Number(t[2] ?? 0));
      minutes = diff > 0 && diff <= 480 ? diff : null;
    }
    const description = clip(strip(meta(html, "og:description") || meta(html, "description")), 400);
    const text = `${title} ${description} ${body.slice(0, 4000)}`;
    return {
      title: clip(title, 200), host, description, startsAt: start, durationMinutes: minutes, url: pageUrl,
      free: freeFrom(text), area: classifyArea(`${title} ${description}`),
      online: /webinar|zoom|virtual|online|live ?stream|teams meeting/i.test(text) ? true : null,
    };
  }
  return null;
}

/** Calendar-feed links on a page (.ics, webcal:, ?ical=1). */
export function icsLinks(html: string, pageUrl: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const href = m[1].replace(/&amp;/g, "&").replace(/^webcal:/i, "https:");
    if (!/\.ics(\?|$)|[?&]ical=1|\/ical\/?$/i.test(href)) continue;
    try { out.add(new URL(href, pageUrl).toString()); } catch { /* skip */ }
    if (out.size >= 3) break;
  }
  return [...out];
}

/** A fetch error in words an admin can act on. */
export function explainError(msg: string): string {
  const code = Number(msg.match(/HTTP (\d{3})/)?.[1]);
  if (code === 404 || code === 410) return "Page not found (404). The events page has probably moved: remove this source and add its new address.";
  if (code === 401 || code === 403) return "The site turned our reader away (it blocks automated visits). Add its sessions by hand instead.";
  if (code === 429) return "The site asked us to slow down. It will be tried again tomorrow.";
  if (code >= 500) return `The site had an error (${code}). It will be tried again tomorrow.`;
  if (/timeout|aborted/i.test(msg)) return "The site took too long to answer. It will be tried again tomorrow.";
  if (/robots/i.test(msg)) return msg;
  return `Couldn't read the page (${msg.slice(0, 120)}).`;
}
