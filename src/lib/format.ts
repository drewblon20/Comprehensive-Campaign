import type { Role, Stage } from "@prisma/client";

const trim = (s: string) => s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

/** Compact money: $2.79M, $481.2K, $950 */
export function money(v: number): string {
  const n = Number(v) || 0;
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e6) return sign + "$" + trim((a / 1e6).toFixed(a >= 1e7 ? 1 : 2)) + "M";
  if (a >= 1e3) return sign + "$" + trim((a / 1e3).toFixed(1)) + "K";
  return sign + "$" + Math.round(a);
}

/** Full money: $1,250,000 (cents shown only when present) */
export function moneyFull(v: number): string {
  const n = Number(v) || 0;
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export const STAGES: Stage[] = ["IDENTIFIED", "CULTIVATING", "ASK_READY", "ASKED", "CLOSED"];

export const STAGE_LABEL: Record<Stage, string> = {
  IDENTIFIED: "Identified",
  CULTIVATING: "Cultivating",
  ASK_READY: "Ask ready",
  ASKED: "Asked",
  CLOSED: "Closed",
};

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  STAFF: "Staff",
  BOARD: "Board member",
  VOLUNTEER: "Volunteer",
};

export const SOURCES = [
  "Direct ask",
  "Podcast",
  "Event",
  "Livestream",
  "Giving day",
  "Online",
  "Monthly circle",
  "Peer-to-peer",
] as const;

export const POST_KINDS = ["NEWS", "STORY", "PUBLICATION", "INSIGHT", "STRATEGY", "UPDATE"] as const;
export const POST_KIND_LABEL: Record<(typeof POST_KINDS)[number], string> = {
  NEWS: "News",
  STORY: "Donor story",
  PUBLICATION: "Publication",
  INSIGHT: "Insight",
  STRATEGY: "Strategy",
  UPDATE: "Team update",
};

export const EPISODE_STATUS_LABEL = { PLANNED: "Planned", RECORDED: "Recorded", PUBLISHED: "Published" } as const;
export const EVENT_STATUS_LABEL = { SCHEDULED: "Scheduled", LIVE: "Live now", REPLAY: "Replay" } as const;

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function excerpt(s: string, n = 180): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "") + "…" : t;
}

/** First name for friendly copy, skipping titles: "Dr. Celeste Moreno" → "Celeste". */
export function firstName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const i = parts.findIndex((p) => !/^(dr|mr|mrs|ms|mx|prof|rev|fr|sr|sister|hon)\.?$/i.test(p));
  return parts[i >= 0 ? i : 0] ?? name;
}
