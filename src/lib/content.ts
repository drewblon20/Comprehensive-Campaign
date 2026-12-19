// Learning content CC super admins switch on or off per organization.
// An organization sees the defaults, plus anything in contentOn, minus anything in contentOff.

export type ContentItem = { key: string; label: string; group: "Core modules" | "Audience tracks" | "Scenario areas" | "Guides"; defaultOn: boolean; hint?: string };

/** Track modules: written for people who ask but are not fundraisers. Off unless switched on. */
export const TRACKS = [
  { module: 32, key: "track:faculty", audience: "FACULTY", label: "Deans, chairs and faculty", scenarios: "Deans and faculty" },
  { module: 33, key: "track:athletics", audience: "ATHLETICS", label: "Athletics", scenarios: "Athletics" },
  { module: 34, key: "track:board", audience: "BOARD", label: "Boards and volunteers", scenarios: "Boards and volunteers" },
] as const;
export const TRACK_MODULES: number[] = TRACKS.map((t) => t.module);
export const TRACK_SCENARIO_AREAS: string[] = TRACKS.map((t) => t.scenarios);

/** Who a person is as an asker. Sets which track they see first and their practice-call allowance. */
export const AUDIENCES = [
  { key: "OFFICER", label: "Fundraising staff", hint: "Gift officers and advancement staff: the full program and the full call allowance" },
  { key: "FACULTY", label: "Dean, chair or faculty", hint: "Sees the Deans, chairs and faculty track first; a lighter call allowance" },
  { key: "ATHLETICS", label: "Athletics", hint: "Coaches and athletics staff: the Athletics track first; a lighter call allowance" },
  { key: "BOARD", label: "Board member or volunteer", hint: "Sees the Boards and volunteers track first; a lighter call allowance" },
] as const;
export type Audience = (typeof AUDIENCES)[number]["key"];
export const AUDIENCE_KEYS = AUDIENCES.map((a) => a.key) as Audience[];
export const AUDIENCE_LABEL = Object.fromEntries(AUDIENCES.map((a) => [a.key, a.label])) as Record<Audience, string>;
export const isAudience = (v: unknown): v is Audience => typeof v === "string" && (AUDIENCE_KEYS as string[]).includes(v);
/** Light askers practise less, so they draw a smaller call allowance. */
export const isLight = (a: string) => a !== "OFFICER";
export const trackFor = (a: string) => TRACKS.find((t) => t.audience === a);

export const moduleKey = (n: number) => TRACKS.find((t) => t.module === n)?.key ?? `module:${n}`;
const slugOf = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const scenarioKey = (category: string) => {
  const t = TRACKS.find((x) => x.scenarios === category);
  return t ? t.key : `scenarios:${slugOf(category)}`;
};

/** Builds the catalog from the modules and scenario areas that exist. */
export function contentCatalog(modules: { number: number; title: string }[], scenarioAreas: string[]): ContentItem[] {
  const items: ContentItem[] = [];
  for (const m of modules) {
    if (TRACK_MODULES.includes(m.number)) continue;
    items.push({ key: moduleKey(m.number), label: `${m.number}. ${m.title}`, group: "Core modules", defaultOn: true });
  }
  for (const t of TRACKS) {
    const m = modules.find((x) => x.number === t.module);
    items.push({ key: t.key, label: t.label, group: "Audience tracks", defaultOn: false, hint: `Module ${t.module}${m ? `: ${m.title}` : ""}, plus the ${t.scenarios} scenarios` });
  }
  for (const a of scenarioAreas) {
    if (TRACK_SCENARIO_AREAS.includes(a)) continue;
    items.push({ key: scenarioKey(a), label: a, group: "Scenario areas", defaultOn: true });
  }
  items.push({ key: "guide:vehicles", label: "Giving vehicles guide", group: "Guides", defaultOn: true });
  items.push({ key: "guide:videos", label: "Video trainings", group: "Guides", defaultOn: true });
  return items;
}

/** The content keys an organization can see. The CC organization sees everything. */
export function enabledContent(
  org: { isPlatform: boolean; contentOn: string[]; contentOff: string[] },
  catalog: ContentItem[],
): Set<string> {
  if (org.isPlatform) return new Set(catalog.map((c) => c.key));
  const off = new Set(org.contentOff);
  const on = new Set(org.contentOn);
  return new Set(catalog.filter((c) => (c.defaultOn || on.has(c.key)) && !off.has(c.key)).map((c) => c.key));
}

/** What to store so that an organization sees exactly `want`: only the differences from the defaults. */
export function contentDiff(want: Set<string>, catalog: ContentItem[]): { contentOn: string[]; contentOff: string[] } {
  return {
    contentOn: catalog.filter((c) => !c.defaultOn && want.has(c.key)).map((c) => c.key),
    contentOff: catalog.filter((c) => c.defaultOn && !want.has(c.key)).map((c) => c.key),
  };
}

/** Track videos are filed under "Track · <track label>" and show only where that track is on. */
export function videoAllowed(category: string, content: readonly string[]): boolean {
  if (!category.startsWith("Track · ")) return true;
  const t = TRACKS.find((x) => category === `Track · ${x.label}`);
  return !t || content.includes(t.key);
}
