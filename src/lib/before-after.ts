// Work results before and after training, from what officers record in CC:
// contact reports (visits and other meaningful contacts) and pipeline moves (asks and closes).
// Each person is compared with themselves over two equal windows either side of the day training began,
// counted per 30 days so a short "after" window compares fairly.

import type { Stage } from "@prisma/client";

/// VISIT, CALL, EMAIL, EVENT or NOTE
type ContactKind = string;

const DAY = 86_400_000;
const ORDER: Stage[] = ["IDENTIFIED", "CULTIVATING", "ASK_READY", "ASKED", "CLOSED"];

export type Activity = {
  reports: { date: Date; kind: ContactKind }[];
  moves: { at: Date; from: Stage | null; to: Stage; ask: number }[];
};
export type Measures = { visits: number; contacts: number; asks: number; closed: number; forward: number; closedAmount: number };
export type Compare = { start: Date; days: number; before: Measures; after: Measures; beforeRecords: number; enough: boolean };

export const MEASURES: [keyof Measures, string][] = [
  ["visits", "Visits"], ["contacts", "Meaningful contacts"], ["forward", "Pipeline moves forward"], ["asks", "Asks made"], ["closed", "Gifts closed"], ["closedAmount", "Closed (ask amounts)"],
];
const MEANINGFUL: string[] = ["VISIT", "CALL", "EVENT"];
/** Windows are at most six months each, and need at least a month after training to say anything. */
export const MAX_DAYS = 180, MIN_DAYS = 30;

function count(a: Activity, from: number, to: number, per: number): Measures {
  const r = a.reports.filter((x) => x.date.getTime() >= from && x.date.getTime() < to);
  const m = a.moves.filter((x) => x.at.getTime() >= from && x.at.getTime() < to);
  const k = 30 / per;
  const n = (v: number) => Math.round(v * k * 10) / 10;
  return {
    visits: n(r.filter((x) => x.kind === "VISIT").length),
    contacts: n(r.filter((x) => MEANINGFUL.includes(x.kind)).length),
    asks: n(m.filter((x) => x.to === "ASKED").length),
    closed: n(m.filter((x) => x.to === "CLOSED").length),
    forward: n(m.filter((x) => x.from !== null && ORDER.indexOf(x.to) > ORDER.indexOf(x.from)).length),
    closedAmount: Math.round(m.filter((x) => x.to === "CLOSED").reduce((t, x) => t + x.ask, 0) * k),
  };
}

/** One person's before and after, per 30 days. */
export function beforeAfter(a: Activity, start: Date, now: Date): Compare {
  const s = start.getTime();
  const days = Math.max(0, Math.min(MAX_DAYS, Math.floor((now.getTime() - s) / DAY)));
  const per = Math.max(days, 1);
  const from = s - per * DAY;
  const beforeRecords = a.reports.filter((x) => x.date.getTime() >= from && x.date.getTime() < s).length + a.moves.filter((x) => x.at.getTime() >= from && x.at.getTime() < s).length;
  return { start, days, before: count(a, from, s, per), after: count(a, s, s + per * DAY, per), beforeRecords, enough: days >= MIN_DAYS };
}

/** Adds people's measures together (already per 30 days, so the team figure is per 30 days too). */
export function sum(ms: Measures[]): Measures {
  const z: Measures = { visits: 0, contacts: 0, asks: 0, closed: 0, forward: 0, closedAmount: 0 };
  for (const m of ms) for (const k of Object.keys(z) as (keyof Measures)[]) z[k] = Math.round((z[k] + m[k]) * 10) / 10;
  return z;
}

/** Percent change, or null when the baseline is under 1 a month: a percent on a tiny baseline (0.4 to 11 reads as +2,600%) misleads, so the page shows the plain difference instead. */
export const change = (before: number, after: number) => (before >= 1 ? Math.round(((after - before) / before) * 100) : null);

/** The day a person's training began: the account's start date if set, else their first lesson, video or practice. */
export function trainingStartFor(orgStart: Date | null, first: (Date | null | undefined)[]): Date | null {
  if (orgStart) return orgStart;
  const ds = first.filter((d): d is Date => d instanceof Date);
  return ds.length ? new Date(Math.min(...ds.map((d) => d.getTime()))) : null;
}
