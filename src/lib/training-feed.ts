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

/** robots.txt: true when the rules for all crawlers allow this path. */
export function robotsAllows(robots: string, path: string): boolean {
  let applies = false;
  let allowed = true;
  let longest = -1;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const [k, ...rest] = line.split(":");
    const v = rest.join(":").trim();
    if (/^user-agent$/i.test(k)) applies = v === "*";
    else if (applies && /^(dis)?allow$/i.test(k) && v) {
      const prefix = v.replace(/\*.*$/, "");
      if (path.startsWith(prefix) && prefix.length > longest) { longest = prefix.length; allowed = /^allow$/i.test(k); }
    }
  }
  return allowed;
}
