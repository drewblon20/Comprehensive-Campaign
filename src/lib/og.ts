// Reads a web page's preview (og:image, title, description). Used for
// Sector news stories without a picture, and for links people share.
// Only public https addresses are fetched.
import { decodeEntities, safeImage } from "./rss";

const BLOCKED_HOST = /^(localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i;
const IP_LITERAL = /^(\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\])$/i;

export function isPublicHttps(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password && !BLOCKED_HOST.test(u.hostname) && !IP_LITERAL.test(u.hostname) && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export type Preview = { image: string; title: string; description: string };

function meta(html: string, names: string[]): string {
  for (const n of names) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${n}["']`, "i");
    const m = re1.exec(html) ?? re2.exec(html);
    if (m?.[1]) return decodeEntities(m[1]).trim();
  }
  return "";
}

/** Fetches up to ~400 KB of the page, following at most 3 redirects, each checked. */
export async function fetchPreview(url: string, timeoutMs = 6000): Promise<Preview | null> {
  let current = url;
  try {
    for (let hop = 0; hop < 4; hop++) {
      if (!isPublicHttps(current)) return null;
      const res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; TheComprehensiveCampaign/1.0; +https://comprehensive-campaign.vercel.app)", Accept: "text/html" },
        cache: "no-store",
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return null;
        current = new URL(loc, current).toString();
        continue;
      }
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
      const reader = res.body?.getReader();
      if (!reader) return null;
      let html = "";
      const dec = new TextDecoder();
      while (html.length < 400_000) {
        const { done, value } = await reader.read();
        if (done) break;
        html += dec.decode(value, { stream: true });
        if (/<\/head>/i.test(html)) break;
      }
      reader.cancel().catch(() => {});
      const img = meta(html, ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]);
      return {
        image: safeImage(img ? new URL(img, current).toString() : ""),
        title: meta(html, ["og:title", "twitter:title"]).slice(0, 200) || decodeEntities(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? "").trim().slice(0, 200),
        description: meta(html, ["og:description", "description", "twitter:description"]).slice(0, 400),
      };
    }
  } catch {
    return null;
  }
  return null;
}
