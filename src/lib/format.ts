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
