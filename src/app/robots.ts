import type { MetadataRoute } from "next";

const base = (process.env.APP_URL ?? "https://comprehensivecampaign.com").replace(/\/$/, "");

// Only the public pages are meant for search engines; everything behind sign-in stays out.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/security", "/privacy", "/terms", "/acceptable-use", "/dpa"], disallow: ["/api/", "/dashboard", "/admin", "/invite/", "/reset"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
