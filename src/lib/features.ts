// Features CC super admins switch on or off per organization.
export const FEATURES = [
  { key: "PIPELINE", label: "Donor pipeline", hint: "Prospects, stages and portfolios (the CRM add-on)" },
  { key: "GIFTS", label: "Gifts and pledges", hint: "Recording gifts against the campaign" },
  { key: "NEWS", label: "Publishing and public page", hint: "News, stories and the public campaign page" },
  { key: "LIVE", label: "Own live events", hint: "Hosting their own streams (CC events are always visible)" },
  { key: "PODCAST", label: "Own podcast", hint: "Their own podcast studio; needs CC approval" },
  { key: "TRAINING", label: "Training", hint: "Courses and lessons for their team" },
  { key: "COMMUNITY", label: "Community", hint: "Discussion groups and daily questions" },
  { key: "LEADERSHIP", label: "Leadership page", hint: "Executive summary and team activity" },
  { key: "SIMULATOR", label: "Donor meeting simulator", hint: "AI practice meetings (coming soon)" },
] as const;

export type Feature = (typeof FEATURES)[number]["key"];
export const FEATURE_KEYS = FEATURES.map((f) => f.key) as Feature[];
export const FEATURE_LABEL = Object.fromEntries(FEATURES.map((f) => [f.key, f.label])) as Record<Feature, string>;

/** The CC organization always has everything. */
export function orgFeatures(org: { isPlatform: boolean; features: string[] }): Feature[] {
  if (org.isPlatform) return [...FEATURE_KEYS];
  return org.features.filter((f): f is Feature => (FEATURE_KEYS as string[]).includes(f));
}
