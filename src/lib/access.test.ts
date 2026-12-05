import { describe, expect, it } from "vitest";
import { isPublicHttps } from "./og";
import { findImage, parseFeed } from "./rss";
import { canSeeLeadership, canSeeTeamActivity, seesAllProspects } from "./permissions";
import { sectionOf } from "./usage";
import { orgFeatures } from "./features";

describe("link safety", () => {
  it("allows only public https addresses", () => {
    expect(isPublicHttps("https://example.org/story")).toBe(true);
    for (const bad of ["http://example.org", "https://localhost/x", "https://127.0.0.1/", "https://10.0.0.5/", "https://192.168.1.1/", "https://169.254.169.254/latest", "https://[::1]/", "javascript:alert(1)", "https://intranet/"])
      expect(isPublicHttps(bad), bad).toBe(false);
  });
});

describe("article images", () => {
  it("reads media tags, enclosures and inline images", () => {
    expect(findImage('<media:content url="https://cdn.x.org/a.jpg" medium="image"/>')).toBe("https://cdn.x.org/a.jpg");
    expect(findImage('<enclosure url="https://cdn.x.org/b.png" type="image/png"/>')).toBe("https://cdn.x.org/b.png");
    expect(findImage('<description>&lt;img src=&quot;https://cdn.x.org/c.jpg&quot;&gt;</description>')).toBe("https://cdn.x.org/c.jpg");
  });
  it("skips insecure images and tracking pixels", () => {
    expect(findImage('<img src="http://x.org/a.jpg">')).toBe("");
    expect(findImage('<img src="https://feeds.feedburner.com/1x1.gif">')).toBe("");
  });
  it("keeps the image on parsed entries", () => {
    const [e] = parseFeed('<rss><channel><title>T</title><item><title>Gift</title><link>https://x.org/g</link><media:thumbnail url="https://x.org/t.jpg"/></item></channel></rss>');
    expect(e.imageUrl).toBe("https://x.org/t.jpg");
  });
});

describe("access levels", () => {
  const who = (role: "OWNER" | "ADMIN" | "STAFF" | "BOARD", level: "EXECUTIVE" | "DIRECTOR" | "OFFICER" | "ASSOCIATE") => ({ role, level });
  it("gives leadership views to executives only", () => {
    expect(canSeeLeadership(who("OWNER", "OFFICER"))).toBe(true);
    expect(canSeeLeadership(who("STAFF", "EXECUTIVE"))).toBe(true);
    expect(canSeeLeadership(who("STAFF", "DIRECTOR"))).toBe(false);
    expect(canSeeLeadership(who("BOARD", "EXECUTIVE"))).toBe(false);
  });
  it("lets directors see team activity and associates only their own prospects", () => {
    expect(canSeeTeamActivity(who("STAFF", "DIRECTOR"))).toBe(true);
    expect(canSeeTeamActivity(who("STAFF", "OFFICER"))).toBe(false);
    expect(seesAllProspects(who("STAFF", "OFFICER"))).toBe(true);
    expect(seesAllProspects(who("STAFF", "ASSOCIATE"))).toBe(false);
  });
});

describe("usage and features", () => {
  it("maps paths to sections", () => {
    expect(sectionOf("/feed/story/abc")).toBe("feed");
    expect(sectionOf("/unknown")).toBeNull();
  });
  it("gives the platform org every feature", () => {
    expect(orgFeatures({ isPlatform: true, features: [] }).length).toBeGreaterThan(5);
    expect(orgFeatures({ isPlatform: false, features: ["FEED", "NEWS"] })).toEqual(["NEWS"]);
  });
});
