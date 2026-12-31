// Features CC super admins switch on or off per organization.
export const FEATURES = [
  { key: "PIPELINE", label: "Donor pipeline", hint: "Prospects, stages and portfolios (the CRM add-on)" },
  { key: "GIFTS", label: "Gifts and pledges", hint: "Recording gifts against the campaign" },
  { key: "STRATEGIST", label: "CRM import and AI strategist", hint: "Import from Raiser's Edge, Salesforce and others; wealth and affinity scores; next-step strategy" },
  { key: "NEWS", label: "Publishing and public page", hint: "News, stories and the public campaign page" },
  { key: "LIVE", label: "Live calendar and conversations", hint: "CC live events, registration, and video conversations with other professionals" },
  { key: "PODCAST", label: "Own podcast", hint: "Their own podcast studio; needs CC approval" },
  { key: "ACADEMY", label: "CC Academy", hint: "The 186-lesson fundraising program, giving vehicles guide and scenario bank" },
  { key: "TRAINING", label: "Team courses", hint: "Their own courses and lessons for their team" },
  { key: "JOBS", label: "Jobs board", hint: "Advancement and nonprofit openings from across the web" },
  { key: "COMMUNITY", label: "Community", hint: "Discussion groups and daily questions" },
  { key: "LEADERSHIP", label: "Leadership page", hint: "Executive summary and team activity" },
  { key: "SIMULATOR", label: "Donor meeting simulator", hint: "Practice conversations with a donor you build, scored with feedback" },
  { key: "ESSENTIALS", label: "Essentials only", hint: "A lighter menu: hides Podcast, Conversations and the Leaderboard" },
  { key: "SIMULATOR_VIDEO", label: "Video donor (Tavus)", hint: "Face-to-face practice with a talking video donor; billed by the minute, capped per organization each month" },
  { key: "CAMPAIGN_SIM", label: "Campaign flight simulator", hint: "Scenario planning for the whole campaign. Only vice presidents and AVPs (tiers 6 to 8) see it" },
  { key: "SSO", label: "University sign-in (SSO)", hint: "Staff sign in with their own university login (WorkOS); a separately billed add-on" },
] as const;

export type Feature = (typeof FEATURES)[number]["key"];
export const FEATURE_KEYS = FEATURES.map((f) => f.key) as Feature[];
export const FEATURE_LABEL = Object.fromEntries(FEATURES.map((f) => [f.key, f.label])) as Record<Feature, string>;

/** The CC organization always has everything. */
export function orgFeatures(org: { isPlatform: boolean; features: string[] }): Feature[] {
  if (org.isPlatform) return FEATURE_KEYS.filter((f) => f !== "ESSENTIALS");
  return org.features.filter((f): f is Feature => (FEATURE_KEYS as string[]).includes(f));
}

/**
 * Packages super admins can apply in one click.
 * Training is the base: learning, practice, network, live sessions and the team view.
 * Full adds the donor side (pipeline, gifts, research, the public campaign page).
 */
export const PACKAGES = {
  TRAINING: { label: "Training", hint: "Your week, Learn, Network, Live and meetings, Team and Settings. No donor data.", features: ["ACADEMY", "SIMULATOR", "TRAINING", "LIVE", "COMMUNITY", "LEADERSHIP"] },
  ESSENTIALS: { label: "Essentials", hint: "Your week, Learn, Live, News and discussions, Team and Settings. The lightest menu.", features: ["ACADEMY", "SIMULATOR", "TRAINING", "LIVE", "COMMUNITY", "LEADERSHIP", "ESSENTIALS"] },
  FULL: { label: "Training + donors", hint: "Everything in Training plus the pipeline, gifts, and research and strategy.", features: ["ACADEMY", "SIMULATOR", "TRAINING", "LIVE", "COMMUNITY", "LEADERSHIP", "PIPELINE", "GIFTS", "STRATEGIST", "JOBS"] },
} as const satisfies Record<string, { label: string; hint: string; features: readonly Feature[] }>;
export type PackageKey = keyof typeof PACKAGES;

/** Which package an organization's features match, if any. */
export function packageOf(features: readonly string[]): PackageKey | null {
  const has = new Set(features);
  for (const k of Object.keys(PACKAGES) as PackageKey[]) {
    const want = PACKAGES[k].features as readonly string[];
    if (want.every((f) => has.has(f)) && [...has].every((f) => want.includes(f) || f === "PODCAST" || f === "SIMULATOR_VIDEO" || f === "SSO")) return k;
  }
  return null;
}
