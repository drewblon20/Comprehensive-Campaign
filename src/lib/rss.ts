// A small RSS 2.0 / Atom reader. It only extracts what Sector news shows:
// headline, link, a short plain-text excerpt, date and publisher.

export type FeedEntry = { title: string; url: string; summary: string; publishedAt: Date | null; source: string };

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
  mdash: "—", ndash: "–", hellip: "…", eacute: "é", copy: "©", reg: "®", trade: "™",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const unwrap = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");

/** Plain text from a fragment that may contain HTML (escaped or not). */
export function plainText(s: string): string {
  let t = unwrap(s);
  // Feeds often escape their HTML, so decode once, strip tags, decode again.
  t = decodeEntities(t);
  t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
  t = decodeEntities(t);
  return t.replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? m[1] : null;
}

function cut(s: string, max: number): string {
  if (s.length <= max) return s;
  const c = s.slice(0, max);
  return c.slice(0, Math.max(c.lastIndexOf(" "), max - 20)).replace(/[,.;:\s]+$/, "") + "…";
}

/** News search feeds link through a click tracker; keep the publisher's address. */
export function unwrapRedirect(url: string): string {
  try {
    const u = new URL(url);
    const inner = u.searchParams.get("url");
    if (/(^|\.)bing\.com$/i.test(u.hostname) && inner && /^https?:\/\//i.test(inner)) return inner;
  } catch {}
  return url;
}

export function parseFeed(xml: string, fallbackSource = ""): FeedEntry[] {
  const channelTitle = plainText(tag(xml.replace(/<(item|entry)[\s>][\s\S]*$/i, ""), "title") ?? "") || fallbackSource;
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  const out: FeedEntry[] = [];
  for (const b of blocks) {
    let title = plainText(tag(b, "title") ?? "");
    let url = plainText(tag(b, "link") ?? "");
    if (!url) {
      const atom = /<link\b(?=[^>]*\brel=["']alternate["']|(?![^>]*\brel=))[^>]*\bhref=["']([^"']+)["']/i.exec(b);
      url = atom ? decodeEntities(atom[1]) : "";
    }
    url = unwrapRedirect(url);
    if (!/^https?:\/\/\S+$/i.test(url) || !title) continue;
    const source = plainText(tag(b, "source") ?? tag(b, "News:Source") ?? "") || channelTitle;
    // Google News appends " - Publisher" to every headline.
    if (source && title.endsWith(" - " + source)) title = title.slice(0, -(source.length + 3));
    let summary = plainText(tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content") ?? "");
    if (!summary || summary.startsWith(title) || summary.length < 40) summary = "";
    summary = summary.replace(/\s*The post .* appeared first on .*$/i, "");
    const dateText = plainText(tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date") ?? "");
    const d = dateText ? new Date(dateText) : null;
    out.push({
      title: cut(title, 240),
      url: url.slice(0, 1000),
      summary: cut(summary, 280),
      publishedAt: d && !isNaN(d.getTime()) ? d : null,
      source: cut(source, 80),
    });
  }
  return out;
}
