// Asks (solicitations): what was asked of a donor, for what, and what came of it. Pure, so the rules are tested.
// An ask is separate from the donor's stage: a donor can be cultivating while one ask is declined and the next
// is being prepared.

export const ASK_STATUSES = ["PLANNED", "PRESENTED", "ACCEPTED", "DECLINED", "DEFERRED"] as const;
export type AskStatus = (typeof ASK_STATUSES)[number];

export const ASK_LABEL: Record<AskStatus, string> = {
  PLANNED: "Being prepared",
  PRESENTED: "Asked, awaiting a decision",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  DEFERRED: "Deferred",
};
export const ASK_SHORT: Record<AskStatus, string> = { PLANNED: "Preparing", PRESENTED: "Awaiting decision", ACCEPTED: "Accepted", DECLINED: "Declined", DEFERRED: "Deferred" };
export const OPEN: AskStatus[] = ["PLANNED", "PRESENTED"];
export const isOpen = (s: string) => s === "PLANNED" || s === "PRESENTED";

export const VEHICLES: [string, string][] = [
  ["", "Not decided"],
  ["OUTRIGHT", "Outright gift"],
  ["PLEDGE", "Multi-year pledge"],
  ["PLANNED", "Planned gift (bequest, annuity, trust)"],
  ["STOCK", "Stock or securities"],
  ["DAF", "Donor-advised fund grant"],
  ["OTHER", "Other"],
];
export const VEHICLE_LABEL = Object.fromEntries(VEHICLES) as Record<string, string>;

const DAY = 86_400_000;

/** Where an open ask stands on time: a decision past due, due within two weeks, or nothing to flag. */
export function decisionState(a: { status: string; decisionBy: Date | null }, today: Date): "late" | "soon" | "" {
  if (a.status !== "PRESENTED" || !a.decisionBy) return "";
  const d = Math.round((a.decisionBy.getTime() - today.getTime()) / DAY);
  return d < 0 ? "late" : d <= 14 ? "soon" : "";
}

/** The fields a status change sets, so the dates stay true without anyone typing them. */
export function statusChange(to: AskStatus, a: { presentedOn: Date | null; decidedOn: Date | null }, today: Date) {
  const out: { status: AskStatus; presentedOn?: Date | null; decidedOn?: Date | null } = { status: to };
  if (to !== "PLANNED" && !a.presentedOn) out.presentedOn = today;
  if (to === "PLANNED") { out.presentedOn = null; out.decidedOn = null; }
  if (to === "PRESENTED") out.decidedOn = null;
  if (to === "ACCEPTED" || to === "DECLINED" || to === "DEFERRED") out.decidedOn = a.decidedOn ?? today;
  return out;
}

/** An open Salesforce opportunity's stage, as an ask status. Stage names are each org's own. */
export function statusFromSfStage(stage: string, isClosed: boolean, isWon: boolean): AskStatus {
  if (isClosed) return isWon ? "ACCEPTED" : /defer|postpone|hold|later/i.test(stage) ? "DEFERRED" : "DECLINED";
  return /proposal|ask|solicit|negotiat|verbal|pledge|decision|submitted|presented|review/i.test(stage) ? "PRESENTED" : "PLANNED";
}

/** How the team's decided asks have gone: the history the campaign simulator can start from. */
export function askHistory(asks: { status: string; amount: number; committed: number | null }[]) {
  const decided = asks.filter((a) => a.status === "ACCEPTED" || a.status === "DECLINED");
  const yes = decided.filter((a) => a.status === "ACCEPTED");
  const asked = yes.reduce((t, a) => t + a.amount, 0);
  const got = yes.reduce((t, a) => t + (a.committed ?? a.amount), 0);
  return { decided: decided.length, accepted: yes.length, rate: decided.length ? yes.length / decided.length : null, realized: asked > 0 ? got / asked : null };
}
