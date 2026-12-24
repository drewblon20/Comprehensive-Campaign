import type { MetadataRoute } from "next";

const base = (process.env.APP_URL ?? "https://comprehensivecampaign.com").replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/security", "/privacy", "/terms", "/acceptable-use", "/dpa", "/login", "/signup"].map((p) => ({
    url: `${base}${p}`,
    changeFrequency: p === "" ? "weekly" : "monthly",
    priority: p === "" ? 1 : 0.5,
  }));
}
