import { describe, expect, it } from "vitest";
import { contentCatalog, contentDiff, enabledContent, moduleKey, scenarioKey, videoAllowed } from "./content";

const cat = contentCatalog(
  [{ number: 1, title: "Why people give" }, { number: 2, title: "Prospects" }, { number: 32, title: "Deans" }, { number: 34, title: "Boards" }],
  ["Discovery", "Deans and faculty"],
);
const org = (contentOn: string[] = [], contentOff: string[] = [], isPlatform = false) => ({ isPlatform, contentOn, contentOff });

describe("content", () => {
  it("shows core content and hides tracks by default", () => {
    const e = enabledContent(org(), cat);
    expect(e.has(moduleKey(1))).toBe(true);
    expect(e.has(moduleKey(32))).toBe(false);
    expect(e.has(scenarioKey("Discovery"))).toBe(true);
    expect(e.has(scenarioKey("Deans and faculty"))).toBe(false);
  });
  it("track key covers both its module and its scenarios", () => {
    expect(moduleKey(32)).toBe(scenarioKey("Deans and faculty"));
  });
  it("applies on and off", () => {
    const e = enabledContent(org(["track:faculty"], ["module:2"]), cat);
    expect(e.has("track:faculty")).toBe(true);
    expect(e.has("module:2")).toBe(false);
  });
  it("platform sees everything", () => {
    expect(enabledContent(org([], ["module:1"], true), cat).size).toBe(cat.length);
  });
  it("diff round-trips", () => {
    const want = new Set(["module:1", "track:board", "guide:vehicles"]);
    const d = contentDiff(want, cat);
    expect([...enabledContent(org(d.contentOn, d.contentOff), cat)].sort()).toEqual([...want].sort());
  });
  it("hides track videos unless the track is on", () => {
    expect(videoAllowed("Module A · Fundraising fundamentals", [])).toBe(true);
    expect(videoAllowed("Track · Athletics", [])).toBe(false);
    expect(videoAllowed("Track · Athletics", ["track:athletics"])).toBe(true);
  });
});
