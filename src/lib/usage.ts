// Time tracking: the browser sends a heartbeat each minute while someone is
// active in the app; each accepted heartbeat adds 60 seconds to their total
// for that day and section.

export const SECTIONS = ["dashboard", "feed", "community", "pipeline", "gifts", "podcast", "news", "live", "training", "team", "profile", "people", "directory", "leadership", "settings", "admin", "simulator"] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_LABEL: Record<string, string> = {
  dashboard: "Overview", feed: "Feed", community: "Community", pipeline: "Pipeline", gifts: "Gifts", podcast: "Podcast", news: "News",
  live: "Live", training: "Training", team: "Team", profile: "Profile", people: "Profiles", directory: "Directory", leadership: "Leadership",
  settings: "Settings", admin: "CC admin", simulator: "Simulator",
};

export function sectionOf(path: string): Section | null {
  const first = path.split("/").filter(Boolean)[0] ?? "";
  return (SECTIONS as readonly string[]).includes(first) ? (first as Section) : null;
}

/** "3h 05m", "42m" or "0m". */
export function duration(seconds: number): string {
  const m = Math.round(seconds / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}
