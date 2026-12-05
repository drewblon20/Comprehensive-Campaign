import { db } from "@/lib/db";

const x = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
const typeFor = (url: string) => (/\.mp3(\?|$)/i.test(url) ? "audio/mpeg" : /\.(m4a|mp4)(\?|$)/i.test(url) ? "audio/mp4" : /\.ogg(\?|$)/i.test(url) ? "audio/ogg" : /\.wav(\?|$)/i.test(url) ? "audio/wav" : "audio/webm");

/** RSS feed of published episodes, for Apple Podcasts, Spotify and other apps. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const org = await db.organization.findUnique({ where: { slug }, include: { campaign: true } });
  if (!org) return new Response("Not found", { status: 404 });
  const eps = await db.episode.findMany({ where: { orgId: org.id, status: "PUBLISHED", audioUrl: { startsWith: "https://" } }, orderBy: { number: "desc" } });
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
  const page = `${base}/c/${slug}`;
  const title = `${org.campaign?.name ?? "Campaign"} podcast · ${org.name}`;
  const desc = org.tagline || `Stories from ${org.name}'s campaign.`;
  const items = eps
    .map((e) => {
      const date = (e.releaseDate ?? e.createdAt).toUTCString();
      return `<item><title>${x(e.title)}</title><description>${x([e.guest && `With ${e.guest}.`, e.summary].filter(Boolean).join(" "))}</description><enclosure url="${x(e.audioUrl)}" length="${e.audioBytes}" type="${typeFor(e.audioUrl)}"/><guid isPermaLink="false">${x(e.id)}</guid><pubDate>${date}</pubDate><itunes:episode>${e.number}</itunes:episode><link>${x(page)}#podcast</link></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>${x(title)}</title><link>${x(page)}</link><description>${x(desc)}</description><language>en-us</language><itunes:author>${x(org.name)}</itunes:author><itunes:summary>${x(desc)}</itunes:summary><itunes:explicit>false</itunes:explicit><itunes:category text="Society &amp; Culture"/>${items}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
